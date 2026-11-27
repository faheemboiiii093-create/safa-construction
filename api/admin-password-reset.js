const { ADMIN_EMAIL, getAdminConfig, isSameOrigin } = require("../lib/admin-auth");

const sendJson = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
};

const parseBody = (body) => {
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 4096) return null;
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === "object" && !Array.isArray(body) ? body : null;
};

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST to reset the admin password." });
  }
  if (!isSameOrigin(req.headers.origin, req.headers.host)) {
    return sendJson(res, 403, { error: "Password reset requests must come from this website." });
  }
  const config = getAdminConfig();
  if (config.error || !config.supabaseConfigured) {
    return sendJson(res, 503, { error: "Secure password recovery requires the configured Supabase Authentication service." });
  }
  const body = parseBody(req.body);
  if (!body) return sendJson(res, 400, { error: "The password reset request is invalid." });
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, "");

  if (body.action === "request") {
    try {
      const forwardedProtocol = req.headers["x-forwarded-proto"];
      const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || "");
      const protocol = forwardedProtocol === "https" || !isLocalHost ? "https" : "http";
      const response = await fetch(
        `${baseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(`${protocol}://${req.headers.host}/admin/login`)}`,
        {
          method: "POST",
          headers: { apikey: process.env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ email: ADMIN_EMAIL }),
        },
      );
      if (!response.ok) {
        console.error("SAFA admin recovery request failed with HTTP", response.status);
        return sendJson(res, 502, { error: "The password recovery service could not send a link. Try again later." });
      }
      return sendJson(res, 200, { ok: true, message: "If recovery is available, a secure reset link will be sent to the authorized administrator email." });
    } catch (error) {
      console.error("SAFA admin recovery request failed:", error.message);
      return sendJson(res, 502, { error: "The password recovery service is temporarily unavailable." });
    }
  }

  if (body.action !== "update" || typeof body.accessToken !== "string" ||
      body.accessToken.length > 4096 || typeof body.password !== "string" ||
      body.password.length < 14 || body.password.length > 256) {
    return sendJson(res, 400, { error: "Use a valid recovery link and a password with at least 14 characters." });
  }

  try {
    const userResponse = await fetch(`${baseUrl}/auth/v1/user`, {
      headers: {
        apikey: process.env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${body.accessToken}`,
      },
    });
    const user = await userResponse.json().catch(() => ({}));
    if (!userResponse.ok || user.email?.toLowerCase() !== ADMIN_EMAIL) {
      return sendJson(res, 400, { error: "The recovery link is invalid or expired. Request a new one and try again." });
    }

    const response = await fetch(`${baseUrl}/auth/v1/user`, {
      method: "PUT",
      headers: {
        apikey: process.env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${body.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password: body.password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.email?.toLowerCase() !== ADMIN_EMAIL) {
      return sendJson(res, 400, { error: "The recovery link is invalid or expired. Request a new one and try again." });
    }
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("SAFA admin password update failed:", error.message);
    return sendJson(res, 502, { error: "The password could not be updated. Please try again." });
  }
};
