window.SG = window.SG || {};

(function () {
  const root = () => document.body.dataset.root || "./";
  const page = () => document.body.dataset.page || "";
  const area = () => document.body.dataset.area || "public";

  // Gate all customer/free service pages behind sign-up / login
  const isGatedFreePage = /\/pages\/free\/[\w-]+\.html$/i.test(
    location.pathname,
  );
  if (isGatedFreePage) {
    document.documentElement.style.visibility = "hidden";
  }

  let pendingReserve = null;

  SG.session = SG.session || {
    isPremium() {
      return Boolean(
        SG.auth &&
        typeof SG.auth.isPremium === "function" &&
        SG.auth.isPremium(),
      );
    },
  };

  SG.openUpgradeModal = () => openUpgradeModal();

  // Entry point for "Reserve" buttons across Browse, Medicine, Drugstores, and Map
  SG.startReserve = async function (medId, storeId) {
    if (SG.auth && SG.auth.ready) {
      await SG.auth.ready;
    }

    if (!SG.auth || !SG.auth.user) {
      location.href = root() + "pages/auth/signup.html";
      return;
    }

    const isPrem = SG.auth.ensurePremium
      ? await SG.auth.ensurePremium()
      : SG.session.isPremium();

    if (!isPrem) {
      pendingReserve = { medId: Number(medId), storeId: Number(storeId) };
      openUpgradeModal();
      return;
    }

    openReserveModal(Number(medId), Number(storeId));
  };

  function navLinks(loggedIn, role, isPrem = false) {
    const r = root();
    const p = page();
    const link = (href, label, key) =>
      `<a href="${r}${href}" class="px-3 py-1.5 rounded-xl text-sm font-semibold transition whitespace-nowrap ${
        p === key ? "br" : "mut hover:opacity-80"
      }" style="${p === key ? "background:var(--surface-2)" : ""}">${label}</a>`;

    if (area() === "pharmacy") {
      return [
        link(
          "pages/pharmacy/dashboard.html",
          "Pharmacy dashboard",
          "pharmacy-dash",
        ),
        link(
          "pages/pharmacy/reservations.html",
          "Reservations",
          "pharmacy-res",
        ),
      ].join("");
    }

    if (area() === "owner") {
      return [
        link("pages/owner/dashboard.html", "Admin console", "owner-dash"),
      ].join("");
    }

    // Signed-in pharmacy / owner accounts never see customer links, even on public-area pages (e.g. drugstore signup)
    if (loggedIn && role === "pharmacy") {
      return [
        link(
          "pages/pharmacy/dashboard.html",
          "Pharmacy dashboard",
          "pharmacy-dash",
        ),
        link(
          "pages/pharmacy/reservations.html",
          "Reservations",
          "pharmacy-res",
        ),
      ].join("");
    }
    if (loggedIn && role === "owner") {
      return link("pages/owner/dashboard.html", "Admin console", "owner-dash");
    }

    // Logged-out visitors only see Home & How it works
    if (!loggedIn) {
      return [
        link("index.html", "Home", "home"),
        `<a href="${r}index.html#how-it-works" class="px-3 py-1.5 rounded-xl text-sm font-semibold mut hover:opacity-80 transition">How it works</a>`,
      ].join("");
    }

    // Signed-in customer navigation (Premium users get Reservations in top nav like pharmacy partners)
    const links = [
      link("pages/free/browse.html", "Find medicine", "browse"),
      link("pages/free/drugstores.html", "Drugstores", "drugstores"),
      link("pages/free/map.html", "Map", "map"),
    ];

    if (role === "customer" && (isPrem || SG.session.isPremium())) {
      links.push(
        link("pages/free/reservations.html", "Reservations", "reservations"),
        link("pages/free/my-medicine.html", "My medicine", "my-medicine"),
      );
    }

    return links.join("");
  }

  function renderHeader(loggedIn, role, isPrem = false) {
    const header = document.getElementById("app-header");
    if (!header) return;
    const r = root();
    const brandDest =
      loggedIn && role === "pharmacy"
        ? "pages/pharmacy/dashboard.html"
        : loggedIn && role === "owner"
          ? "pages/owner/dashboard.html"
          : loggedIn
            ? "pages/free/browse.html"
            : "index.html";

    header.innerHTML = `
      <header class="sticky top-0 z-30 border-b backdrop-blur bg-white/95" style="border-color:var(--line)">
        <div class="max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div class="flex items-center gap-5 overflow-x-auto">
            <a href="${r}${brandDest}" class="flex items-center gap-2.5 font-extrabold text-lg tracking-tight shrink-0">
              <span class="w-8 h-8 rounded-xl grid place-items-center text-white font-black text-base" style="background:var(--brand)">+</span>
              <span>Spot<span class="br">Gamot</span></span>
            </a>
            <nav class="flex items-center gap-1" aria-label="Main navigation">
              ${navLinks(loggedIn, role, isPrem)}
            </nav>
          </div>

          <div id="acct" class="flex items-center gap-2.5 shrink-0">
            <a href="${r}pages/auth/login.html" class="px-3 py-1.5 text-sm font-semibold mut hover:opacity-80 transition">Log in</a>
            <a href="${r}pages/auth/signup.html" class="btn text-sm py-2 px-4">Create an account</a>
          </div>
        </div>
      </header>`;
  }

  function renderFooter() {
    const footer = document.getElementById("app-footer");
    if (!footer) return;

    footer.innerHTML = `
      <footer class="border-t mt-16 py-8 text-xs mut bg-white" style="border-color:var(--line)">
        <div class="max-w-[1600px] mx-auto px-4 text-center">
          © ${new Date().getFullYear()} <b style="color:var(--text)">SpotGamot</b> · Real-time medicine availability near you.
        </div>
      </footer>`;
  }

  // ---------- Edit Profile Modal ----------
  function openProfileModal() {
    let modal = document.getElementById("sgProfileModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sgProfileModal";
      modal.className = "modal";
      modal.innerHTML = `
        <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-lg font-extrabold tracking-tight">Update your profile</h3>
            <button type="button" data-close-modal="sgProfileModal" class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut" style="border-color:var(--line);background:var(--bg)">✕</button>
          </div>
          <form id="sgProfileForm" class="space-y-4">
            <div>
              <label for="sgProfName" class="block text-xs font-bold mb-1.5">Full name</label>
              <input id="sgProfName" type="text" class="inp" required>
            </div>
            <div>
              <label class="block text-xs font-bold mb-1.5">Email address</label>
              <input id="sgProfEmail" type="email" class="inp opacity-75" disabled>
            </div>
            <p id="sgProfErr" class="alert-err" role="alert"></p>
            <div class="flex justify-end gap-2 pt-1">
              <button type="button" data-close-modal="sgProfileModal" class="btn2 text-sm">Cancel</button>
              <button id="sgProfSave" type="submit" class="btn text-sm">Save changes</button>
            </div>
          </form>
        </div>`;
      document.body.appendChild(modal);

      modal.addEventListener("click", (e) => {
        if (
          e.target === modal ||
          e.target.closest("[data-close-modal='sgProfileModal']")
        ) {
          modal.classList.remove("open");
        }
      });

      document
        .getElementById("sgProfileForm")
        .addEventListener("submit", async (e) => {
          e.preventDefault();
          const errEl = document.getElementById("sgProfErr");
          const saveBtn = document.getElementById("sgProfSave");
          errEl.textContent = "";
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving…";

          const res = await SG.auth.updateFullName(
            document.getElementById("sgProfName").value,
          );
          saveBtn.disabled = false;
          saveBtn.textContent = "Save changes";

          if (res.error) {
            errEl.textContent =
              res.error.message || "Could not update profile.";
            return;
          }
          modal.classList.remove("open");
          paintAccountClean();
        });
    }

    const user = SG.auth && SG.auth.user;
    const currentName =
      (SG.auth && SG.auth.profile && SG.auth.profile.full_name) ||
      (user && user.email) ||
      "";
    document.getElementById("sgProfName").value = currentName;
    document.getElementById("sgProfEmail").value = (user && user.email) || "";
    document.getElementById("sgProfErr").textContent = "";
    modal.classList.add("open");
  }

  // ---------- Cancel Premium Confirmation Modal ----------
  function openCancelPremiumModal() {
    let modal = document.getElementById("sgCancelPremModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sgCancelPremModal";
      modal.className = "modal";
      modal.innerHTML = `
        <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl grid place-items-center text-xl shrink-0" style="background:#fee2e2">⚠️</div>
              <h3 class="text-lg font-extrabold tracking-tight">Cancel Premium?</h3>
            </div>
            <button type="button" data-close-modal="sgCancelPremModal" class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)" aria-label="Close">✕</button>
          </div>
          <p class="text-sm mut leading-relaxed">
            You will lose Premium benefits such as online reservations and express pick-up.
            Your existing reservations stay valid.
          </p>
          <p id="sgCancelPremErr" class="alert-err" role="alert"></p>
          <div class="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" data-close-modal="sgCancelPremModal" class="btn2 text-sm">Keep Premium</button>
            <button id="sgCancelPremConfirm" type="button" class="btn text-sm" style="background:var(--danger);border-color:var(--danger);color:#fff">Yes, cancel Premium</button>
          </div>
        </div>`;
      document.body.appendChild(modal);

      modal.addEventListener("click", (e) => {
        if (
          e.target === modal ||
          e.target.closest("[data-close-modal='sgCancelPremModal']")
        ) {
          modal.classList.remove("open");
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") modal.classList.remove("open");
      });

      document
        .getElementById("sgCancelPremConfirm")
        .addEventListener("click", async () => {
          const btn = document.getElementById("sgCancelPremConfirm");
          const errEl = document.getElementById("sgCancelPremErr");
          errEl.textContent = "";
          btn.disabled = true;
          btn.textContent = "Cancelling…";

          const res = await SG.auth.cancelPremium();
          if (res.error) {
            errEl.textContent =
              res.error.message || "Could not cancel Premium.";
            btn.disabled = false;
            btn.textContent = "Yes, cancel Premium";
            return;
          }
          location.reload();
        });
    }

    document.getElementById("sgCancelPremErr").textContent = "";
    const b = document.getElementById("sgCancelPremConfirm");
    b.disabled = false;
    b.textContent = "Yes, cancel Premium";
    modal.classList.add("open");
  }

  // ---------- Simulated Upgrade to Premium Modal (GCash & Credit / Debit Card) ----------
  function openUpgradeModal() {
    if (SG.session.isPremium()) {
      if (pendingReserve) {
        const { medId, storeId } = pendingReserve;
        pendingReserve = null;
        openReserveModal(medId, storeId);
      } else if (page() !== "reservations") {
        location.href = root() + "pages/free/reservations.html";
      }
      return;
    }

    let modal = document.getElementById("sgUpgradeModal");
    let chosenPlan = "monthly";
    let chosenMethod = "gcash";

    const updatePayButtonLabel = () => {
      const btn = document.getElementById("sgConfirmUpgrade");
      if (!btn || btn.disabled) return;
      const amount = chosenPlan === "yearly" ? "₱1,188" : "₱99";
      btn.textContent = `Pay ${amount} & Activate`;
    };

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sgUpgradeModal";
      modal.className = "modal";
      modal.innerHTML = `
        <div class="card p-6 md:p-7 w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white space-y-5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-block text-[11px] font-bold px-2.5 py-1 rounded-full" style="background:#e6f7f2;color:var(--brand)">
                SpotGamot Premium
              </span>
              <h3 class="text-xl font-extrabold tracking-tight mt-2">Upgrade to Premium</h3>
              <p class="mut text-xs md:text-sm mt-1">
                Lock in available medicine stock for pick-up before heading to the drugstore.
              </p>
            </div>
            <button type="button" data-close-modal="sgUpgradeModal" class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)">✕</button>
          </div>

          <ul class="space-y-1.5 text-xs md:text-sm">
            <li class="flex items-center gap-2"><span class="br font-bold">✓</span> Instant medicine pick-up reservations at partner pharmacies</li>
            <li class="flex items-center gap-2"><span class="br font-bold">✓</span> 60-minute reserved shelf hold so stock won’t sell out while you travel</li>
            <li class="flex items-center gap-2"><span class="br font-bold">✓</span> Full access to the Reservations tracker, price comparison, and map pinning</li>
          </ul>

          <!-- Billing Plan -->
          <div>
            <div class="text-xs font-bold mb-2">1. Choose billing plan</div>
            <div class="grid sm:grid-cols-2 gap-3" id="sgPlanChoices">
              <button type="button" data-plan="monthly" class="card p-3.5 text-left border-2 transition" style="border-color:var(--brand);background:#f3fbf8">
                <div class="text-xs font-bold br">Monthly</div>
                <div class="text-xl font-extrabold mt-0.5">₱99 <span class="text-xs font-normal mut">/ month</span></div>
                <div class="text-[11px] mut mt-0.5">Flexible monthly billing</div>
              </button>

              <button type="button" data-plan="yearly" class="card p-3.5 text-left border-2 transition" style="border-color:var(--line)">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold">Yearly</span>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background:#e6f7f2;color:var(--brand)">Save 17%</span>
                </div>
                <div class="text-xl font-extrabold mt-0.5">₱1,188 <span class="text-xs font-normal mut">/ year</span></div>
                <div class="text-[11px] mut mt-0.5">Billed annually</div>
              </button>
            </div>
          </div>

          <!-- Payment Method -->
          <div class="space-y-3">
            <div class="text-xs font-bold">2. Payment method</div>

            <div class="grid grid-cols-2 gap-2.5" id="sgPayMethods">
              <button type="button" data-method="gcash" class="px-3.5 py-2.5 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-2 transition" style="border-color:var(--brand);background:#f3fbf8;color:var(--brand)">
                <span>📱</span> <span>GCash</span>
              </button>
              <button type="button" data-method="card" class="px-3.5 py-2.5 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-2 transition" style="border-color:var(--line);background:#ffffff">
                <span>💳</span> <span>Credit / Debit Card</span>
              </button>
            </div>

            <!-- GCash Fields -->
            <div id="sgPayGcashPanel" class="p-4 rounded-xl border space-y-3" style="background:var(--bg);border-color:var(--line)">
              <div>
                <label for="sgGcashNumber" class="block text-xs font-bold mb-1">GCash mobile number</label>
                <input id="sgGcashNumber" type="tel" inputmode="numeric" maxlength="13" class="inp bg-white" placeholder="0917 123 4567">
              </div>
              <div>
                <label for="sgGcashName" class="block text-xs font-bold mb-1">GCash account name</label>
                <input id="sgGcashName" type="text" class="inp bg-white" placeholder="Juan Dela Cruz">
              </div>
              <p class="text-[11px] mut">Your mobile number is masked before saving (e.g., GCash •••• 4567).</p>
            </div>

            <!-- Credit / Debit Card Fields -->
            <div id="sgPayCardPanel" class="hidden p-4 rounded-xl border space-y-3" style="background:var(--bg);border-color:var(--line)">
              <div>
                <label for="sgCardName" class="block text-xs font-bold mb-1">Cardholder name</label>
                <input id="sgCardName" type="text" class="inp bg-white" placeholder="Name on card" autocomplete="cc-name">
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="sgCardNumber" class="text-xs font-bold">Card number</label>
                  <span id="sgCardBrand" class="text-[11px] font-bold mut">Visa / Mastercard</span>
                </div>
                <input id="sgCardNumber" type="text" inputmode="numeric" maxlength="19" class="inp bg-white tracking-wider" placeholder="0000 0000 0000 0000" autocomplete="cc-number">
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="sgCardExpiry" class="block text-xs font-bold mb-1">Expiry date</label>
                  <input id="sgCardExpiry" type="text" inputmode="numeric" maxlength="5" class="inp bg-white" placeholder="MM/YY" autocomplete="cc-exp">
                </div>
                <div>
                  <label for="sgCardCvc" class="block text-xs font-bold mb-1">CVV / CVC</label>
                  <input id="sgCardCvc" type="password" inputmode="numeric" maxlength="4" class="inp bg-white" placeholder="123" autocomplete="cc-csc">
                </div>
              </div>
              <p class="text-[11px] mut">Only the last 4 digits are stored for your billing receipt.</p>
            </div>
          </div>

          <p id="sgUpgErr" class="alert-err" role="alert"></p>

          <div class="flex justify-end gap-2 pt-1">
            <button type="button" data-close-modal="sgUpgradeModal" class="btn2 text-sm">Maybe later</button>
            <button id="sgConfirmUpgrade" type="button" class="btn text-sm px-5">Pay ₱99 &amp; Activate</button>
          </div>
        </div>`;
      document.body.appendChild(modal);

      modal.querySelectorAll("[data-plan]").forEach((btn) => {
        btn.addEventListener("click", () => {
          chosenPlan = btn.dataset.plan;
          modal.querySelectorAll("[data-plan]").forEach((b) => {
            const active = b.dataset.plan === chosenPlan;
            b.style.borderColor = active ? "var(--brand)" : "var(--line)";
            b.style.background = active ? "#f3fbf8" : "#ffffff";
          });
          updatePayButtonLabel();
        });
      });

      modal.querySelectorAll("[data-method]").forEach((btn) => {
        btn.addEventListener("click", () => {
          chosenMethod = btn.dataset.method;
          document.getElementById("sgUpgErr").textContent = "";
          modal.querySelectorAll("[data-method]").forEach((b) => {
            const active = b.dataset.method === chosenMethod;
            b.style.borderColor = active ? "var(--brand)" : "var(--line)";
            b.style.background = active ? "#f3fbf8" : "#ffffff";
            b.style.color = active ? "var(--brand)" : "var(--text)";
          });
          document
            .getElementById("sgPayGcashPanel")
            .classList.toggle("hidden", chosenMethod !== "gcash");
          document
            .getElementById("sgPayCardPanel")
            .classList.toggle("hidden", chosenMethod !== "card");
        });
      });

      const gcashNumEl = document.getElementById("sgGcashNumber");
      gcashNumEl.addEventListener("input", () => {
        const digits = gcashNumEl.value.replace(/\D/g, "").slice(0, 11);
        if (digits.length > 7) {
          gcashNumEl.value = `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
        } else if (digits.length > 4) {
          gcashNumEl.value = `${digits.slice(0, 4)} ${digits.slice(4)}`;
        } else {
          gcashNumEl.value = digits;
        }
      });

      const cardNumEl = document.getElementById("sgCardNumber");
      const cardBrandEl = document.getElementById("sgCardBrand");
      cardNumEl.addEventListener("input", () => {
        const digits = cardNumEl.value.replace(/\D/g, "").slice(0, 16);
        cardNumEl.value = digits.replace(/(.{4})/g, "$1 ").trim();
        if (digits.startsWith("4")) cardBrandEl.textContent = "Visa";
        else if (/^(5[1-5]|2[2-7])/.test(digits))
          cardBrandEl.textContent = "Mastercard";
        else if (digits.startsWith("35")) cardBrandEl.textContent = "JCB";
        else cardBrandEl.textContent = "Visa / Mastercard";
      });

      const cardExpEl = document.getElementById("sgCardExpiry");
      cardExpEl.addEventListener("input", () => {
        const digits = cardExpEl.value.replace(/\D/g, "").slice(0, 4);
        cardExpEl.value =
          digits.length > 2
            ? `${digits.slice(0, 2)}/${digits.slice(2)}`
            : digits;
      });

      const cardCvcEl = document.getElementById("sgCardCvc");
      cardCvcEl.addEventListener("input", () => {
        cardCvcEl.value = cardCvcEl.value.replace(/\D/g, "").slice(0, 4);
      });

      modal.addEventListener("click", (e) => {
        if (
          e.target === modal ||
          e.target.closest("[data-close-modal='sgUpgradeModal']")
        ) {
          pendingReserve = null;
          modal.classList.remove("open");
        }
      });

      document
        .getElementById("sgConfirmUpgrade")
        .addEventListener("click", async (e) => {
          const btn = e.target;
          const errEl = document.getElementById("sgUpgErr");
          errEl.textContent = "";

          let providerRef = "";

          if (chosenMethod === "gcash") {
            const digits = document
              .getElementById("sgGcashNumber")
              .value.replace(/\D/g, "");
            const acctName = document
              .getElementById("sgGcashName")
              .value.trim();
            if (!/^09\d{9}$/.test(digits)) {
              errEl.textContent =
                "Please enter a valid 11-digit GCash mobile number starting with 09.";
              return;
            }
            if (!acctName) {
              errEl.textContent = "Please enter your GCash account name.";
              return;
            }
            providerRef = `GCash •••• ${digits.slice(-4)}`;
          } else {
            const holder = document.getElementById("sgCardName").value.trim();
            const digits = document
              .getElementById("sgCardNumber")
              .value.replace(/\D/g, "");
            const exp = document.getElementById("sgCardExpiry").value.trim();
            const cvc = document.getElementById("sgCardCvc").value.trim();

            if (!holder) {
              errEl.textContent = "Please enter the cardholder name.";
              return;
            }
            if (digits.length < 13 || digits.length > 16) {
              errEl.textContent =
                "Please enter a valid 13-to-16 digit card number.";
              return;
            }
            const expMatch = /^(\d{2})\/(\d{2})$/.exec(exp);
            if (!expMatch) {
              errEl.textContent =
                "Please enter a valid expiry date in MM/YY format.";
              return;
            }
            const expMonth = Number(expMatch[1]);
            const expYear = 2000 + Number(expMatch[2]);
            const now = new Date();
            if (
              expMonth < 1 ||
              expMonth > 12 ||
              expYear < now.getFullYear() ||
              (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)
            ) {
              errEl.textContent =
                "Your card expiry date is invalid or expired.";
              return;
            }
            if (cvc.length < 3) {
              errEl.textContent =
                "Please enter your 3- or 4-digit CVV/CVC security code.";
              return;
            }
            const brand = document.getElementById("sgCardBrand").textContent;
            const label = brand === "Visa / Mastercard" ? "Card" : brand;
            providerRef = `${label} •••• ${digits.slice(-4)}`;
          }

          btn.disabled = true;
          btn.textContent = "Activating Premium…";

          const res = await SG.auth.upgradeToPremium(chosenPlan, providerRef);
          btn.disabled = false;
          updatePayButtonLabel();

          if (res.error) {
            errEl.textContent =
              res.error.message || "Upgrade failed. Please try again.";
            return;
          }

          modal.classList.remove("open");
          await paintAccountClean();
          window.dispatchEvent(new Event("sg:geo"));
          window.dispatchEvent(new Event("sg:premium-updated"));

          if (pendingReserve) {
            const { medId, storeId } = pendingReserve;
            pendingReserve = null;
            openReserveModal(medId, storeId);
          } else if (page() !== "reservations") {
            // Immediately open the Reservations module as soon as the user upgrades
            location.href = root() + "pages/free/reservations.html";
          }
        });
    }

    const defaultName =
      (SG.auth && SG.auth.profile && SG.auth.profile.full_name) || "";
    const gcashNameInput = document.getElementById("sgGcashName");
    const cardNameInput = document.getElementById("sgCardName");
    if (gcashNameInput && !gcashNameInput.value)
      gcashNameInput.value = defaultName;
    if (cardNameInput && !cardNameInput.value)
      cardNameInput.value = defaultName;

    document.getElementById("sgUpgErr").textContent = "";
    updatePayButtonLabel();
    modal.classList.add("open");
  }

  // ---------- Premium Medicine Reservation Modal ----------
  function openReserveModal(medId, storeId) {
    const med = (SG.meds || []).find((m) => Number(m.id) === Number(medId));
    const store = (SG.stores || []).find(
      (s) => Number(s.id) === Number(storeId),
    );
    const slot = store && store.stock ? store.stock[Number(medId)] : null;

    if (!med || !store || !slot || Number(slot.q) <= 0) {
      alert(
        "Sorry, this medicine is currently out of stock at the selected drugstore.",
      );
      return;
    }

    let modal = document.getElementById("sgReserveModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sgReserveModal";
      modal.className = "modal";
      document.body.appendChild(modal);

      modal.addEventListener("click", (e) => {
        if (
          e.target === modal ||
          e.target.closest("[data-close-modal='sgReserveModal']")
        ) {
          modal.classList.remove("open");
        }
      });
    }

    const maxQty = Math.min(Number(slot.q), 10);
    const unitPrice = Number(slot.p || 0);

    modal.innerHTML = `
      <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="inline-block text-[11px] font-bold px-2.5 py-1 rounded-full" style="background:#e6f7f2;color:var(--brand)">
              ★ Premium Pick-Up Hold
            </span>
            <h3 class="text-xl font-extrabold tracking-tight mt-2">Reserve Medicine</h3>
            <p class="mut text-xs mt-1">Held at the pharmacy counter for 60 minutes. Automatically cancelled if not picked up within 60 minutes.</p>
          </div>
          <button type="button" data-close-modal="sgReserveModal" class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)">✕</button>
        </div>

        <div class="p-4 rounded-xl border space-y-2 text-xs" style="background:var(--bg);border-color:var(--line)">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="text-sm font-extrabold">${SG.esc(med.name)}</div>
              <div class="mut">${SG.esc(med.generic || "")}</div>
            </div>
            ${
              med.rx
                ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full" style="background:#fef3c7;color:#92400e">Rx required</span>`
                : `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full" style="background:#e6f7f2;color:var(--brand)">OTC</span>`
            }
          </div>
          <div class="border-t pt-2" style="border-color:var(--line)">
            <div class="font-bold">${SG.esc(store.name)}</div>
            <div class="mut">${SG.esc(store.address || store.area || "")}</div>
          </div>
          <div class="flex items-center justify-between pt-1">
            <span class="mut">Available stock: <b>${slot.q}</b></span>
            <span class="font-extrabold br">₱${unitPrice.toFixed(2)} / unit</span>
          </div>
        </div>

        ${
          med.rx
            ? `<div class="p-3 rounded-xl text-[11px] leading-relaxed" style="background:#fffbeb;color:#92400e;border:1px solid #fde68a">
                 <b>Prescription reminder:</b> Please bring your valid doctor’s prescription when claiming this medication at the pharmacy counter.
               </div>`
            : ""
        }

        <form id="sgReserveForm" class="space-y-4">
          <div class="grid grid-cols-2 gap-3 items-end">
            <div>
              <label for="sgResQty" class="block text-xs font-bold mb-1.5">Quantity (max ${maxQty})</label>
              <input id="sgResQty" type="number" min="1" max="${maxQty}" value="1" class="inp" required>
            </div>
            <div class="p-3 rounded-xl border text-right" style="border-color:var(--line);background:var(--bg)">
              <div class="text-[11px] mut">Total payable at store</div>
              <div id="sgResTotal" class="text-lg font-extrabold br">₱${unitPrice.toFixed(2)}</div>
            </div>
          </div>

          <div>
            <label for="sgResNotes" class="block text-xs font-bold mb-1.5">Pick-up note <span class="mut font-normal">(optional)</span></label>
            <input id="sgResNotes" type="text" class="inp" placeholder="e.g., Arriving in 30 mins">
          </div>

          <p id="sgResErr" class="alert-err" role="alert"></p>

          <div class="flex justify-end gap-2 pt-1">
            <button type="button" data-close-modal="sgReserveModal" class="btn2 text-sm">Cancel</button>
            <button id="sgResSubmit" type="submit" class="btn text-sm px-5">Confirm Reservation</button>
          </div>
        </form>
      </div>`;

    const qtyInput = document.getElementById("sgResQty");
    const totalEl = document.getElementById("sgResTotal");
    qtyInput.addEventListener("input", () => {
      const val = Math.min(
        maxQty,
        Math.max(1, Math.floor(Number(qtyInput.value) || 1)),
      );
      totalEl.textContent = `₱${(unitPrice * val).toFixed(2)}`;
    });

    document
      .getElementById("sgReserveForm")
      .addEventListener("submit", async (e) => {
        e.preventDefault();
        const errEl = document.getElementById("sgResErr");
        const btn = document.getElementById("sgResSubmit");
        errEl.textContent = "";

        const qty = Math.floor(Number(qtyInput.value) || 0);
        if (qty < 1 || qty > maxQty) {
          errEl.textContent = `Please enter a quantity between 1 and ${maxQty}.`;
          return;
        }

        btn.disabled = true;
        btn.textContent = "Reserving…";

        const res = await SG.auth.createReservation({
          drugstoreId: store.id,
          medicineId: med.id,
          quantity: qty,
          notes: document.getElementById("sgResNotes").value,
        });

        if (res.error) {
          errEl.textContent =
            res.error.message || "Could not complete reservation.";
          btn.disabled = false;
          btn.textContent = "Confirm Reservation";
          return;
        }

        await paintAccountClean();
        window.dispatchEvent(new Event("sg:geo"));

        const r = res.reservation;
        const expTime = new Date(r.expires_at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });

        modal.innerHTML = `
        <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-5 text-center">
          <div class="w-12 h-12 rounded-2xl mx-auto grid place-items-center text-xl font-black" style="background:#e6f7f2;color:var(--brand)">
            ✓
          </div>
          <div>
            <h3 class="text-xl font-extrabold tracking-tight">Medicine Reserved!</h3>
            <p class="mut text-xs mt-1">Show this code at the pharmacy counter before <b>${SG.esc(expTime)}</b> (60 mins).</p>
          </div>

          <div class="p-4 rounded-2xl border-2 border-dashed" style="border-color:var(--brand);background:#f3fbf8">
            <div class="text-[11px] font-bold mut uppercase tracking-wider">Reservation Code</div>
            <div class="text-2xl font-black tracking-widest br mt-1">${SG.esc(r.code)}</div>
          </div>

          <div class="p-4 rounded-xl border text-left text-xs space-y-1.5" style="background:var(--bg);border-color:var(--line)">
            <div class="flex justify-between"><span class="mut">Medicine:</span> <b>${SG.esc(r.medicine_name)} × ${r.quantity}</b></div>
            <div class="flex justify-between"><span class="mut">Drugstore:</span> <b>${SG.esc(r.store_name)}</b></div>
            <div class="flex justify-between"><span class="mut">Pay at counter:</span> <b class="br">₱${Number(r.total_price).toFixed(2)}</b></div>
          </div>

          <div class="flex gap-2 justify-center pt-1">
            <a href="${root()}pages/free/reservations.html" class="btn2 text-sm">View Reservations</a>
            <button type="button" data-close-modal="sgReserveModal" class="btn text-sm px-5">Done</button>
          </div>
        </div>`;
      });

    modal.classList.add("open");
  }

  async function paintAccountClean() {
    if (!SG.auth) return;
    await SG.auth.ready;

    const user = SG.auth.user;
    const role = SG.auth.role();

    if (isGatedFreePage) {
      if (!user) {
        const next = SG.auth.currentPath ? SG.auth.currentPath() : "";
        location.replace(
          root() +
            "pages/auth/signup.html" +
            (next ? "?next=" + encodeURIComponent(next) : ""),
        );
        return;
      }
      document.documentElement.style.visibility = "";
    }

    // Verify Premium status from Supabase BEFORE rendering the top navigation bar
    const isPrem =
      user && SG.auth.ensurePremium
        ? await SG.auth.ensurePremium()
        : SG.session.isPremium();

    renderHeader(Boolean(user), role, isPrem);

    const el = document.getElementById("acct");
    if (!el) return;
    const r = root();

    if (!user) {
      el.innerHTML = `
        <a href="${r}pages/auth/login.html" class="px-3.5 py-2 text-sm font-semibold rounded-xl hover:bg-slate-100 transition">Log in</a>
        <a href="${r}pages/auth/signup.html" class="btn text-sm py-2 px-4">Create an account</a>`;
      return;
    }

    const name = (SG.auth.profile && SG.auth.profile.full_name) || user.email;
    const initials = String(name).trim().charAt(0).toUpperCase() || "U";
    const sub = SG.auth.subscription;
    const activeResCount = (SG.auth.reservations || []).filter(
      (item) =>
        ["ready", "reserved"].includes(item.status) &&
        (!item.expires_at || new Date(item.expires_at) > new Date()),
    ).length;

    const renewDate =
      isPrem && sub && sub.current_period_end
        ? new Date(sub.current_period_end).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "";
    const payMethodLabel =
      isPrem && sub && sub.provider_ref ? sub.provider_ref : "";

    const dashboardShortcut =
      role === "pharmacy"
        ? `<a href="${r}pages/pharmacy/dashboard.html" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
             <span>🏥 Pharmacy dashboard</span><span></span>
           </a>
           <a href="${r}pages/pharmacy/reservations.html" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
             <span>Reservations</span><span></span>
           </a>`
        : role === "owner"
          ? `<a href="${r}pages/owner/dashboard.html" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
             <span>Admin console</span><span></span>
           </a>`
          : "";

    const planSection =
      role === "customer"
        ? isPrem
          ? `<div class="px-3 py-2.5 rounded-xl text-xs space-y-0.5" style="background:#e6f7f2;color:var(--brand)">
               <div class="font-extrabold flex items-center justify-between">
                 <span>★ Premium member</span>
                 <button id="acctCancelPremiumBtn" type="button" class="text-[10px] font-extrabold px-2.5 py-1 rounded-full border hover:opacity-80 transition" style="color:var(--danger);border-color:var(--danger);background:#fff">Cancel</button>
               </div>
               ${renewDate ? `<div class="text-[11px] opacity-85">Renews ${SG.esc(renewDate)}</div>` : ""}
               ${payMethodLabel ? `<div class="text-[11px] font-semibold opacity-90">Paid via ${SG.esc(payMethodLabel)}</div>` : ""}
             </div>`
          : `<button id="acctUpgradeBtn" type="button" class="w-full text-left px-3 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-between hover:opacity-90" style="background:#e6f7f2;color:var(--brand)">
               <span>Upgrade to Premium</span>
             </button>`
        : "";

    const reservationsMenuBtn =
      role === "customer" && isPrem
        ? `<a href="${r}pages/free/reservations.html" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
             <span>My reservations</span>
             ${
               activeResCount > 0
                 ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full" style="background:#e6f7f2;color:var(--brand)">${activeResCount}</span>`
                 : `<span class="mut"></span>`
             }
           </a>`
        : "";

    const myMedicineMenuBtn =
      role === "customer" && isPrem
        ? `<a href="${r}pages/free/my-medicine.html" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
             <span>My medicine</span>
           </a>`
        : "";

    el.innerHTML = `
      <div class="relative">
        <button id="acctMenuBtn" type="button" aria-expanded="false" class="flex items-center gap-2 text-sm font-semibold px-2.5 py-1.5 rounded-xl hover:opacity-85 transition border" style="background:var(--surface-2);border-color:var(--line)" title="Account & plan">
          <span class="w-6 h-6 rounded-full grid place-items-center text-xs font-extrabold" style="background:var(--brand);color:var(--on-brand)">${SG.esc(initials)}</span>
          <span class="hidden sm:inline max-w-[140px] truncate">${SG.esc(name)}</span>
          ${role === "customer" && isPrem ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full" style="background:#e6f7f2;color:var(--brand)">PRO</span>` : ""}
          <span class="text-xs mut">▾</span>
        </button>

        <div id="acctDropdown" class="hidden absolute right-0 mt-2 w-64 card p-2.5 bg-white shadow-lg z-40 space-y-1.5">
          <div class="px-3 py-2 border-b" style="border-color:var(--line)">
            <div class="text-xs font-extrabold truncate">${SG.esc(name)}</div>
            <div class="text-[11px] mut truncate">${SG.esc(user.email)}</div>
          </div>

          ${planSection}
          ${reservationsMenuBtn}
          ${myMedicineMenuBtn}
          ${dashboardShortcut}

          <button id="acctEditBtn" type="button" class="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-slate-100 flex items-center justify-between">
            <span>Update profile</span>
          </button>
        </div>
      </div>

      <button id="signout" class="btn2 text-sm py-1.5 px-3">Log out</button>`;

    const menuBtn = document.getElementById("acctMenuBtn");
    const dropdown = document.getElementById("acctDropdown");

    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = dropdown.classList.toggle("hidden") === false;
      menuBtn.setAttribute("aria-expanded", String(open));
    });

    document.addEventListener("click", (e) => {
      if (!el.contains(e.target)) {
        dropdown.classList.add("hidden");
        menuBtn.setAttribute("aria-expanded", "false");
      }
    });

    document.getElementById("acctEditBtn").addEventListener("click", () => {
      dropdown.classList.add("hidden");
      openProfileModal();
    });

    const upgBtn = document.getElementById("acctUpgradeBtn");
    if (upgBtn) {
      upgBtn.addEventListener("click", () => {
        dropdown.classList.add("hidden");
        openUpgradeModal();
      });
    }

    const cancelPremBtn = document.getElementById("acctCancelPremiumBtn");
    if (cancelPremBtn) {
      cancelPremBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown.classList.add("hidden");
        menuBtn.setAttribute("aria-expanded", "false");
        openCancelPremiumModal();
      });
    }

    document.getElementById("signout").onclick = () => SG.auth.signOut();
  }

  SG.layout = {
    refreshAccount: paintAccountClean,
    init() {
      if (!document.querySelector("link[rel*='icon']")) {
        const icon = document.createElement("link");
        icon.rel = "icon";
        icon.href =
          "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%230d8a6a'/><text x='16' y='23' font-size='20' font-weight='900' text-anchor='middle' fill='white'>+</text></svg>";
        document.head.appendChild(icon);
      }
      renderHeader(false, null, false);
      renderFooter();
      paintAccountClean();
    },
  };
})();
