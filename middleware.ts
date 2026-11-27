declare const process: {
  env: Record<string, string | undefined>;
};

const ADMIN_EMAIL = "safaconstruction62@gmail.com";
const SESSION_COOKIE = "safa_admin_session";

const hasAdminProfile = async (userId: string) => {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey || !userId) return false;
  try {
    const response = await fetch(
      `${baseUrl}/rest/v1/admin_profiles?select=user_id,role&user_id=eq.${encodeURIComponent(userId)}&email=eq.${encodeURIComponent(ADMIN_EMAIL)}&role=eq.admin&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `****** },
        cache: "no-store",
      },
    );
    if (!response.ok) {
      console.error("SAFA admin profile verification returned HTTP", response.status);
      return null;
    }
    const profiles = await response.json();
    return Array.isArray(profiles) &&
      profiles.length === 1 &&
      profiles[0].user_id === userId &&
      profiles[0].role === "admin";
  } catch (error) {
    console.error("SAFA admin profile verification failed:", error.message);
    return null;
  }
};

const hasValidAdminSession = async (request) => {
  const password = process.env.SAFA_ADMIN_PASSWORD;
  const secret = process.env.SAFA_ADMIN_SESSION_SECRET;
  const supabaseSettings = [
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ];
  const supabaseConfigured = supabaseSettings.every(Boolean);
  if ((supabaseSettings.some(Boolean) && !supabaseConfigured) ||
      (!supabaseConfigured && (!password || password.length < 14)) ||
      !secret || new TextEncoder().encode(secret).length < 32) return false;

  const cookieHeader = request.headers.get("cookie") || "";
  const token = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token) return false;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const payloadBytes = new TextEncoder().encode(payload);
    const signatureBytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (character) => character.charCodeAt(0));
    if (!await crypto.subtle.verify("HMAC", key, signatureBytes, payloadBytes)) return false;

    const decodedPayload = payload.replace(/-/g, "+").replace(/_/g, "/");
    const session = JSON.parse(atob(decodedPayload));
    const validSession = session.email === ADMIN_EMAIL &&
      Number.isInteger(session.expiresAt) &&
      session.expiresAt > Math.floor(Date.now() / 1000);
    if (!validSession) return false;
    const pathname = new URL(request.url).pathname;
    const adminDashboardPath = pathname === "/admin" ||
      pathname === "/admin/dashboard" ||
      pathname === "/admin-dashboard.html";
    if (adminDashboardPath && !supabaseConfigured) return false;
    if (supabaseConfigured) return await hasAdminProfile(session.userId);
    return true;
  } catch {
    return false;
  }
};

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/admin-dashboard.html",
    "/tools/future-lab.html",
    "/tools/vr-house-walkthrough.html",
    "/tools/interactive-room-customizer.html",
    "/tools/architecture-style-matcher.html",
    "/tools/plot-to-property-journey.html",
    "/tools/comfort-design-assistant.html",
    "/tools/blueprint-transformation.html",
    "/tools/facade-material-swap.html",
    "/tools/interior-lighting-studio.html",
    "/tools/interactive-miniature-house.html",
    "/tools/customer-requirements-checklist.html",
    "/tools/safa-hologram-mode.html",
    "/tools/build-my-house.html",
    "/tools/living-home-simulator.html",
    "/tools/blueprint-intelligence.html",
    "/tools/safa-mission-mode.html",
  ],
  runtime: "nodejs",
};

export default async function middleware(request: Request) {
  if (new URL(request.url).pathname === "/admin/login") return;
  const authorized = await hasValidAdminSession(request);
  if (authorized) return;
  if (authorized === null) {
    return new Response("Admin authorization is temporarily unavailable. Please try again shortly.", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const loginUrl = new URL("/admin/login", request.url);
  const requestedUrl = new URL(request.url);
  const nextPath = requestedUrl.pathname === "/admin-dashboard.html"
    ? "/admin/dashboard"
    : `${requestedUrl.pathname}${requestedUrl.search}`;
  loginUrl.searchParams.set("next", nextPath);
  return new Response(null, {
    status: 302,
    headers: {
      Location: loginUrl.toString(),
      "Cache-Control": "no-store",
    },
  });
}
