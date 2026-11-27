const customerPortal = document.querySelector("#customer-portal");
if (customerPortal) {
  const customerAuthForm = document.querySelector("#customer-auth-form");
  const customerStatus = document.querySelector("#customer-portal-status");
  const customerFeedback = document.querySelector("#customer-auth-feedback");
  const customerUpdates = document.querySelector("#customer-project-updates");
  const customerSignOut = document.querySelector("#customer-sign-out");
  const customerNameLabel = document.querySelector("#customer-name-label");
  const customerPhoneLabel = document.querySelector("#customer-phone-label");
  const customerPasswordInput = document.querySelector("#customer-auth-password");
  const customerPasswordHint = document.querySelector("#customer-password-hint");
  const customerSubmit = document.querySelector("#customer-auth-submit");
  const customerSwitch = document.querySelector("#customer-auth-switch");
  const tokenKey = "safa_customer_access_token";
  let supabaseConfig = null;
  let isRegistering = false;

  const setCustomerFeedback = (message) => { customerFeedback.textContent = message; };
  const clearCustomerSession = () => {
    sessionStorage.removeItem(tokenKey);
    customerUpdates.replaceChildren();
    customerUpdates.hidden = true;
    customerSignOut.hidden = true;
    customerAuthForm.hidden = false;
  };
  const customerAuthRequest = async (path, body, token = "") => {
    const response = await fetch(`${supabaseConfig.url}/auth/v1/${path}`, {
      method: "POST",
      headers: {
        apikey: supabaseConfig.anonKey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.msg || result.message || result.error_description || "The customer account request could not be completed.");
    return result;
  };
  const renderCustomerUpdates = async (token) => {
    const profileResponse = await fetch(`${supabaseConfig.url}/rest/v1/rpc/get_my_customer_profile`, {
      method: "POST",
      headers: {
        apikey: supabaseConfig.anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    });
    const profileRows = await profileResponse.json().catch(() => []);
    if (!profileResponse.ok) throw new Error("Your customer profile could not be loaded.");
    if (!Array.isArray(profileRows) || !profileRows.length) {
      throw new Error("Your customer profile is not available yet. Contact SAFA for help linking your account.");
    }
    const profile = profileRows[0];
    const updatesResponse = await fetch(`${supabaseConfig.url}/rest/v1/rpc/get_my_project_updates`, {
      method: "POST",
      headers: {
        apikey: supabaseConfig.anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    });
    const updates = await updatesResponse.json().catch(() => []);
    if (!updatesResponse.ok) throw new Error("Project updates could not be loaded.");
    customerAuthForm.hidden = true;
    customerSignOut.hidden = false;
    customerUpdates.replaceChildren();
    const greeting = document.createElement("p");
    greeting.className = "customer-greeting";
    greeting.textContent = `Signed in as ${profile.full_name || profile.email}.`;
    customerUpdates.append(greeting);
    if (!Array.isArray(updates) || !updates.length) {
      const empty = document.createElement("p");
      empty.className = "customer-empty-state";
      empty.textContent = "There are no project updates assigned to your account yet.";
      customerUpdates.append(empty);
    } else {
      updates.forEach((update) => {
        const card = document.createElement("article");
        card.className = "customer-update";
        const heading = document.createElement("h3");
        heading.textContent = update.title;
        const date = document.createElement("time");
        date.dateTime = update.created_at;
        date.textContent = new Date(update.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
        const progress = document.createElement("p");
        progress.className = "customer-update-progress";
        progress.textContent = `${update.progress}% complete`;
        const details = document.createElement("p");
        details.textContent = update.details || "No additional details were provided.";
        card.append(heading, date, progress, details);
        customerUpdates.append(card);
      });
    }
    customerUpdates.hidden = false;
    customerStatus.textContent = "Secure customer account connected";
    setCustomerFeedback("");
  };
  const signInWithToken = async (token) => {
    const response = await fetch(`${supabaseConfig.url}/auth/v1/user`, {
      headers: { apikey: supabaseConfig.anonKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const user = await response.json().catch(() => ({}));
    if (!response.ok || !user.id) throw new Error("Your sign-in has expired. Please sign in again.");
    sessionStorage.setItem(tokenKey, token);
    try {
      await renderCustomerUpdates(token);
    } catch (error) {
      sessionStorage.removeItem(tokenKey);
      throw error;
    }
  };

  customerSwitch.addEventListener("click", () => {
    isRegistering = !isRegistering;
    customerNameLabel.hidden = !isRegistering;
    customerPhoneLabel.hidden = !isRegistering;
    customerNameLabel.querySelector("input").required = isRegistering;
    customerSubmit.textContent = isRegistering ? "Create customer account" : "Sign in";
    customerSwitch.textContent = isRegistering ? "I already have an account" : "Create account";
    customerPasswordInput.autocomplete = isRegistering ? "new-password" : "current-password";
    customerPasswordInput.minLength = isRegistering ? 10 : 1;
    customerPasswordHint.hidden = !isRegistering;
    setCustomerFeedback("");
  });

  customerAuthForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!supabaseConfig) return;
    const formData = new FormData(customerAuthForm);
    const email = String(formData.get("email")).trim();
    const password = String(formData.get("password"));
    if (isRegistering && password.length < 10) {
      setCustomerFeedback("Choose a password with at least 10 characters.");
      customerPasswordInput.focus();
      return;
    }
    customerSubmit.disabled = true;
    setCustomerFeedback(isRegistering ? "Creating your customer account…" : "Signing in securely…");
    try {
      if (isRegistering) {
        const result = await customerAuthRequest("signup", {
          email,
          password,
          data: {
            full_name: String(formData.get("full_name")).trim(),
            phone: String(formData.get("phone") || "").trim(),
          },
        });
        if (!result.access_token) {
          setCustomerFeedback("Account created. Check your email to confirm the address, then sign in.");
          return;
        }
        await signInWithToken(result.access_token);
      } else {
        const result = await customerAuthRequest("token?grant_type=password", { email, password });
        await signInWithToken(result.access_token);
      }
    } catch (error) {
      setCustomerFeedback(error.message);
    } finally {
      customerSubmit.disabled = false;
    }
  });

  customerSignOut.addEventListener("click", async () => {
    const token = sessionStorage.getItem(tokenKey);
    customerSignOut.disabled = true;
    try {
      if (token && supabaseConfig) await customerAuthRequest("logout", {}, token);
    } catch (error) {
      console.warn("SAFA customer sign-out provider request failed:", error.message);
    } finally {
      clearCustomerSession();
      customerSignOut.disabled = false;
      customerStatus.textContent = "Signed out";
      setCustomerFeedback("You have been signed out.");
    }
  });

  const initializeCustomerPortal = async () => {
    try {
      const response = await fetch("/api/public-config", { cache: "no-store" });
      if (!response.ok) throw new Error("Customer account services are not configured.");
      supabaseConfig = await response.json();
      customerStatus.textContent = "Secure customer accounts are ready";
      const token = sessionStorage.getItem(tokenKey);
      if (token) {
        try { await signInWithToken(token); }
        catch (error) {
          clearCustomerSession();
          setCustomerFeedback(error.message);
        }
      }
    } catch (error) {
      customerStatus.textContent = "Customer accounts are not configured";
      setCustomerFeedback(error.message);
      customerSubmit.disabled = true;
      customerSwitch.disabled = true;
    }
  };

  initializeCustomerPortal();
}
