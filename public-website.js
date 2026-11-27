const publicFetch = async (resource) => {
  const response = await fetch(`/api/public-data?resource=${encodeURIComponent(resource)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Public ${resource} data returned HTTP ${response.status}.`);
  const result = await response.json();
  return Array.isArray(result.data) ? result.data : [];
};

const renderPublishedService = (service) => {
  const grid = document.querySelector(".service-grid");
  if (!grid || !service.id || grid.querySelector(`[data-service-id="${CSS.escape(service.id)}"]`)) return;
  const card = document.createElement("article");
  card.className = "service-card published-service-card";
  card.dataset.serviceId = service.id;
  const visual = document.createElement("div");
  visual.className = "service-photo published-service-visual";
  visual.setAttribute("aria-hidden", "true");
  const content = document.createElement("div");
  content.className = "service-text";
  const label = document.createElement("span");
  label.textContent = "SAFA SERVICE · PUBLISHED";
  const title = document.createElement("h3");
  title.textContent = service.title;
  const description = document.createElement("p");
  description.textContent = service.description || "Contact SAFA CONSTRUCTION to discuss this service.";
  content.append(label, title, description);
  if (service.starting_price !== null && service.starting_price !== undefined) {
    const price = document.createElement("p");
    price.className = "published-service-price";
    price.textContent = `Starting from ₹${new Intl.NumberFormat("en-IN").format(Number(service.starting_price))}`;
    content.append(price);
  }
  const enquire = document.createElement("a");
  enquire.href = "#contact";
  enquire.textContent = "Enquire about this service ↗";
  content.append(enquire);
  card.append(visual, content);
  grid.append(card);
};

const renderPublishedPhoto = (photo) => {
  const gallery = document.querySelector("#published-gallery");
  if (!gallery || !photo.id || gallery.querySelector(`[data-gallery-id="${CSS.escape(photo.id)}"]`)) return;
  try {
    const imageUrl = new URL(photo.image_url, window.location.origin);
    if (imageUrl.protocol !== "https:" && imageUrl.origin !== window.location.origin) return;
    const figure = document.createElement("figure");
    figure.className = "published-gallery-item";
    figure.dataset.galleryId = photo.id;
    const image = document.createElement("img");
    image.src = imageUrl.href;
    image.alt = photo.alt_text || photo.title || "SAFA CONSTRUCTION project photograph";
    image.loading = "lazy";
    const caption = document.createElement("figcaption");
    caption.textContent = photo.title || "SAFA CONSTRUCTION project";
    figure.append(image, caption);
    gallery.append(figure);
    gallery.hidden = false;
  } catch {
    return;
  }
};

const renderAnnouncement = (settings) => {
  const record = settings.find((setting) => setting.setting_key === "announcement");
  if (!record) return;
  const content = typeof record.setting_value === "string" ? record.setting_value : record.setting_value?.text;
  if (typeof content !== "string" || !content.trim()) return;
  const banner = document.createElement("aside");
  banner.className = "public-announcement";
  banner.setAttribute("aria-label", "SAFA Construction announcement");
  banner.textContent = content.trim().slice(0, 500);
  document.querySelector(".site-header")?.insertAdjacentElement("afterend", banner);
};

const renderHomepageContent = (settings) => {
  const record = settings.find((setting) => setting.setting_key === "homepage_hero");
  if (!record || !record.setting_value || typeof record.setting_value !== "object") return;
  const { title, intro } = record.setting_value;
  if (typeof title === "string" && title.trim()) {
    const heading = document.querySelector("#hero-title");
    heading.textContent = title.trim().slice(0, 120);
    heading.setAttribute("aria-label", title.trim().slice(0, 120));
  }
  if (typeof intro === "string" && intro.trim()) {
    document.querySelector(".hero-intro").textContent = intro.trim().slice(0, 300);
  }
};

const renderFounderProfile = (settings) => {
  const record = settings.find((setting) => setting.setting_key === "founder_profile");
  const profile = record?.setting_value;
  if (!profile || typeof profile !== "object" || typeof profile.name !== "string" || typeof profile.bio !== "string") return;
  const about = document.querySelector("#about");
  if (!about || about.querySelector(".founder-profile")) return;
  const section = document.createElement("article");
  section.className = "founder-profile";
  const label = document.createElement("span");
  label.className = "section-kicker";
  label.textContent = "MEET THE FOUNDER";
  const name = document.createElement("h3");
  name.textContent = profile.name.trim().slice(0, 100);
  const role = document.createElement("p");
  role.className = "founder-role";
  role.textContent = typeof profile.role === "string" ? profile.role.trim().slice(0, 100) : "Founder, SAFA CONSTRUCTION";
  const biography = document.createElement("p");
  biography.textContent = profile.bio.trim().slice(0, 1500);
  section.append(label, name, role, biography);
  about.append(section);
};

const applyCompanyContact = (settings) => {
  const record = settings.find((setting) => setting.setting_key === "company_contact");
  const details = record?.setting_value;
  if (!details || typeof details !== "object") return;
  const phone = typeof details.phone === "string" ? details.phone.trim() : "";
  const email = typeof details.email === "string" ? details.email.trim() : "";
  const whatsapp = typeof details.whatsapp === "string" ? details.whatsapp.replace(/\D/g, "") : "";
  const updatedDetails = {};
  const normalizedPhone = phone.replace(/[^\d+]/g, "");
  if (/^\+?\d{7,15}$/.test(normalizedPhone)) updatedDetails.phone = normalizedPhone;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) updatedDetails.email = email;
  if (/^\d{7,15}$/.test(whatsapp)) updatedDetails.whatsapp = whatsapp;
  window.safaUpdateBusinessContact?.(updatedDetails);
  const phoneLink = document.querySelector('[data-contact-link="phone"]');
  const emailLink = document.querySelector('[data-contact-link="email"]');
  const whatsappLink = document.querySelector('[data-contact-link="whatsapp"]');
  if (phoneLink && /^\+?\d{7,15}$/.test(normalizedPhone)) {
    phoneLink.href = `tel:${normalizedPhone}`;
    phoneLink.querySelector("span").textContent = phone;
    phoneLink.classList.remove("is-unconfigured");
  }
  if (emailLink && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailLink.href = `mailto:${email}?subject=${encodeURIComponent("Construction project enquiry")}`;
    emailLink.querySelector("span").textContent = email;
    emailLink.classList.remove("is-unconfigured");
  }
  if (whatsappLink && /^\d{7,15}$/.test(whatsapp)) {
    whatsappLink.href = `https://wa.me/${whatsapp}?text=${encodeURIComponent("Hello SAFA CONSTRUCTION, I would like to discuss a construction project.")}`;
    whatsappLink.target = "_blank";
    whatsappLink.rel = "noopener noreferrer";
    whatsappLink.querySelector("span").textContent = "Chat with us";
    whatsappLink.classList.remove("is-unconfigured");
  }
};

const loadPublishedWebsiteContent = async () => {
  const [projects, services, gallery, settings] = await Promise.allSettled([
    publicFetch("projects"),
    publicFetch("services"),
    publicFetch("gallery"),
    publicFetch("settings"),
  ]);
  if (projects.status === "fulfilled") projects.value.forEach((project) => window.safaRegisterPublishedProject?.(project));
  else console.warn("SAFA published projects could not be refreshed:", projects.reason.message);
  if (services.status === "fulfilled") services.value.forEach(renderPublishedService);
  else console.warn("SAFA published services could not be refreshed:", services.reason.message);
  if (gallery.status === "fulfilled") gallery.value.forEach(renderPublishedPhoto);
  else console.warn("SAFA published gallery could not be refreshed:", gallery.reason.message);
  if (settings.status === "fulfilled") {
    renderAnnouncement(settings.value);
    renderHomepageContent(settings.value);
    renderFounderProfile(settings.value);
    applyCompanyContact(settings.value);
  }
  else console.warn("SAFA published website content could not be refreshed:", settings.reason.message);
};

loadPublishedWebsiteContent();
