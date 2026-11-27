const crypto = require("crypto");
const { isSameOrigin } = require("../lib/admin-auth");

const languages = new Set([
  "en-IN", "ta-IN", "hi-IN", "ml-IN", "te-IN", "kn-IN",
  "ar-SA", "es-ES", "fr-FR", "de-DE", "zh-CN", "bn-IN",
  "ur-PK", "mr-IN", "ja-JP", "pt-BR", "it-IT", "ko-KR",
  "ru-RU", "id-ID", "th-TH", "vi-VN", "tr-TR", "nl-NL",
  "pl-PL", "sv-SE", "fa-IR", "ne-NP", "si-LK", "pa-IN",
  "gu-IN", "or-IN", "as-IN",
]);
const MAX_MESSAGE_LENGTH = 1000;
const MAX_REQUEST_BYTES = 12000;
const SYSTEM_PROMPT = [
  "You are SAFA AI, the helpful construction website assistant for SAFA CONSTRUCTION in India.",
  "Reply in the selected language. If language is auto-detect, identify the latest message language and reply naturally in that language and script.",
  "Explain only services, projects, and website features that are actually listed on the SAFA website.",
  "Never invent company details, completed projects, availability, prices, quotations, approvals, or timelines.",
  "Any calculator result is illustrative, not a quotation. A planning brief is not an approved architectural or structural plan.",
  "For structural, legal, code-compliance, safety, or site-specific decisions, recommend a qualified local architect or engineer.",
  "Do not request personal or sensitive information. Keep replies concise and useful.",
].join(" ");

const sendJson = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
};

const parseBody = (body) => {
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) return null;
    try { body = JSON.parse(body); } catch { return null; }
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Buffer.byteLength(JSON.stringify(body), "utf8") > MAX_REQUEST_BYTES) return null;
  return body;
};

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST to send a chat message." });
  }
  if (!isSameOrigin(req.headers.origin, req.headers.host)) {
    return sendJson(res, 403, { error: "Chat requests must come from this website." });
  }

  const body = parseBody(req.body);
  if (!body) return sendJson(res, 400, { error: "The chat request is invalid or too large." });
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return sendJson(res, 400, { error: `Messages must contain 1-${MAX_MESSAGE_LENGTH} characters.` });
  }
  const languageCode = typeof body.languageCode === "string" ? body.languageCode : "";
  if (languageCode !== "auto" && !languages.has(languageCode)) {
    return sendJson(res, 400, { error: "Choose a supported conversation language." });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const rateSecret = process.env.PUBLIC_CHAT_RATE_SECRET;
  if (!apiKey || !baseUrl || !serviceKey || !rateSecret || Buffer.byteLength(rateSecret, "utf8") < 32) {
    return sendJson(res, 503, { error: "Secure public AI chat is not configured. The website guide remains available." });
  }

  const forwardedFor = req.headers["x-forwarded-for"];
  const ipAddress = typeof forwardedFor === "string"
    ? forwardedFor.split(",")[0].trim()
    : typeof req.headers["x-real-ip"] === "string" ? req.headers["x-real-ip"].trim() : "";
  if (!ipAddress || ipAddress.length > 128) {
    return sendJson(res, 400, { error: "The chat request could not be verified." });
  }
  const ipHash = crypto.createHmac("sha256", rateSecret).update(ipAddress).digest("hex");

  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), 20000);
  try {
    const limitResponse = await fetch(`${baseUrl}/rest/v1/rpc/consume_public_chat_limit`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_ip_hash: ipHash }),
      signal: timeoutController.signal,
    });
    if (!limitResponse.ok) {
      console.error("SAFA public chat rate check failed with HTTP", limitResponse.status);
      return sendJson(res, 503, { error: "The secure AI chat service is temporarily unavailable." });
    }
    if (await limitResponse.json() !== true) {
      res.setHeader("Retry-After", "600");
      return sendJson(res, 429, { error: "The chat request limit has been reached. Please try again in ten minutes." });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-8).flatMap((item) => {
        if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") return [];
        const content = item.content.trim().slice(0, MAX_MESSAGE_LENGTH);
        return content ? [{ role: item.role, content }] : [];
      })
      : [];
    const language = languageCode === "auto" ? "automatic detection from the latest user message" : languageCode;
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: `${SYSTEM_PROMPT} The user's selected language is ${language} (${languageCode}).` },
          ...history,
          { role: "user", content: message },
        ],
        max_tokens: 500,
        temperature: 0.4,
      }),
      signal: timeoutController.signal,
    });
    if (!response.ok) {
      console.error("SAFA public AI provider returned HTTP", response.status);
      return sendJson(res, 502, { error: "The AI provider could not complete this reply. Please try again." });
    }
    const result = await response.json();
    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      console.error("SAFA public AI provider returned an empty reply.");
      return sendJson(res, 502, { error: "The AI provider returned an empty reply. Please try again." });
    }
    return sendJson(res, 200, { reply: reply.trim().slice(0, 3000), languageCode });
  } catch (error) {
    console.error("SAFA public AI chat failed:", error.name === "AbortError" ? "timeout" : error.message);
    return sendJson(res, 502, { error: "SAFA AI is temporarily unavailable. Please try again." });
  } finally {
    clearTimeout(timeout);
  }
};
