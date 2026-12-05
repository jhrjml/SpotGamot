(function () {
  const $ = (s) => document.querySelector(s);
  const box = $("#box");
  let mode = "";

  function showEmailForm() {
    mode = "email";
    box.innerHTML = `
      <div class="w-11 h-11 rounded-2xl grid place-items-center text-xl mb-4" style="background:var(--soft)">🔑</div>
      <h1 class="text-2xl font-extrabold tracking-tight">Reset your password</h1>
      <p class="mut text-sm mt-1">Enter your account email and we’ll send you a password reset link.</p>
      <form id="f" class="mt-6 space-y-4">
        <div>
          <label class="text-sm font-semibold block mb-1.5" for="email">Email address</label>
          <input id="email" type="email" class="inp" placeholder="you@example.com" autocomplete="email" required>
        </div>
        <p id="msg" class="text-sm font-medium" role="status"></p>
        <button id="sendBtn" type="submit" class="btn w-full py-3">Send reset link</button>
      </form>
      <p class="text-sm text-center mt-6 pt-5 border-t" style="border-color:var(--line)">
        <a href="login.html" class="br font-bold hover:underline">← Back to log in</a>
      </p>`;

    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#sendBtn");
      const msg = $("#msg");
      btn.disabled = true;
      btn.textContent = "Sending…";

      const { error } = await SG.auth.sendReset($("#email").value.trim());
      msg.style.color = error ? "var(--danger)" : "var(--brand)";
      msg.textContent = error
        ? "Couldn’t send the reset email right now. Please try again in a moment."
        : "If an account exists for that email, a reset link is on its way.";

      btn.disabled = false;
      btn.textContent = "Send reset link";
    };
  }

  function showNewPassword() {
    if (mode === "new") return;
    mode = "new";
    box.innerHTML = `
      <div class="w-11 h-11 rounded-2xl grid place-items-center text-xl mb-4" style="background:var(--soft)">🛡️</div>
      <h1 class="text-2xl font-extrabold tracking-tight">Choose a new password</h1>
      <p class="mut text-sm mt-1">Create a strong password with at least 8 characters.</p>
      <form id="f" class="mt-6 space-y-4">
        <div>
          <label class="text-sm font-semibold block mb-1.5" for="pw">New password</label>
          <input id="pw" type="password" class="inp" minlength="8" autocomplete="new-password" required>
        </div>
        <div>
          <label class="text-sm font-semibold block mb-1.5" for="pw2">Confirm new password</label>
          <input id="pw2" type="password" class="inp" minlength="8" autocomplete="new-password" required>
        </div>
        <p id="msg" class="alert-err" role="alert"></p>
        <button id="saveBtn" type="submit" class="btn w-full py-3">Save new password</button>
      </form>`;

    $("#f").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#msg");
      const btn = $("#saveBtn");
      msg.textContent = "";

      if ($("#pw").value !== $("#pw2").value) {
        msg.textContent = "Passwords don’t match.";
        return;
      }

      btn.disabled = true;
      btn.textContent = "Saving…";

      const { error } = await SG.auth.setPassword($("#pw").value);
      if (error) {
        msg.textContent = "This reset link has expired. Please request a new one.";
        btn.disabled = false;
        btn.textContent = "Save new password";
        return;
      }
      await SG.auth.refresh();
      SG.auth.goHome();
    };
  }

  SG.auth.client.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") showNewPassword();
  });

  /type=recovery/.test(SG.auth.initialHash) ? showNewPassword() : showEmailForm();
})();