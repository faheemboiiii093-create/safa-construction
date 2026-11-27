const {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_SECONDS,
  constantTimeEqual,
  getAdminConfig,
  isSameOrigin,
  signAdminSession,
} = require("../lib/admin-auth");

const sendJson = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
};

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST to sign in." });
  }
  const origin = req.headers.origin;
  if (!isSameOrigin(origin, req.headers.host)) {
    return sendJson(res, 403, { error: "Sign-in requests must come from this website." });
  }

  const config = getAdminConfig();
  if (config.error) {
    console.error("SAFA admin sign-in is not configured:", config.error);
    return sendJson(res, 503, { error: "Admin sign-in is not configured. Ask the site administrator to finish deployment setup." });
  }

  let body = req.body;
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 2048) {
      return sendJson(res, 413, { error: "The sign-in request is too large." });
    }
    try {
      body = JSON.parse(body);
    } catch {
      return sendJson(res, 400, { error: "The sign-in request must contain valid JSON." });
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return sendJson(res, 400, { error: "Enter your admin email and password." });
  }

  const requestedPath = typeof body.next === "string" ? body.next : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 256) : "";
  if (!constantTimeEqual(email, config.email)) {
    return sendJson(res, 401, { error: "The email or password is incorrect." });
  }

  let userId = null;
  if (config.supabaseConfigured) {
    let response;
    try {
      response = await fetch(`${process.env.SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: process.env.SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: config.email, password }),
      });
    } catch (error) {
      console.error("SAFA admin authentication provider request failed:", error.message);
      return sendJson(res, 502, { error: "Admin sign-in is temporarily unavailable. Please try again." });
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status >= 500) {
        console.error("SAFA admin authentication provider returned HTTP", response.status);
        return sendJson(res, 502, { error: "Admin sign-in is temporarily unavailable. Please try again." });
      }
      if (response.status === 429) {
        return sendJson(res, 429, { error: "Too many sign-in attempts. Wait a few minutes and try again." });
      }
      return sendJson(res, 401, { error: "The email or password is incorrect." });
    }
    if (typeof result?.user?.email !== "string" || typeof result.user.id !== "string") {
      console.error("SAFA admin authentication provider returned an invalid success response.");
      return sendJson(res, 502, { error: "Admin sign-in could not be verified. Please try again." });
    }
    if (result.user.email.toLowerCase() !== config.email) {
      return sendJson(res, 401, { error: "The email or password is incorrect." });
    }
    userId = result.user.id;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      console.error("SAFA admin sign-in cannot verify the administrator profile: SUPABASE_SERVICE_ROLE_KEY is missing.");
      return sendJson(res, 503, { error: "Admin sign-in is not fully configured. Ask the site administrator to finish deployment setup." });
    }
    let profileResponse;
    try {
      profileResponse = await fetch(
        `${process.env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/admin_profiles?select=user_id,role&user_id=eq.${encodeURIComponent(userId)}&email=eq.safaconstruction62%40gmail.com&role=eq.admin&limit=1`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        },
      );
    } catch (error) {
      console.error("SAFA admin profile verification failed:", error.message);
      return sendJson(res, 502, { error: "Admin authorization could not be verified. Please try again." });
    }
    if (!profileResponse.ok) {
      console.error("SAFA admin profile verification returned HTTP", profileResponse.status);
      return sendJson(res, 503, { error: "Admin authorization could not be verified. Ask the site administrator to check deployment setup." });
    }
    const profiles = await profileResponse.json().catch(() => []);
    if (!Array.isArray(profiles) || profiles.length !== 1 ||
        profiles[0].user_id !== userId || profiles[0].role !== "admin") {
      return sendJson(res, 403, { error: "This account is not authorized to access SAFA administration." });
    }
  } else if (requestedPath === "/admin" || requestedPath.startsWith("/admin/") || !requestedPath) {
    return sendJson(res, 503, { error: "The admin dashboard requires configured Supabase Authentication and an authorized admin profile." });
  } else if (!constantTimeEqual(password, config.password)) {
    return sendJson(res, 401, { error: "The email or password is incorrect." });
  }

  const token = signAdminSession(config.email, config.sessionSecret, Date.now(), userId);
  const secure = process.env.NODE_ENV === "production" || req.headers["x-forwarded-proto"] === "https";
  res.setHeader("Set-Cookie", [
    `${ADMIN_SESSION_COOKIE}=${token}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Strict",
    `Max-Age=${ADMIN_SESSION_SECONDS}`,
    secure ? "Secure" : "",
  ].filter(Boolean).join("; "));
  return sendJson(res, 200, { ok: true });
};
