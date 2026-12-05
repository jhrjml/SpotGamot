// Kept synchronized with js/auth/signup.js for backwards compatibility.
(function () {
  const $ = (s) => document.querySelector(s);
  const PARTNER_PAGE = "pages/pharmacy/signup.html";
  const passedNext = SG.auth.safeNext(SG.qs("next"));

  const type = () => {
    const checked = document.querySelector("[name=type]:checked");
    return checked ? checked.value : "customer";
  };

  function paintType() {
    const t = type();
    $("#t-customer").classList.toggle("on", t === "customer");
    $("#t-pharmacy").classList.toggle("on", t === "pharmacy");
    $("#typeNote").textContent =
      t === "pharmacy"
        ? "After creating your account, you’ll register your drugstore’s details for SpotGamot team verification."
        : "Search medicines across nearby pharmacies and compare live stock prices.";
  }

  document.querySelectorAll("[name=type]").forEach((r) => (r.onchange = paintType));
  if (SG.qs("as") === "pharmacy") {
    const phRadio = document.querySelector("[value=pharmacy]");
    if (phRadio) phRadio.checked = true;
  }
  paintType();

  if (passedNext) $("#toLogin").href = "login.html?next=" + encodeURIComponent(passedNext);

  SG.auth.ready.then(() => {
    if (SG.auth.user) SG.auth.goHome(passedNext);
  });

  $("#show").onchange = (e) => {
    $("#pw").type = $("#pw2").type = e.target.checked ? "text" : "password";
  };

  function friendly(msg) {
    msg = (msg || "").toLowerCase();
    if (msg.includes("already")) return "That email already has an account. Try logging in instead.";
    if (msg.includes("password")) return "Please choose a stronger password (at least 8 characters).";
    if (msg.includes("rate limit") || msg.includes("too many")) return "Too many attempts. Please wait a few minutes and try again.";
    if (msg.includes("invalid email")) return "Please enter a valid email address.";
    return "Couldn’t create your account. Please try again.";
  }

  $("#f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#err");
    const btn = $("#go");
    errEl.textContent = "";

    const fullName = $("#name").value.trim();
    const email = $("#email").value.trim();
    const password = $("#pw").value;
    const confirm = $("#pw2").value;

    if (!fullName) {
      errEl.textContent = "Please enter your full name.";
      return;
    }
    if (password !== confirm) {
      errEl.textContent = "Passwords don’t match.";
      return;
    }

    const accountType = type();
    const next = passedNext || (accountType === "pharmacy" ? PARTNER_PAGE : null);

    btn.disabled = true;
    btn.textContent = "Creating account…";

    let res;
    try {
      res = await SG.auth.signUp({
        email,
        password,
        fullName,
        accountType,
        next
      });
    } catch (err) {
      res = { error: { message: String((err && err.message) || err) } };
    }

    if (res.error) {
      console.error("SIGNUP ERROR:", res.error);
      errEl.textContent = friendly(res.error.message);
      btn.disabled = false;
      btn.textContent = "Create account";
      return;
    }

    if (res.signedIn) {
      return SG.auth.goHome(next);
    }

    $("#box").innerHTML = `
      <div class="w-12 h-12 rounded-2xl grid place-items-center text-2xl mb-4" style="background:var(--soft)">📧</div>
      <h1 class="text-2xl font-extrabold tracking-tight">Check your inbox</h1>
      <p class="mut text-sm mt-2 leading-relaxed">
        We sent a confirmation link to <b style="color:var(--text)">${SG.esc(email)}</b>. Click the link in your email, then log in to continue.
      </p>
      <a href="login.html${next ? "?next=" + encodeURIComponent(next) : ""}" class="btn w-full mt-6 py-3">Go to log in</a>`;
  });
})();