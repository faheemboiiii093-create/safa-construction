const form = document.querySelector("#admin-login-form");
const status = document.querySelector("#login-status");
const submitButton = form.querySelector("button[type='submit']");
const passwordInput = document.querySelector("#admin-password");
const passwordToggle = document.querySelector("#password-toggle");
const forgotPassword = document.querySelector("#forgot-password");
const resetForm = form;
const resetPasswordForm = document.querySelector("#admin-new-password-form");

passwordToggle?.addEventListener("click", () => {
  const shouldShow = passwordInput.type === "password";
  passwordInput.type = shouldShow ? "text" : "password";
  passwordToggle.textContent = shouldShow ? "Hide" : "Show";
  passwordToggle.setAttribute("aria-pressed", String(shouldShow));
  passwordToggle.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
  passwordInput.focus();
});

forgotPassword?.addEventListener("click", async () => {
  forgotPassword.disabled = true;
  status.textContent = "Requesting a secure reset link…";
  try {
    const response = await fetch("/api/admin-password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ action: "request" }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "A password reset link could not be sent.");
    status.textContent = result.message;
  } catch (error) {
    status.textContent = error.message || "A password reset link could not be sent.";
  } finally {
    forgotPassword.disabled = false;
  }
});

const recoveryToken = new URLSearchParams(window.location.hash.slice(1)).get("access_token");
if (recoveryToken && resetPasswordForm && resetForm) {
  resetForm.hidden = true;
  document.querySelector("#admin-reset-form").hidden = true;
  resetPasswordForm.hidden = false;
  status.textContent = "Choose a new password for the verified administrator account.";
  resetPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = resetPasswordForm.elements.password.value;
    const confirmation = resetPasswordForm.elements.confirmation.value;
    if (password.length < 14 || password !== confirmation) {
      status.textContent = password.length < 14
        ? "Use a password with at least 14 characters."
        : "The passwords do not match.";
      return;
    }
    const button = resetPasswordForm.querySelector("button[type='submit']");
    button.disabled = true;
    status.textContent = "Updating your password…";
    try {
      const response = await fetch("/api/admin-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ action: "update", accessToken: recoveryToken, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The password could not be updated.");
      window.history.replaceState(null, "", window.location.pathname);
      resetPasswordForm.hidden = true;
      status.textContent = "Password updated. You can now sign in securely.";
    } catch (error) {
      status.textContent = error.message || "The password could not be updated.";
    } finally {
      button.disabled = false;
    }
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  if (window.location.protocol !== "https:" &&
      !(window.location.protocol === "http:" && isLocalHost)) {
    status.textContent = "Admin sign-in requires the deployed HTTPS website or a local development server at localhost. Open Admin Login from the SAFA website instead of opening this HTML file directly.";
    return;
  }

  submitButton.disabled = true;
  status.textContent = "Checking admin credentials…";

  try {
    const response = await fetch("/api/admin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({
        email: form.elements.email.value,
        password: form.elements.password.value,
        next: new URLSearchParams(window.location.search).get("next") || "/admin/dashboard",
      }),
    });
    const responseText = await response.text();
    let result = {};
    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error("The sign-in service could not respond correctly. Please open the deployed HTTPS website and try again.");
    }
    if (!response.ok) throw new Error(result.error || "Sign-in failed. Please try again.");

    const requestedPath = new URLSearchParams(window.location.search).get("next");
    let destination = "/admin/dashboard";
    if (requestedPath) {
      const requestedUrl = new URL(requestedPath, window.location.origin);
      if (requestedUrl.origin === window.location.origin &&
          (requestedUrl.pathname.startsWith("/tools/") ||
           requestedUrl.pathname === "/admin" ||
           requestedUrl.pathname === "/admin/dashboard")) {
        destination = `${requestedUrl.pathname}${requestedUrl.search}${requestedUrl.hash}`;
      }
    }
    window.location.replace(destination);
  } catch (error) {
    status.textContent = error.message;
    submitButton.disabled = false;
  }
});
