module.exports = (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Use GET to load public service configuration." }));
  }
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "Customer accounts are not configured yet." }));
  }
  res.statusCode = 200;
  return res.end(JSON.stringify({ url: url.replace(/\/+$/, ""), anonKey }));
};
