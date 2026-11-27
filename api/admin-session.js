const { getAdminConfig, readAdminIdentity } = require("../lib/admin-auth");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Use GET to check admin access." }));
  }
  const config = getAdminConfig();
  const identity = readAdminIdentity(req);
  if (!identity || !config.supabaseConfigured) {
    res.statusCode = 200;
    return res.end(JSON.stringify({ authorized: false }));
  }
  try {
    const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const response = await fetch(
      `${baseUrl}/rest/v1/admin_profiles?select=user_id,role&user_id=eq.${encodeURIComponent(identity.userId || "")}&email=eq.safaconstruction62%40gmail.com&role=eq.admin&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `******
        },
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error(`Admin profile lookup returned HTTP ${response.status}.`);
    const profiles = await response.json();
    const authorized = Array.isArray(profiles) &&
      profiles.length === 1 &&
      profiles[0].user_id === identity.userId &&
      profiles[0].role === "admin";
    res.statusCode = 200;
    return res.end(JSON.stringify({ authorized }));
  } catch (error) {
    console.error("SAFA admin session authorization check failed:", error.message);
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "Admin authorization could not be verified. Please try again." }));
  }
};
