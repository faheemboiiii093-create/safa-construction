const VIEWS = {
  overview: { title: "Overview", description: "A live view of customer activity and construction operations." },
  customers: { title: "Customers", description: "Registered customer accounts and contact information." },
  projects: { title: "Projects", description: "Manage project information, public visibility, and client associations." },
  services: { title: "Services", description: "Publish and maintain the services shown to website visitors." },
  enquiries: { title: "Enquiries", description: "Review customer requests and record follow-up actions." },
  estimates: { title: "Estimates", description: "Review construction budget requests submitted by customers." },
  project_progress: { title: "Project tracking", description: "Publish permitted project milestones for customers." },
  gallery_images: { title: "Gallery", description: "Upload photographs and control their public portfolio visibility." },
  website_settings: { title: "Website content", description: "Use announcement (text), homepage_hero (title and intro), or founder_profile (name, role, and bio) as JSON content keys." },
  analytics: { title: "Analytics", description: "Business statistics calculated from the connected database." },
  settings: { title: "Settings", description: "Company settings and administrator account guidance." },
};

const COLUMNS = {
  customers: [["id", "Customer ID"], ["full_name", "Customer"], ["email", "Email"], ["phone", "Phone"], ["created_at", "Registered"]],
  projects: [["id", "Project ID"], ["title", "Project"], ["location", "Location"], ["status", "Status"], ["progress", "Progress"], ["published", "Visibility"]],
  services: [["title", "Service"], ["starting_price", "Starting price"], ["published", "Visibility"], ["sort_order", "Sort order"]],
  enquiries: [["full_name", "Customer"], ["project_type", "Project type"], ["phone", "Phone"], ["status", "Status"], ["created_at", "Received"]],
  estimates: [["full_name", "Customer"], ["area", "Area (sq. ft.)"], ["estimated_low", "Range from"], ["estimated_high", "Range to"], ["status", "Status"]],
  project_progress: [["title", "Milestone"], ["project_id", "Project ID"], ["progress", "Progress"], ["visible", "Customer visible"], ["created_at", "Updated"]],
  gallery_images: [["title", "Image"], ["project_id", "Project ID"], ["published", "Published"], ["created_at", "Added"]],
  website_settings: [["setting_key", "Content key"], ["setting_value", "Content"], ["public_visible", "Public"], ["updated_at", "Updated"]],
};

const FIELDS = {
  customers: [
    ["full_name", "Customer name", "text", true], ["phone", "Phone number", "text"],
  ],
  projects: [
    ["title", "Project title", "text", true], ["slug", "URL slug", "text", true], ["location", "Location", "text"],
    ["project_type", "Project type", "text"], ["status", "Status", "select", ["planning", "in_progress", "completed"]],
    ["progress", "Progress (%)", "number"],     ["description", "Description", "textarea"], ["cover_image_url", "Cover image URL", "text"],
    ["customer_id", "Customer ID (optional)", "text"], ["published", "Publish project", "checkbox"],
  ],
  services: [
    ["title", "Service title", "text", true], ["slug", "URL slug", "text", true], ["description", "Description", "textarea"],
    ["starting_price", "Starting price (optional)", "number"], ["sort_order", "Display order", "number"], ["published", "Publish service", "checkbox"],
  ],
  enquiries: [["status", "Status", "select", ["new", "contacted", "closed"]], ["admin_notes", "Private response / follow-up notes", "textarea"]],
  estimates: [["status", "Status", "select", ["new", "contacted", "closed"]], ["admin_notes", "Private review notes", "textarea"]],
  project_progress: [
    ["project_id", "Project ID", "text", true], ["customer_id", "Customer ID (optional)", "text"],
    ["title", "Milestone", "text", true], ["details", "Update details", "textarea"], ["progress", "Progress (%)", "number"], ["visible", "Visible to customer", "checkbox"],
  ],
  gallery_images: [
    ["title", "Photograph title", "text", true], ["alt_text", "Accessible image description", "text"],
    ["project_id", "Project ID (optional)", "text"], ["image_url", "Image path or HTTPS URL", "text", true], ["published", "Publish photograph", "checkbox"],
  ],
  website_settings: [
    ["setting_key", "Content key", "text", true], ["setting_value", "Content value (JSON)", "json", true],
    ["public_visible", "Visible on public website", "checkbox"],
  ],
};

const state = { view: "overview", records: [], editing: null, createResource: null, companySettings: null };
const $ = (selector) => document.querySelector(selector);
const titleCase = (value) => String(value ?? "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const formatDate = (value) => value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";
const formatCurrency = (value) => value === null || value === undefined || value === "" ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value));

const api = async (url, options = {}) => {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    window.location.replace("/admin/login?next=%2Fadmin%2Fdashboard");
    throw new Error("Admin sign-in is required.");
  }
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
};

const showNotice = (message, type = "") => {
  const notice = $("#dashboard-notice");
  notice.textContent = message;
  notice.className = `notice ${type}`.trim();
  notice.hidden = false;
};

const hideNotice = () => { $("#dashboard-notice").hidden = true; };

const displayValue = (key, value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Published" : "Private";
  if (key === "status") return titleCase(value);
  if (key === "created_at" || key === "updated_at") return formatDate(value);
  if (key === "estimated_low" || key === "estimated_high" || key === "starting_price") return formatCurrency(value);
  if (key === "progress") return `${value}%`;
  if (key === "setting_value") return JSON.stringify(value);
  return String(value);
};

const actionButtons = (resource, row) => {
  const actions = document.createElement("div");
  actions.className = "table-actions";
  if (["enquiries", "estimates"].includes(resource) &&
      typeof row.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
    const reply = document.createElement("a");
    reply.className = "row-action";
    reply.href = `mailto:${row.email}?subject=${encodeURIComponent(`SAFA CONSTRUCTION ${resource === "estimates" ? "quotation" : "enquiry"}`)}`;
    reply.textContent = "Reply";
    actions.append(reply);
  }
  if (FIELDS[resource]) {
    const edit = document.createElement("button");
    edit.className = "row-action";
    edit.type = "button";
    edit.textContent = "Edit";
    edit.dataset.action = "edit";
    edit.dataset.id = row.id;
    actions.append(edit);
  }
  if (resource !== "customers") {
    const remove = document.createElement("button");
    remove.className = "row-action danger";
    remove.type = "button";
    remove.textContent = "Delete";
    remove.dataset.action = "delete";
    remove.dataset.id = row.id;
    actions.append(remove);
  }
  return actions;
};

const renderTable = (resource, records) => {
  const columns = COLUMNS[resource] || [];
  $("#table-head").replaceChildren();
  $("#table-body").replaceChildren();
  const headingRow = document.createElement("tr");
  for (const [, label] of columns) {
    const th = document.createElement("th");
    th.textContent = label;
    headingRow.append(th);
  }
  if (resource !== "customers") {
    const th = document.createElement("th");
    th.textContent = "Actions";
    headingRow.append(th);
  }
  $("#table-head").append(headingRow);

  const query = $("#table-search").value.trim().toLowerCase();
  const filtered = records.filter((row) => JSON.stringify(row).toLowerCase().includes(query));
  for (const row of filtered) {
    const tr = document.createElement("tr");
    for (const [key] of columns) {
      const td = document.createElement("td");
      const value = displayValue(key, row[key]);
      if (["status", "published", "visible"].includes(key)) {
        const badge = document.createElement("span");
        badge.className = `badge ${row[key] === true || ["completed", "closed"].includes(row[key]) ? "good" : row[key] === "new" ? "warning" : ""}`;
        badge.textContent = value;
        td.append(badge);
      } else {
        td.textContent = value.length > 92 ? `${value.slice(0, 89)}…` : value;
      }
      tr.append(td);
    }
    if (resource !== "customers") {
      const actions = document.createElement("td");
      actions.append(actionButtons(resource, row));
      tr.append(actions);
    }
    $("#table-body").append(tr);
  }
  $("#record-count").textContent = `${filtered.length} record${filtered.length === 1 ? "" : "s"}`;
  $("#empty-state").hidden = filtered.length !== 0;
  $(".table-scroll").hidden = filtered.length === 0;
};

const makeCell = (row, key) => {
  const td = document.createElement("td");
  const value = displayValue(key, row[key]);
  if (key === "status") {
    const badge = document.createElement("span");
    badge.className = `badge ${row[key] === "new" ? "warning" : row[key] === "completed" ? "good" : ""}`;
    badge.textContent = value;
    td.append(badge);
  } else td.textContent = value.length > 60 ? `${value.slice(0, 57)}…` : value;
  return td;
};

const renderOverview = async () => {
  const resources = ["customers", "projects", "enquiries", "estimates"];
  const results = await Promise.all(resources.map((resource) => api(`/api/admin-data?resource=${resource}`)));
  const values = Object.fromEntries(resources.map((resource, index) => [resource, results[index].data]));
  const cards = [
    ["Total customers", values.customers.length, "♙", "Registered accounts"],
    ["Active projects", values.projects.filter((row) => row.status !== "completed").length, "⌂", "In planning or construction"],
    ["Open enquiries", values.enquiries.filter((row) => row.status === "new").length, "▤", "Awaiting follow-up"],
    ["Estimates", values.estimates.length, "▧", "Customer budget requests"],
  ];
  const stats = $("#overview-stats");
  stats.replaceChildren();
  cards.forEach(([label, amount, icon, foot]) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    const head = document.createElement("div");
    head.className = "stat-head";
    head.append(document.createTextNode(label));
    const symbol = document.createElement("span");
    symbol.className = "stat-icon";
    symbol.textContent = icon;
    head.append(symbol);
    const value = document.createElement("p");
    value.className = "stat-value";
    value.textContent = String(amount);
    const note = document.createElement("span");
    note.className = "stat-foot";
    note.textContent = foot;
    card.append(head, value, note);
    stats.append(card);
  });
  const recent = $("#recent-enquiries");
  recent.replaceChildren();
  if (!values.enquiries.length) {
    const empty = document.createElement("p");
    empty.className = "stat-foot";
    empty.textContent = "No customer enquiries have been submitted yet.";
    recent.append(empty);
  } else {
    const table = document.createElement("table");
    table.className = "mini-table";
    const head = document.createElement("tr");
    ["Customer", "Project", "Received"].forEach((label) => {
      const th = document.createElement("th");
      th.textContent = label;
      head.append(th);
    });
    const thead = document.createElement("thead");
    thead.append(head);
    const tbody = document.createElement("tbody");
    values.enquiries.slice(0, 5).forEach((row) => {
      const tr = document.createElement("tr");
      tr.append(makeCell(row, "full_name"), makeCell(row, "project_type"), makeCell(row, "created_at"));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    recent.append(table);
  }
  const projectList = $("#project-status-list");
  projectList.replaceChildren();
  const projects = values.projects.slice(0, 5);
  if (!projects.length) {
    const empty = document.createElement("p");
    empty.className = "stat-foot";
    empty.textContent = "No projects are in the database yet.";
    projectList.append(empty);
  }
  projects.forEach((project) => {
    const item = document.createElement("div");
    item.className = "status-item";
    const name = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = project.title;
    const small = document.createElement("small");
    small.textContent = `${titleCase(project.status)} · ${project.published ? "Public" : "Private"}`;
    name.append(strong, small);
    const percent = document.createElement("span");
    percent.className = "status-percent";
    percent.textContent = `${project.progress}%`;
    const track = document.createElement("div");
    track.className = "progress-track";
    const bar = document.createElement("span");
    bar.style.width = `${Math.max(0, Math.min(100, Number(project.progress) || 0))}%`;
    track.append(bar);
    item.append(name, percent, track);
    projectList.append(item);
  });
};

const renderAnalytics = async () => {
  const resources = ["customers", "projects", "enquiries", "estimates"];
  const results = await Promise.all(resources.map((resource) => api(`/api/admin-data?resource=${resource}`)));
  const data = Object.fromEntries(resources.map((resource, index) => [resource, results[index].data]));
  const stats = $("#analytics-stats");
  stats.replaceChildren();
  [
    ["Customers", data.customers.length], ["Projects", data.projects.length],
    ["Enquiries", data.enquiries.length], ["Estimates", data.estimates.length],
  ].forEach(([label, amount]) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    const head = document.createElement("div");
    head.className = "stat-head";
    head.textContent = label;
    const value = document.createElement("p");
    value.className = "stat-value";
    value.textContent = String(amount);
    card.append(head, value);
    stats.append(card);
  });
  const start = new Date();
  start.setDate(start.getDate() - 55);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const from = new Date(start);
    from.setDate(start.getDate() + index * 7);
    const to = new Date(from);
    to.setDate(from.getDate() + 7);
    return { from, to, count: data.enquiries.filter((item) => {
      const date = new Date(item.created_at);
      return date >= from && date < to;
    }).length };
  });
  const max = Math.max(1, ...weeks.map((week) => week.count));
  const chart = $("#analytics-chart");
  chart.replaceChildren();
  weeks.forEach((week) => {
    const column = document.createElement("div");
    column.className = "chart-column";
    const count = document.createElement("strong");
    count.textContent = String(week.count);
    const wrap = document.createElement("div");
    wrap.className = "chart-bar-wrap";
    const bar = document.createElement("span");
    bar.className = "chart-bar";
    bar.style.height = `${Math.max(2, (week.count / max) * 100)}%`;
    wrap.append(bar);
    const label = document.createElement("small");
    label.textContent = week.from.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    column.append(count, wrap, label);
    chart.append(column);
  });
};

const loadView = async () => {
  hideNotice();
  const meta = VIEWS[state.view];
  $("#page-title").textContent = meta.title;
  $("#view-breadcrumb").textContent = meta.title;
  $("#page-description").textContent = meta.description;
  $("#overview-view").hidden = state.view !== "overview";
  $("#table-view").hidden = !COLUMNS[state.view];
  $("#analytics-view").hidden = state.view !== "analytics";
  $("#settings-view").hidden = state.view !== "settings";
  $("#create-record").hidden = !["projects", "services", "project_progress", "gallery_images", "website_settings"].includes(state.view);
  $("#create-record").textContent = state.view === "gallery_images" ? "＋ Add photo" : "＋ Add new";
  if (state.view === "settings") {
    try {
      const result = await api("/api/admin-data?resource=website_settings");
      state.companySettings = result.data.find((item) => item.setting_key === "company_contact") || null;
      const value = state.companySettings?.setting_value || {};
      const form = $("#company-settings-form");
      form.elements.name.value = value.name || "";
      form.elements.phone.value = value.phone || "";
      form.elements.email.value = value.email || "";
      form.elements.whatsapp.value = value.whatsapp || "";
    } catch (error) {
      showNotice(error.message, "error");
    }
  }
  try {
    if (state.view === "overview") await renderOverview();
    else if (state.view === "analytics") await renderAnalytics();
    else if (COLUMNS[state.view]) {
      const result = await api(`/api/admin-data?resource=${encodeURIComponent(state.view)}`);
      state.records = result.data;
      $("#table-title").textContent = meta.title;
      $("#table-search").value = "";
      renderTable(state.view, state.records);
    }
  } catch (error) {
    showNotice(error.message, "error");
  }
};

const switchView = (view) => {
  if (!VIEWS[view]) return;
  state.view = view;
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
  $("#admin-sidebar").classList.remove("is-open");
  $("#mobile-menu").setAttribute("aria-expanded", "false");
  loadView();
};

const renderFields = (resource, row = {}) => {
  $("#form-fields").replaceChildren();
  $("#dialog-error").hidden = true;
  (FIELDS[resource] || []).forEach(([name, label, type, options]) => {
    const wrapper = document.createElement("div");
    wrapper.className = `field ${type === "textarea" || type === "json" ? "full" : ""}`;
    const fieldLabel = document.createElement("label");
    fieldLabel.htmlFor = `field-${name}`;
    fieldLabel.textContent = label;
    const value = row[name];
    let input;
    if (type === "textarea" || type === "json") {
      input = document.createElement("textarea");
      input.value = type === "json" ? JSON.stringify(value ?? {}, null, 2) : (value ?? "");
    } else if (type === "select") {
      input = document.createElement("select");
      options.forEach((option) => {
        const choice = document.createElement("option");
        choice.value = option;
        choice.textContent = titleCase(option);
        input.append(choice);
      });
      input.value = value || options[0];
    } else if (type === "checkbox") {
      const checkboxWrap = document.createElement("label");
      checkboxWrap.className = "field-checkbox";
      input = document.createElement("input");
      input.type = "checkbox";
      input.checked = value === true;
      checkboxWrap.append(input, document.createTextNode(label));
      wrapper.append(checkboxWrap);
      input.id = `field-${name}`;
      input.name = name;
      return $("#form-fields").append(wrapper);
    } else {
      input = document.createElement("input");
      input.type = type === "number" ? "number" : type === "url" ? "url" : "text";
      if (type === "number") {
        input.step = name === "starting_price" ? "0.01" : "1";
        if (name === "progress") { input.min = "0"; input.max = "100"; }
      }
      input.value = value ?? "";
    }
    input.id = `field-${name}`;
    input.name = name;
    if (options === true) input.required = true;
    wrapper.append(fieldLabel, input);
    $("#form-fields").append(wrapper);
  });
};

const openRecordDialog = (resource, row = null) => {
  if (!FIELDS[resource]) return;
  state.editing = row;
  state.createResource = resource;
  $("#dialog-title").textContent = row ? `Edit ${VIEWS[resource].title.toLowerCase().replace(/s$/, "")}` : `Add ${VIEWS[resource].title.toLowerCase().replace(/s$/, "")}`;
  renderFields(resource, row || {});
  $("#record-dialog").showModal();
};

const saveRecord = async (event) => {
  event.preventDefault();
  const resource = state.createResource;
  const payload = {};
  for (const field of FIELDS[resource] || []) {
    const [name, , type] = field;
    const input = $(`#field-${name}`);
    if (type === "checkbox") payload[name] = input.checked;
    else if (type === "number") payload[name] = input.value === "" ? null : Number(input.value);
    else if (type === "json") {
      try { payload[name] = JSON.parse(input.value); }
      catch { $("#dialog-error").textContent = "Enter valid JSON for the content value."; $("#dialog-error").hidden = false; return; }
    } else if (["customer_id", "project_id"].includes(name) && !input.value.trim()) payload[name] = null;
    else payload[name] = input.value.trim();
  }
  const button = $("#save-record");
  button.disabled = true;
  try {
    const result = await api("/api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: state.editing ? "update" : "create", resource, id: state.editing?.id, data: payload }),
    });
    $("#record-dialog").close();
    showToast("Changes saved.");
    await loadView();
  } catch (error) {
    $("#dialog-error").textContent = error.message;
    $("#dialog-error").hidden = false;
  } finally {
    button.disabled = false;
  }
};

const showToast = (message) => {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
};

const uploadGalleryImage = async (file) => {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) {
    showNotice("Choose a JPEG, PNG, or WebP image up to 3 MB.", "error");
    return;
  }
  try {
    showNotice("Uploading image securely…");
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("The selected image could not be read."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(file);
    });
    const result = await api("/api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "upload", resource: "gallery_images", mediaType: file.type, base64 }),
    });
    hideNotice();
    openRecordDialog("gallery_images", { title: file.name.replace(/\.[^.]+$/, ""), alt_text: "", image_url: result.imagePath, published: false });
  } catch (error) {
    showNotice(error.message, "error");
  }
};

const signOut = async () => {
  const button = $("#sign-out");
  button.disabled = true;
  try {
    const response = await fetch("/api/admin-logout", { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("Sign-out failed. Please try again.");
    window.location.replace("/admin/login");
  } catch (error) {
    button.disabled = false;
    showNotice(error.message, "error");
  }
};

document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
document.querySelectorAll("[data-open-view]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.openView)));
$("#refresh-data").addEventListener("click", loadView);
$("#create-record").addEventListener("click", () => {
  if (state.view === "gallery_images") $("#gallery-file").click();
  else openRecordDialog(state.view);
});
$("#gallery-file").addEventListener("change", (event) => {
  uploadGalleryImage(event.target.files[0]);
  event.target.value = "";
});
$("#table-search").addEventListener("input", () => renderTable(state.view, state.records));
$("#record-form").addEventListener("submit", saveRecord);
$("#company-settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const value = Object.fromEntries(["name", "phone", "email", "whatsapp"].map((key) => [key, form.elements.namedItem(key).value.trim()]));
  if (!value.name || !value.phone || !value.email || !value.whatsapp) {
    showNotice("Enter the company name, phone, email, and WhatsApp number.", "error");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) {
    showNotice("Enter a valid public email address.", "error");
    return;
  }
  const button = form.querySelector("button[type='submit']");
  button.disabled = true;
  try {
    await api("/api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: state.companySettings ? "update" : "create",
        resource: "website_settings",
        id: state.companySettings?.id,
        data: { setting_key: "company_contact", setting_value: value, public_visible: true },
      }),
    });
    showNotice("Company contact details saved and published.", "success");
    await loadView();
  } catch (error) {
    showNotice(error.message, "error");
  } finally {
    button.disabled = false;
  }
});
$("#close-dialog").addEventListener("click", () => $("#record-dialog").close());
$("#cancel-dialog").addEventListener("click", () => $("#record-dialog").close());
$("#sign-out").addEventListener("click", signOut);
$("#mobile-menu").addEventListener("click", () => {
  const open = $("#admin-sidebar").classList.toggle("is-open");
  $("#mobile-menu").setAttribute("aria-expanded", String(open));
});
$("#table-body").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const record = state.records.find((row) => row.id === button.dataset.id);
  if (!record) return;
  if (button.dataset.action === "edit") return openRecordDialog(state.view, record);
  if (!window.confirm("Delete this record? This action cannot be undone.")) return;
  button.disabled = true;
  try {
    await api("/api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", resource: state.view, id: record.id }),
    });
    showToast("Record deleted.");
    await loadView();
  } catch (error) {
    button.disabled = false;
    showNotice(error.message, "error");
  }
});

const initialize = async () => {
  try {
    const session = await api("/api/admin-session");
    if (session.authorized !== true) {
      window.location.replace("/admin/login?next=%2Fadmin%2Fdashboard");
      return;
    }
    await loadView();
  } catch (error) {
    if (!error.message.includes("sign-in")) showNotice(error.message, "error");
  }
};

initialize();
