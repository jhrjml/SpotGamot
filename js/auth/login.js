(function () {
  const $ = (s) => document.querySelector(s);
  const next = SG.auth.safeNext(SG.qs("next"));

  if (next) $("#toSignup").href = "signup.html?next=" + encodeURIComponent(next);

  // Skip login screen if already authenticated
  SG.auth.ready.then(() => {
    if (SG.auth.user) SG.auth.goHome(next);
  });

  $("#show").onchange = (e) => {
    $("#pw").type = e.target.checked ? "text" : "password";
  };

  function friendly(msg) {
    msg = (msg || "").toLowerCase();
    if (msg.includes("invalid login") || msg.includes("invalid credentials")) return "Incorrect email or password.";
    if (msg.includes("not confirmed")) return "Please confirm your email first—check your inbox for our verification link.";
    if (msg.includes("rate limit") || msg.includes("too many")) return "Too many login attempts. Please wait a minute and try again.";
    return "Couldn’t log you in. Please check your details and try again.";
  }

  $("#f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#err");
    const btn = $("#go");
    errEl.textContent = "";

    const email = $("#email").value.trim();
    const password = $("#pw").value;
    if (!email || !password) {
      errEl.textContent = "Please enter both your email and password.";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Logging in…";

    try {
      const res = await SG.auth.signIn(email, password);
      if (res.error) {
        console.error("LOGIN ERROR:", res.error);
        errEl.textContent = friendly(res.error.message);
        btn.disabled = false;
        btn.textContent = "Log in";
        return;
      }
      SG.auth.goHome(next);
    } catch (err) {
      console.error("UNEXPECTED LOGIN ERROR:", err);
      errEl.textContent = "Network error while logging in. Please try again.";
      btn.disabled = false;
      btn.textContent = "Log in";
    }
  });
})();