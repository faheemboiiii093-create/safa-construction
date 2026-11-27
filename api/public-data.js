const PUBLIC_RESOURCES = {
  projects: "id,title,slug,description,location,project_type,status,cover_image_url,created_at",
  services: "id,title,slug,description,starting_price,sort_order",
  gallery: "id,project_id,title,alt_text,image_url,created_at",
  progress: "id,project_id,title,details,progress,created_at",
  settings: "id,setting_key,setting_value",
};
const { isSameOrigin } = require("../lib/admin-auth");
const hasOwnResource = (resource) => Object.prototype.hasOwnProperty.call(PUBLIC_RESOURCES, resource);

const sendJson = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
};

const parseBody = (body) => {
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 12000) return { error: "The request is too large." };
    try {
      body = JSON.parse(body);
    } catch {
      return { error: "The request must contain valid JSON." };
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "A request body is required." };
  return { body };
};

const text = (value, limit, required = false) => {
  if (typeof value !== "string") return required ? null : "";
  const clean = value.trim();
  return clean.length <= limit && (!required || clean.length > 0) ? clean : null;
};

const sendToSupabase = async (path, method, body, prefer) => {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!baseUrl || !anonKey) return { status: 503, data: { error: "The customer data service is not configured yet." } };

  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const responseText = await response.text();
  let data = null;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    throw new Error("Supabase returned an invalid response.");
  }
  return { status: response.status, data };
};

const createGalleryUrl = async (imagePath) => {
  if (typeof imagePath !== "string" || !imagePath) return "";
  if (/^https:\/\//i.test(imagePath)) return imagePath;
  if (!/^[\w.-]+(?:\/[\w.-]+)*\.(?:jpg|png|webp)$/i.test(imagePath)) return "";
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) throw new Error("Gallery image signing is not configured.");
  const path = imagePath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${baseUrl}/storage/v1/object/sign/safa-gallery/${path}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.signedURL !== "string") {
    console.error("SAFA gallery signing failed with HTTP", response.status);
    throw new Error("A published gallery image could not be signed.");
  }
  const signedUrl = result.signedURL.startsWith("http")
    ? result.signedURL
    : `${baseUrl}/storage/v1${result.signedURL.startsWith("/") ? result.signedURL : `/${result.signedURL}`}`;
  return signedUrl;
};

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const resource = typeof req.query?.resource === "string" ? req.query.resource : "";
    const columns = hasOwnResource(resource) ? PUBLIC_RESOURCES[resource] : null;
    if (!columns) return sendJson(res, 400, { error: "Choose an available public resource." });
    const table = resource === "gallery" ? "gallery_images" : resource === "progress" ? "project_progress" :
      resource === "settings" ? "website_settings" : resource;
    const filters = resource === "progress" ? "&visible=is.true" :
      resource === "settings" ? "&public_visible=is.true" : resource === "projects" || resource === "services" || resource === "gallery"
        ? "&published=is.true" : "";
    try {
      const sortBy = resource === "settings" ? "updated_at.desc" :
        resource === "services" ? "sort_order.asc,created_at.desc" : "created_at.desc";
      const result = await sendToSupabase(`${table}?select=${columns}${filters}&order=${sortBy}`, "GET");
      if (result.status >= 400) {
        console.error("SAFA public data read failed with HTTP", result.status);
        return sendJson(res, result.status === 503 ? 503 : 502, { error: "Public website information is temporarily unavailable." });
      }
      const rows = result.data || [];
      if (resource === "gallery") {
        await Promise.all(rows.map(async (row) => {
          row.image_url = await createGalleryUrl(row.image_url);
        }));
      } else if (resource === "projects") {
        await Promise.all(rows.map(async (row) => {
          if (row.cover_image_url) row.cover_image_url = await createGalleryUrl(row.cover_image_url);
        }));
      }
      return sendJson(res, 200, { data: rows });
    } catch (error) {
      console.error("SAFA public data read failed:", error.message);
      return sendJson(res, 502, { error: "Public website information is temporarily unavailable." });
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, { error: "Use GET or POST." });
  }
  if (!isSameOrigin(req.headers.origin, req.headers.host)) {
    return sendJson(res, 403, { error: "Customer requests must come from this website." });
  }
  const parsed = parseBody(req.body);
  if (parsed.error) return sendJson(res, 400, { error: parsed.error });
  const { resource, data } = parsed.body;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return sendJson(res, 400, { error: "Submission details are required." });
  }

  let payload;
  if (resource === "enquiries") {
    const fullName = text(data.full_name, 100, true);
    const email = text(data.email, 150);
    const phone = text(data.phone, 30, true);
    const projectType = text(data.project_type, 80);
    const location = text(data.location, 100);
    const requirements = text(data.requirements, 1500);
    if (!fullName || !phone || email === null || projectType === null || location === null || requirements === null) {
      return sendJson(res, 400, { error: "Check the name, phone, email, and enquiry lengths and try again." });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: "Enter a valid email address." });
    }
    payload = { full_name: fullName, email, phone, project_type: projectType, location, requirements };
  } else if (resource === "estimates") {
    const fullName = text(data.full_name, 100, true);
    const email = text(data.email, 150);
    const phone = text(data.phone, 30, true);
    const location = text(data.location, 100);
    const area = Number(data.area);
    const floors = Number(data.floors);
    const estimatedLow = Number(data.estimated_low);
    const estimatedHigh = Number(data.estimated_high);
    if (!fullName || !phone || email === null || location === null ||
        !Number.isInteger(area) || area < 300 || area > 50000 ||
        !Number.isInteger(floors) || floors < 1 || floors > 4 ||
        !Number.isFinite(estimatedLow) || estimatedLow < 0 ||
        !Number.isFinite(estimatedHigh) || estimatedHigh < estimatedLow || estimatedHigh > 1_000_000_000_000 ||
        !["house", "villa", "duplex", "residential-building"].includes(data.house_type) ||
        !["basic", "standard", "premium", "luxury"].includes(data.quality) ||
        typeof data.scope !== "object" || Array.isArray(data.scope)) {
      return sendJson(res, 400, { error: "Check your contact details and estimate selections and try again." });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: "Enter a valid email address." });
    }
    payload = {
      full_name: fullName, email, phone, location, area,
      house_type: data.house_type, floors, quality,
      estimated_low: estimatedLow, estimated_high: estimatedHigh,
      scope: data.scope,
    };
  } else {
    return sendJson(res, 400, { error: "Choose an available submission type." });
  }

  try {
    const result = await sendToSupabase(resource, "POST", payload, "return=minimal");
    if (result.status >= 400) {
      console.error("SAFA public submission failed with HTTP", result.status);
      return sendJson(res, result.status === 503 ? 503 : 502, { error: "Your request could not be saved. Please try again later." });
    }
    return sendJson(res, 201, { ok: true });
  } catch (error) {
    console.error("SAFA public submission failed:", error.message);
    return sendJson(res, 502, { error: "Your request could not be saved. Please try again later." });
  }
};
