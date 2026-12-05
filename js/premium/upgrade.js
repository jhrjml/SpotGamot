(function () {
  const $ = (s) => document.querySelector(s);
  let billing = "monthly";

  function renderActive(p) {
    $("#content").innerHTML = `
      <div class="card p-6 md:p-8">
        <span class="pill">⭐ Premium active</span>
        <h2 class="font-extrabold text-xl mt-3">You’re all set</h2>
        <p class="mut text-sm mt-1">${p.billing === "yearly" ? "Yearly" : "Monthly"} plan · renews on ${new Date(p.until).toLocaleDateString("en-PH", { dateStyle: "medium" })}</p>
        <div class="flex flex-wrap gap-3 mt-6">
          <a href="../free/browse.html" class="btn">Find &amp; reserve a medicine</a>
          <a href="reservations.html" class="btn2">My reservations</a>
          <button id="cancel" type="button" class="btn2" style="color:var(--danger)">Cancel Premium</button>
        </div>
      </div>`;
    $("#cancel").onclick = () => {
      if (confirm("Cancel Premium? Existing reservations remain valid.")) {
        SG.session.cancelPremium();
        location.reload();
      }
    };
  }

  function renderPlans() {
    const price = SG.PRICES.premium[billing];
    $("#content").innerHTML = `
      <div class="flex items-center gap-3 text-sm font-semibold mb-5">
        <span>Monthly</span>
        <button id="sw" type="button" class="w-12 h-6 rounded-full relative cursor-pointer" style="background:var(--brand)" aria-label="Toggle yearly billing">
          <i class="absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all shadow-sm" style="left:${billing === "yearly" ? "1.5rem" : "0.125rem"}"></i>
        </button>
        <span>Yearly <span class="pill ml-1">Save 17%</span></span>
      </div>

      <div class="grid md:grid-cols-2 gap-5">
        <div class="card p-6" style="border:2px solid var(--brand)">
          <h2 class="font-extrabold text-lg">Premium Membership</h2>
          <p class="text-4xl font-extrabold mt-2">${SG.peso(price)}<span class="text-sm mut font-normal">/${billing === "yearly" ? "yr" : "mo"}</span></p>
          <ul class="text-sm mut mt-5 space-y-2.5">
            <li>✓ Everything in Free</li>
            <li>✓ Reserve medicine for express pick-up</li>
            <li>✓ Pay online via GCash, Maya, or card</li>
            <li>✓ Full reservation tracking &amp; history</li>
          </ul>
        </div>

        <div class="card p-6 flex flex-col justify-between">
          <div>
            <h2 class="font-extrabold text-lg">Payment method</h2>
            <label class="text-sm font-semibold block mt-4 mb-1.5" for="pay">Choose gateway</label>
            <select id="pay" class="inp">
              <option>GCash</option>
              <option>Maya</option>
              <option>Credit / debit card</option>
            </select>
            <p class="text-xs mut mt-3">Simulated checkout for demo purposes—no real charge is processed.</p>
          </div>
          <button id="buy" type="button" class="btn w-full mt-5 py-3">Pay ${SG.peso(price)} &amp; activate</button>
        </div>
      </div>`;

    $("#sw").onclick = () => {
      billing = billing === "monthly" ? "yearly" : "monthly";
      renderPlans();
    };
    $("#buy").onclick = () => {
      SG.session.activate(billing);
      location.href = "../free/browse.html";
    };
  }

  const p = SG.session.premium();
  p ? renderActive(p) : renderPlans();
})();