# SAFA Construction website

This is a static HTML/CSS/JavaScript website. No frontend framework or package installation is required.

## Cinematic intro and 3D architecture

- `assets/safa-construction-logo-navy.png` is a transparent navy-theme derivative of the supplied logo: the roof is vivid warm gold and the charcoal mark/text are warm ivory for crisp contrast. The original `assets/safa-construction-logo.png` remains unchanged.
- The eight **What We Do** service cards and the **Our Work** concepts use pointer-responsive 3D tilt, image depth, and restrained scroll reveals. Clicking a service image, its **View in 3D** action, or any project card opens a wide cinematic Three.js gallery: one large gold-framed image floats before animated orbit rings and warm architectural lighting, rather than a row of preview cards. Browse all 14 current items with on-screen arrows or left/right keys; drag the active frame to rotate it. Each entry has its own title, description, image, and contact link. This presents illustrative photos in a 3D gallery, not as 3D building models. If WebGL or Three.js is unavailable, the selected image remains as a fallback.
- The eight-second intro runs once per browser tab session, starts muted, can be skipped, and can be replayed from the footer. Its transparent SAFA logo appears without a background card, centered above a separate animated **SAFA CONSTRUCTION** title. The logo/title arrive earlier, and the tagline, subtitle, and image note finish their reveal before the intro fades away. If intro audio is unavailable, the visual intro continues muted instead of getting stuck or showing an unnecessary audio-error prompt. With reduced motion enabled, the intro presents a static, visible logo and message for three seconds instead of hiding its content behind animation delays; the 3D hero animation also stops.
- On desktop, the native arrow cursor is hidden and replaced by a round, gold-outlined SAFA logo badge that follows the pointer. Text fields retain their text caret, and touch interactions remain unchanged.
- The Contact section’s email link opens the visitor’s email app with an enquiry template. The enquiry and quotation forms submit to the private database when Supabase is configured; otherwise they show an explicit configuration error and do not claim to have sent anything.
- The Contact section displays SAFA's configured phone number as a `tel:` link, so tapping it opens the device's available calling app with the number ready. The website cannot place a call without the visitor confirming it in their calling app.
- The home hero lazily loads Three.js and builds a lightweight, interactive architectural massing scene in WebGL. Pointer movement subtly adjusts the view; the scene pauses off screen. The main “Building your vision” headline lifts briefly when clicked and can also be activated with Enter or Space. The existing house photograph remains as the visual fallback if WebGL or the Three.js CDN is unavailable.
- The **Top Pick · Interactive 3D House Designer** offers a live browser-built Modern Courtyard, Contemporary Villa, or Traditional Gable concept. Visitors can rotate/zoom, change exterior colour, render finish, roof material, glazing, floor count, and daylight/evening lighting, then reset or save a text brief. The model reframes responsively and its controls are grouped for easier use. This is an illustrative concept, not a construction drawing or completed SAFA project.
- In the 3D house designer, visitors can load a browser-supported local image up to 25 MB. It appears immediately on a framed 3D surface in the viewer, which can be dragged to rotate; clicking the image can sample a colour for the editable house concept. This is a 3D display of the original photo, not a reconstruction of the scene's geometry or hidden sides. Image decoding and formats depend on the visitor's browser; the file stays local and is never uploaded.
- Each of the 13 **SAFA Innovation Studio** cards opens its own addressable page under `tools/`, with a back link and a direct switcher to every individual tool. The conceptual floor-plan workspace draws editable room blocks and exports SVG/JSON; material choices can launch the 3D house with the selected exterior tone, roof, or glazing; the SAFA AI tool opens the multilingual text chat; and the project gallery uses the available illustrative assets. City-zone, sketch-preview, cutaway schematic, user-entered price comparison, moodboard, and project-discussion draft tools are interactive and animated. These Future Lab pages do not claim AI-generated floor plans/images, surveyed city data, live supplier prices, structural cutaway models, or official proposals.
- Every Innovation Studio card includes a distinct visual preview and its own **Preview here** button. Each button opens a real Three.js 3D concept scene in the on-page modal; visitors can drag or use keyboard arrows to rotate and zoom, then change the feature's controls and see the 3D model update. The scenes include editable floor blocks, house finishes/styles/floors, text assistant, gallery panels, city blocks, a local sketch display, cutaway layers, quote bars, sample twin stages, moodboard swatches, a proposal sheet, journey nodes, and an admin dashboard concept. Sketch files remain local to the browser; project proposal drafts can be downloaded locally. The separate **Open this tool** link still navigates to its dedicated page. Models are clearly labelled concepts and do not imply that an unconfigured AI, map, supplier, customer-data, or structural 3D service is live. Reduced-motion settings pause the ambient 3D animation while preserving interactive controls.
- The normal customer navigation does not expose [SAFA Future Lab](./tools/future-lab.html). Public users can browse the website and register for a customer account in the project updates section. Administrators use the separate protected dashboard and Future Lab routes. Each Future Lab feature has its own page, shared responsive styling, browser 3D concept, direct links back to the lab and the original 13 tools, and feature-specific controls. House/room scenes can be rotated and zoomed; local briefs and checklists are not uploaded. The lab explicitly identifies integrations that remain unavailable instead of simulating their results. Routes and verification notes are listed in [FUTURE-LAB-VERIFICATION.md](./FUTURE-LAB-VERIFICATION.md).
- In the **Top Pick · Interactive 3D House Designer**, the **Customize your 3D model** panel accepts self-contained `.glb` models up to 30 MB. The selected file is read locally in the browser, fitted to the viewer, and never uploaded. Visitors can recolour the entire model or individual mesh parts, change the displayed surface finish, restore original materials, remove the custom model, and save a local design brief. Existing geometry and UVs remain intact; this changes visual materials rather than remodeling geometry. Separate `.gltf`, `.obj`, `.fbx`, `.stl`, linked external textures, and models without editable mesh surfaces are not supported. The built-in SAFA model remains available when the uploaded model is removed.

### Preview and deploy

Open `index.html` in a browser to preview the intro and the static website. The intro appears once per browser tab session; reloading that tab does not replay it. Use **Skip intro** to leave it, or **Replay SAFA introduction** at the footer to play it again. Add `?replayIntro=1` to the URL to replay it on demand, or `?openAssistant=1` to open the assistant directly. In the 3D house designer, upload a browser-supported image up to 25 MB to display it on a rotatable 3D surface; click the photo preview below to sample a colour for the house concept. This displays the original image in 3D but does not reconstruct a full 3D scene. For the interactive 3D scenes and secure SAFA AI endpoint, preview or deploy through the existing Vercel project; the website loads Three.js from its configured CDN, and AI/chat setup is described below. The cinematic intro always attempts to play its music. If the browser blocks autoplay, the visual intro still plays and offers **Play intro with sound** as a retry. Separate interface sound effects are off until a visitor explicitly enables them; the UI sound toggle affects those short navigation and control tones only, not the intro music.

## SAFA AI

The chat widget includes:

- Vercel serverless endpoints at `api/public-chat.js` and `api/chat.js` for public and administrator multilingual construction guidance, respectively.
- A multilingual text chat interface with language selection and auto-detection for typed messages.
- A command registry in the existing assistant for approved page navigation, WhatsApp, language changes, repeat/stop, and close commands. English, Tamil, Hindi, and Malayalam command patterns are included.
- The Contact section’s **Chat with us** action opens SAFA’s direct WhatsApp chat with a short enquiry message ready to send; it does not send the message automatically.
- The SAFA AI chat provides typed multilingual replies; public AI requests are rate-limited and fall back to the website guide when the service is not configured.
- A typed website-guide fallback for English and Tamil when the secure AI endpoint is unavailable.
- A non-character animated logo fallback for assistant states. A licensed 3D architect model has not been provided.

## Customer portal and private admin dashboard

The existing customer website and its tools remain in place. The private dashboard is available at `/admin/dashboard` (also `/admin`), and the login page is `/admin/login`. The public website links directly to the login page; a locally opened static preview sends its Admin Login link to the production website rather than opening a `file://` login page. Administrator access still requires Supabase Auth and a matching single `admin_profiles` row with the `admin` role. Admin API calls re-check that profile alongside the signed, HTTP-only administrator session. Supabase Auth is used for administrator recovery and customer registration. Creating a public customer account never creates an administrator profile.

### Supabase setup

1. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql) in its SQL Editor. If the schema was already applied, run the updated script again to add the administrator role column safely.
2. In Supabase Authentication, create the only administrator account with `safaconstruction62@gmail.com` before opening public customer registration. Copy its Auth user UUID.
3. In the SQL Editor, associate that existing Auth account with the single admin role:

   ```sql
   insert into public.admin_profiles (singleton, user_id, email)
   select true, id, 'safaconstruction62@gmail.com'
   from auth.users
   where lower(email) = 'safaconstruction62@gmail.com';
   ```

   Confirm this inserts exactly one row. The schema's singleton primary key and fixed-email check prevent adding another administrator.
4. In Supabase Authentication URL Configuration, set the production website origin (for example, `https://your-domain.example`) as the Site URL and allow both `https://your-domain.example/admin/login` and the local Vercel development callback `http://localhost:3000/admin/login` in the Redirect URLs list. Use your actual production hostname and the port used by `vercel dev`. Configure customer email confirmation and set the Auth password minimum length to **10 characters** so the rule is enforced by Supabase as well as the registration form. Existing customer sign-ins are not blocked by the registration minimum.
5. Add these values in Vercel **Settings → Environment Variables** for Production, Preview, and Development as appropriate:

   - `SUPABASE_URL` — the project URL.
   - `SUPABASE_ANON_KEY` — the project's public/anon key. It is returned only through the public config endpoint and is not an administrator secret.
   - `SUPABASE_SERVICE_ROLE_KEY` — the service-role key. Server-side only; never use a `NEXT_PUBLIC_` prefix or put it in an HTML/JavaScript file.
   - `SAFA_ADMIN_SESSION_SECRET` — a unique random secret of at least 32 bytes, used to sign the eight-hour HTTP-only admin session.
   - `PUBLIC_CHAT_RATE_SECRET` — a separate random secret of at least 32 bytes, used to hash visitor IP addresses for the public AI rate limiter.
   - `OPENAI_API_KEY` — optional; required for live AI replies. It remains server-side.
   - `OPENAI_MODEL` — optional; defaults to `gpt-4o-mini`.

   `SAFA_ADMIN_PASSWORD` is only a backwards-compatible fallback for the existing tools when Supabase Auth is not configured. When Supabase is configured, administrator login uses Supabase Auth and its recovery flow instead.
6. Deploy, visit `/admin/login`, and sign in as the configured administrator. Successful sign-in redirects to `/admin/dashboard`. Use the dashboard's **Settings** page for public company contact details. Under **Website content**, create public JSON settings with these keys when needed:

   - `announcement`: `{"text":"Your announcement"}`
   - `homepage_hero`: `{"title":"Building your vision.","intro":"Your homepage introduction."}`
   - `founder_profile`: `{"name":"Founder name","role":"Founder","bio":"Approved company biography."}`

   Keep `Public website` enabled only for content intended for visitors. Projects, services, and gallery items must be explicitly published before appearing publicly. Published gallery images are stored in a private bucket and served with expiring signed URLs.

Customer registration and sign-in are in the homepage **Project updates** section. Customer project updates are visible only when an administrator associates the milestone with that customer's record, or when an update is explicitly made public under a published project. Enquiries and estimate requests are private and appear in their corresponding dashboard sections. The calculator still labels its locally calculated amounts as illustrative; only a customer-submitted request appears as a database estimate.

The dashboard, customer authentication, and serverless integrations require Vercel (or a compatible Node serverless deployment); opening `index.html` directly with `file://` does not provide authentication or database access. Apply Vercel Firewall rate limits to `/api/admin-login`, `/api/public-data`, and `/api/public-chat` as additional abuse controls. Public AI chat is limited to 10 requests per IP per 10 minutes in the database; configure provider spending limits before enabling it.

### Admin-only Innovation Studio and Future Lab

The 15 SAFA Future Lab pages remain protected by Routing Middleware and the same eight-hour signed HTTP-only admin session. Only `safaconstruction62@gmail.com`, with a matching Supabase `admin_profiles` row and `admin` role, is authorized when Supabase is configured. Without Supabase, the legacy server-side `SAFA_ADMIN_PASSWORD` plus `SAFA_ADMIN_SESSION_SECRET` mode remains available for the existing tools, but it does not enable customer records or the `/admin` data dashboard. Missing or incomplete authentication configuration fails closed.

### Deploying the AI endpoint to Vercel

1. Import or redeploy the project on Vercel. The `api/chat.js` file is automatically available as `/api/chat`.
2. In the Vercel project's **Settings → Environment Variables**, add `OPENAI_API_KEY` using a server-side API key. Do not place this key in `index.html`, `script.js`, or any `NEXT_PUBLIC_`/client-side variable.
3. Optionally add `OPENAI_MODEL` to select a model available to the account. The default is `gpt-4o-mini`.
4. Set provider spending limits and use Vercel's platform protections/rate controls before publicly advertising the endpoint.

Without the OpenAI key or Supabase-backed rate-limit configuration, the public assistant reports that secure AI is unavailable and falls back to the limited website guide. The private `/api/chat` endpoint remains administrator-only; `/api/public-chat` uses a separate database-backed per-IP rate limit. Opening `index.html` directly with `file://` cannot access these serverless endpoints.

### Text chat language support

The searchable language selector lists languages the AI endpoint can be asked to answer in and includes AI language detection for typed messages. When the chat endpoint is configured, the current message and recent conversation are sent to the AI provider. Visitors are warned not to enter sensitive details. The website-only fallback is limited to English and Tamil. Cost guidance asks for missing project details and clarifies that estimates are preliminary and depend on location, materials, labour, structural design, and site conditions.
