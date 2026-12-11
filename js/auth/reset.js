(function () {
  const $ = (s) => document.querySelector(s);
  const box = $("#box");
  let mode = "";

  function showEmailForm() {
    mode = "email";
    box.innerHTML = `
      <div class="text-center">
        <h1 class="text-2xl sm:text-[1.75rem] font-extrabold tracking-tight" style="color: var(--text)">
          Reset your password
        </h1>
        <p class="mut text-xs sm:text-sm mt-1.5 max-w-xs mx-auto">
          Enter your account email and we’ll send you a password reset link.
        </p>
      </div>

      <form id="f" class="mt-6 space-y-4">
        <div>
          <label class="sr-only" for="email">Email address</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-3.5 flex items-center mut pointer-events-none">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="5" width="18" height="14" rx="2.5"></rect>
                <path d="M3 7l9 6 9-6"></path>
              </svg>
            </span>
            <input
              id="email"
              type="email"
              class="auth-inp"
              placeholder="Email address"
              autocomplete="email"
              required
            >
          </div>
        </div>

        <p id="msg" class="text-xs font-semibold text-center" role="status"></p>

        <button
          id="sendBtn"
          type="submit"
          class="auth-pill-btn w-full py-3 px-6 rounded-full text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <span id="sendBtnLabel">Send reset link</span>
        </button>
      </form>

      <div class="mt-6 pt-5 border-t text-center text-xs mut" style="border-color: var(--line)">
        Remembered your password?
        <a href="login.html" class="font-extrabold br hover:underline ml-1">Back to log in</a>
      </div>`;

    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#sendBtn");
      const label = $("#sendBtnLabel");
      const msg = $("#msg");
      btn.disabled = true;
      label.textContent = "Sending…";

      const { error } = await SG.auth.sendReset($("#email").value.trim());
      msg.style.color = error ? "var(--danger)" : "var(--brand)";
      msg.textContent = error
        ? "Couldn’t send the reset email right now. Please try again in a moment."
        : "If an account exists for that email, a reset link is on its way.";

      btn.disabled = false;
      label.textContent = "Send reset link";
    };
  }

  function showNewPassword() {
    if (mode === "new") return;
    mode = "new";
    box.innerHTML = `
      <div class="text-center">
        <h1 class="text-2xl sm:text-[1.75rem] font-extrabold tracking-tight" style="color: var(--text)">
          Choose a new password
        </h1>
        <p class="mut text-xs sm:text-sm mt-1.5 max-w-xs mx-auto">
          Create a strong password with at least 8 characters.
        </p>
      </div>

      <form id="f" class="mt-6 space-y-3.5">
        <div>
          <label class="sr-only" for="pw">New password</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-3.5 flex items-center mut pointer-events-none">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="4" y="11" width="16" height="9" rx="2"></rect>
                <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
              </svg>
            </span>
            <input
              id="pw"
              type="password"
              class="auth-inp pr-11"
              placeholder="New password (8+ characters)"
              minlength="8"
              autocomplete="new-password"
              required
            >
            <button
              type="button"
              data-toggle-pw
              class="absolute inset-y-0 right-3.5 flex items-center mut hover:opacity-80 transition"
              aria-label="Toggle password visibility"
            >
              <svg class="w-4 h-4 eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              <svg class="w-4 h-4 eye-closed hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.4 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94"></path>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.4 0 10 7 10 7a21.8 21.8 0 0 1-3.17 4.49"></path>
                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
                <line x1="2" y1="2" x2="22" y2="22"></line>
              </svg>
            </button>
          </div>
        </div>

        <div>
          <label class="sr-only" for="pw2">Confirm new password</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-3.5 flex items-center mut pointer-events-none">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
            </span>
            <input
              id="pw2"
              type="password"
              class="auth-inp pr-11"
              placeholder="Confirm new password"
              minlength="8"
              autocomplete="new-password"
              required
            >
            <button
              type="button"
              data-toggle-pw
              class="absolute inset-y-0 right-3.5 flex items-center mut hover:opacity-80 transition"
              aria-label="Toggle confirm password visibility"
            >
              <svg class="w-4 h-4 eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              <svg class="w-4 h-4 eye-closed hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.4 0-10-7-10-7a21.8 21.8 0 0 1 5.06-5.94"></path>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.4 0 10 7 10 7a21.8 21.8 0 0 1-3.17 4.49"></path>
                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
                <line x1="2" y1="2" x2="22" y2="22"></line>
              </svg>
            </button>
          </div>
        </div>

        <label class="flex items-center gap-2 text-xs mut cursor-pointer select-none pt-0.5">
          <input id="showPw" type="checkbox"> Show passwords
        </label>

        <p id="msg" class="alert-err" role="alert"></p>

        <button
          id="saveBtn"
          type="submit"
          class="auth-pill-btn w-full py-3 px-6 rounded-full text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <span id="saveBtnLabel">Save new password</span>
        </button>
      </form>`;

    const pwEl = $("#pw");
    const pw2El = $("#pw2");
    const showPwEl = $("#showPw");

    function syncPasswordVisibility(visible) {
      const type = visible ? "text" : "password";
      pwEl.type = type;
      pw2El.type = type;
      showPwEl.checked = visible;
      document.querySelectorAll(".eye-open").forEach((el) => el.classList.toggle("hidden", visible));
      document.querySelectorAll(".eye-closed").forEach((el) => el.classList.toggle("hidden", !visible));
    }

    showPwEl.addEventListener("change", (e) => syncPasswordVisibility(e.target.checked));
    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.addEventListener("click", () => syncPasswordVisibility(pwEl.type === "password"));
    });

    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#msg");
      const btn = $("#saveBtn");
      const label = $("#saveBtnLabel");
      msg.textContent = "";

      if (pwEl.value !== pw2El.value) {
        msg.textContent = "Passwords don’t match.";
        return;
      }

      btn.disabled = true;
      label.textContent = "Saving…";

      const { error } = await SG.auth.setPassword(pwEl.value);
      if (error) {
        msg.textContent = "This reset link has expired. Please request a new one.";
        btn.disabled = false;
        label.textContent = "Save new password";
        return;
      }
      await SG.auth.refresh();
      SG.auth.goHome();
    };
  }

  if (SG.auth && SG.auth.client) {
    SG.auth.client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") showNewPassword();
    });
  }

  /type=recovery/.test((SG.auth && SG.auth.initialHash) || "")
    ? showNewPassword()
    : showEmailForm();
})();