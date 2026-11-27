const crypto = require("crypto");
const { isSameOrigin, readAdminIdentity } = require("../lib/admin-auth");

const TABLES = {
  customers: ["id,full_name,email,phone,created_at"],
  projects: ["id,title,slug,description,location,project_type,status,progress,published,cover_image_url,customer_id,created_at"],
  services: ["id,title,slug,description,starting_price,published,sort_order,created_at"],
  enquiries: ["id,full_name,email,phone,project_type,location,requirements,status,admin_notes,created_at"],
  estimates: ["id,full_name,email,phone,area,house_type,floors,quality,location,estimated_low,estimated_high,scope,status,admin_notes,created_at"],
  project_progress: ["id,project_id,customer_id,title,details,progress,visible,created_at"],
  gallery_images: ["id,project_id,title,alt_text,image_url,published,created_at"],
  website_settings: ["id,setting_key,setting_value,public_visible,updated_at"],
};

const EDITABLE_FIELDS = {
  customers: ["full_name", "phone"],
  projects: ["title", "slug", "description", "location", "project_type", "status", "progress", "published", "cover_image_url", "customer_id"],
  services: ["title", "slug", "description", "starting_price", "published", "sort_order"],
  enquiries: ["status", "admin_notes"],
  estimates: ["status", "admin_notes"],
  project_progress: ["project_id", "customer_id", "title", "details", "progress", "visible"],
  gallery_images: ["project_id", "title", "alt_text", "image_url", "published"],
  website_settings: ["setting_key", "setting_value", "public_visible"],
};

const sendJson = (res, status, payload) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
};

const readBody = (body) => {
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 8 * 1024 * 1024) return { error: "The request is too large." };
    try {
      body = JSON.parse(body);
    } catch {
      return { error: "The request must contain valid JSON." };
    }
  }
  if (body && typeof body === "object" && Buffer.byteLength(JSON.stringify(body), "utf8") > 8 * 1024 * 1024) {
    return { error: "The request is too large." };
  }
  return body && typeof body === "object" && !Array.isArray(body)
    ? { body }
    : { error: "A valid JSON request is required." };
};

const supabaseRequest = async (path, method, body, prefer, contentType = "application/json") => {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  return fetch(`${baseUrl}/${path}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": contentType,
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body ? { body: contentType === "application/json" ? JSON.stringify(body) : body } : {}),
  });
};

const adminUserAllowed = async (userId) => {
  if (!userId) return false;
  const response = await supabaseRequest(
    `rest/v1/admin_profiles?select=user_id,role&user_id=eq.${encodeURIComponent(userId)}&email=eq.safaconstruction62%40gmail.com&role=eq.admin&limit=1`,
    "GET",
  );
  if (!response.ok) {
    console.error("SAFA admin profile verification failed with HTTP", response.status);
    throw new Error("The administrator profile could not be verified.");
  }
  const rows = await response.json();
  return Array.isArray(rows) && rows.length === 1 &&
    rows[0].user_id === userId && rows[0].role === "admin";
};

const validId = (id) => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
const hasOwnResource = (resource) => Object.prototype.hasOwnProperty.call(TABLES, resource);

module.exports = async (req, res) => {
  res.setHeader("Vary", "Cookie");
  const identity = readAdminIdentity(req);
  if (!identity) return sendJson(res, 401, { error: "Admin sign-in is required." });
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, { error: "Use GET or POST." });
  }
  if (req.method === "POST" && !isSameOrigin(req.headers.origin, req.headers.host)) {
    return sendJson(res, 403, { error: "Admin changes must be submitted from this website." });
  }

  try {
    if (!await adminUserAllowed(identity.userId)) {
      return sendJson(res, 403, { error: "This account is not authorized to access the admin dashboard." });
    }

    if (req.method === "GET") {
      const resource = typeof req.query?.resource === "string" ? req.query.resource : "";
      if (!hasOwnResource(resource)) return sendJson(res, 400, { error: "Choose an available dashboard section." });
      const sortColumn = resource === "website_settings" ? "updated_at" : "created_at";
      const response = await supabaseRequest(
        `rest/v1/${resource}?select=${TABLES[resource][0]}&order=${sortColumn}.desc&limit=200`,
        "GET",
      );
      if (!response.ok) {
        console.error("SAFA admin data read failed with HTTP", response.status);
        return sendJson(res, 502, { error: "Dashboard information could not be loaded." });
      }
      return sendJson(res, 200, { data: await response.json() });
    }

    const parsed = readBody(req.body);
    if (parsed.error) return sendJson(res, 400, { error: parsed.error });
    const { action, resource, id } = parsed.body;
    if (!hasOwnResource(resource)) return sendJson(res, 400, { error: "Choose an available dashboard section." });

    if (action === "upload") {
      if (resource !== "gallery_images" || typeof parsed.body.mediaType !== "string" ||
          !["image/jpeg", "image/png", "image/webp"].includes(parsed.body.mediaType) ||
          typeof parsed.body.base64 !== "string" || parsed.body.base64.length > 4.2 * 1024 * 1024) {
        return sendJson(res, 400, { error: "Choose a JPEG, PNG, or WebP image up to 3 MB." });
      }
      const bytes = Buffer.from(parsed.body.base64, "base64");
      if (!bytes.length || bytes.length > 3 * 1024 * 1024) {
        return sendJson(res, 400, { error: "The image must be smaller than 3 MB." });
      }
      const signatureMatches = parsed.body.mediaType === "image/jpeg"
        ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
        : parsed.body.mediaType === "image/png"
          ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
      if (!signatureMatches) return sendJson(res, 400, { error: "The selected image does not match its file type." });
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[parsed.body.mediaType];
      const filePath = `${crypto.randomUUID()}.${extension}`;
      const storageResponse = await supabaseRequest(
        `storage/v1/object/safa-gallery/${filePath}`,
        "POST",
        bytes,
        null,
        parsed.body.mediaType,
      );
      const storageBody = await storageResponse.text();
      if (!storageResponse.ok) {
        console.error("SAFA gallery upload failed with HTTP", storageResponse.status, storageBody.slice(0, 300));
        return sendJson(res, 502, { error: "The image could not be uploaded. Check the Supabase gallery bucket setup." });
      }
      return sendJson(res, 201, { imagePath: filePath });
    }

    if (action === "delete") {
      if (!validId(id)) return sendJson(res, 400, { error: "A valid record ID is required." });
      const response = await supabaseRequest(`rest/v1/${resource}?id=eq.${id}`, "DELETE", null, "return=minimal");
      if (!response.ok) {
        console.error("SAFA admin delete failed with HTTP", response.status);
        return sendJson(res, 502, { error: "The record could not be deleted." });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (action !== "create" && action !== "update") {
      return sendJson(res, 400, { error: "Choose a supported dashboard action." });
    }
    if (action === "update" && !validId(id)) return sendJson(res, 400, { error: "A valid record ID is required." });
    const editable = EDITABLE_FIELDS[resource];
    if (!editable) return sendJson(res, 403, { error: "This section is read-only." });
    const input = parsed.body.data;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return sendJson(res, 400, { error: "Record details are required." });
    }
    const payload = Object.fromEntries(Object.entries(input).filter(([key]) => editable.includes(key)));
    if (!Object.keys(payload).length) return sendJson(res, 400, { error: "No editable fields were provided." });
    const response = await supabaseRequest(
      action === "create" ? `rest/v1/${resource}` : `rest/v1/${resource}?id=eq.${id}`,
      action === "create" ? "POST" : "PATCH",
      payload,
      "return=representation",
    );
    if (!response.ok) {
      console.error("SAFA admin write failed with HTTP", response.status);
      return sendJson(res, 400, { error: "The record could not be saved. Check required fields and try again." });
    }
    return sendJson(res, action === "create" ? 201 : 200, { data: await response.json() });
  } catch (error) {
    console.error("SAFA admin data request failed:", error.message);
    return sendJson(res, error.message.includes("SUPABASE_") ? 503 : 502, {
      error: error.message.includes("SUPABASE_")
        ? "The admin data service is not configured yet."
        : "Dashboard information is temporarily unavailable.",
    });
  }
};
