(function () {
  const $ = (s) => document.querySelector(s);

  SG.auth.ready.then(() => {
    if (SG.auth.user && SG.auth.role() === "owner") {
      SG.auth.goHome("pages/owner/dashboard.html");
    }
  });

  $("#show").onchange = (e) => {
    $("#pw").type = e.target.checked ? "text" : "password";
  };

  $("#f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#err");
    const btn = $("#go");
    errEl.textContent = "";

    btn.disabled = true;
    btn.textContent = "Verifying access…";

    const res = await SG.auth.signIn($("#email").value.trim(), $("#pw").value);
    if (res.error) {
      errEl.textContent = "Invalid admin credentials. Please check your email and password.";
      btn.disabled = false;
      btn.textContent = "Sign in to Admin Console";
      return;
    }

    if (res.role !== "owner") {
      await SG.auth.client.auth.signOut();
      SG.auth.user = null;
      SG.auth.profile = null;
      errEl.textContent = "This account does not have owner permissions.";
      btn.disabled = false;
      btn.textContent = "Sign in to Admin Console";
      return;
    }

    SG.auth.goHome("pages/owner/dashboard.html");
  });
})();