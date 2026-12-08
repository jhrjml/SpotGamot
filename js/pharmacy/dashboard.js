(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  let store = await SG.pharmacy.get();
  if (!store) {
    location.replace("signup.html");
    return;
  }
  let stock = [],
    resv = [],
    payment = null;
  const meds = await SG.pharmacy.medicines();
  const cats = [
    ...new Set([...meds.map((m) => m.category).filter(Boolean), "Other"]),
  ];

  function flash(msg, isError) {
    const el = $("#saved");
    el.style.color = isError ? "var(--danger)" : "";
    el.textContent =
      msg ||
      (store.status === "active"
        ? "✓ Saved — visible to patients now"
        : "✓ Saved — goes live once your store is approved");
  }

  function renderTop() {
    const live = store.status === "active",
      reason = SG.esc(store.review_reason || "Not specified");
    const per = store.billing === "yearly" ? "yr" : "mo";
    const notes = {
      pending: [
        "var(--warn)",
        "⏳ Pending approval",
        "Awaiting admin approval.",
        "Your payment was received. The SpotGamot team is reviewing your application and license. You can't add medicines until it is approved.",
      ],
      unpaid: [
        "var(--warn)",
        "💳 Payment required",
        "Payment not received.",
        `Your application can't be reviewed until the ${SG.peso(store.fee)}/${per} plan fee is paid. <button id="payBtn" type="button" class="btn text-sm py-1.5 px-4 ml-2">Pay now</button>`,
      ],
      rejected: [
        "var(--danger)",
        "Not approved",
        "Your application was not approved.",
        `Reason: ${reason}. Your payment is refunded. You need to <a href="signup.html" class="br font-bold underline">submit a new application</a> and be approved by the admin before you can add medicines.`,
      ],
      suspended: [
        "var(--danger)",
        "Suspended",
        "Your listing is currently suspended.",
        `Reason: ${reason}. Customers cannot see your store until reinstated, and you can't add medicines.`,
      ],
    };
    const n =
      notes[store.status === "pending" && !payment ? "unpaid" : store.status] ||
      notes.pending;
    $("#top").innerHTML = `
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight">${SG.esc(store.name)}</h1>
          <p class="mut text-sm mt-1">${SG.esc(store.address)}, ${SG.esc(store.area)} · ${SG.hoursLabel(store)}</p>
        </div>
        <div class="flex gap-2">
          <span class="pill" style="${live ? "" : "color:" + n[0]}">${live ? "● Live on SpotGamot" : n[1]}</span>
          <span class="pill">${store.billing === "yearly" ? "Yearly" : "Monthly"} plan</span>
        </div>
      </div>
      ${live ? "" : `<div class="card p-4 mt-4" style="border-color:${n[0]}"><b>${n[2]}</b> <span class="mut text-sm">${n[3]}</span></div>`}`;
    const payBtn = $("#payBtn");
    if (payBtn) payBtn.onclick = openPayModal;
  }

  function renderStats() {
    const low = stock.filter((r) => Math.max(0, r.q - r.held) <= 5).length;
    const sales = resv
      .filter((r) => r.status === "picked")
      .reduce((a, r) => a + r.total, 0);
    $("#stats").innerHTML = [
      ["Products listed", stock.length],
      ["Low / out of stock", low],
      ["Awaiting pick-up", resv.filter((r) => r.status === "ready").length],
      ["Picked-up sales", SG.peso(sales)],
    ]
      .map(
        ([t, v]) =>
          `<div class="card p-4"><div class="text-xs mut font-medium">${t}</div><div class="text-2xl font-extrabold mt-1">${v}</div></div>`,
      )
      .join("");
  }

  function renderStock() {
    const lock = !canEdit();
    const dis = lock ? "disabled" : "";
    if (!stock.length) {
      $("#stock").innerHTML = lock
        ? `<tr><td colspan="6" class="py-10 text-center mut">🔒 Inventory is locked. Submit your drugstore application and wait for the admin to approve it before adding medicines.</td></tr>`
        : `<tr><td colspan="6" class="py-10 text-center mut">No products yet. Add a medication on the right, or <button id="sample" class="br font-bold underline">load sample inventory</button>.</td></tr>`;
      const sb = $("#sample");
      if (sb)
        sb.onclick = async () => {
          const r = await SG.pharmacy.loadSample();
          r.error ? flash(r.error, true) : reload();
        };
      return;
    }
    $("#stock").innerHTML = stock
      .map((r) => {
        const avail = Math.max(0, r.q - r.held),
          st = SG.status(avail);
        return `
        <tr class="border-t" style="border-color:var(--line)">
          <td class="py-3"><b>${SG.esc(r.name)}</b><div class="text-xs mut">${SG.esc(r.generic || "")}</div></td>
          <td><input type="number" min="0" step="0.5" class="inp !w-20 !py-1.5" data-price="${r.medId}" value="${r.p}" aria-label="Price" ${dis}></td>
          <td><input type="number" min="0" step="1" class="inp !w-20 !py-1.5" data-qty="${r.medId}" value="${r.q}" aria-label="Quantity on shelf" ${dis}></td>
          <td class="text-center font-semibold">${r.held}</td>
          <td><span class="text-xs font-bold" style="color:${st.color}">● ${st.label}</span></td>
          <td class="text-right whitespace-nowrap space-x-1">
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:-1" aria-label="Decrease" ${dis}>−</button>
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:1" aria-label="Increase" ${dis}>+</button>
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:10" ${dis}>+10</button>
            <button class="btn2 !px-2.5 !py-1.5" data-del="${r.medId}" aria-label="Remove" style="color:var(--danger)" ${dis}>🗑</button>
          </td>
        </tr>`;
      })
      .join("");
  }

  function renderProfile() {
    const h24 = store.open === "00:00" && store.close === "24:00";
    $("#profile").innerHTML = `
      <h2 class="font-extrabold text-base">Store hours &amp; plan</h2>
      <p class="text-xs mut mt-1.5">${store.billing === "yearly" ? "Yearly" : "Monthly"} plan · ${SG.peso(store.fee)}/${store.billing === "yearly" ? "yr" : "mo"}<br>
        ${store.status === "active" && store.plan_until ? "Renews " + new Date(store.plan_until).toLocaleDateString("en-PH", { dateStyle: "medium" }) : payment ? "Paid — the plan starts once your application is approved" : "Payment not received yet"}</p>
      <form id="hoursForm" class="mt-4 space-y-2.5">
        <label class="text-sm flex items-center gap-2 cursor-pointer"><input type="checkbox" id="h24" ${h24 ? "checked" : ""}> Open 24 hours</label>
        <div class="grid grid-cols-2 gap-2">
          <input type="time" id="hOpen" class="inp" value="${h24 ? "08:00" : store.open}" ${h24 ? "disabled" : ""} aria-label="Opens at">
          <input type="time" id="hClose" class="inp" value="${h24 ? "21:00" : store.close}" ${h24 ? "disabled" : ""} aria-label="Closes at">
        </div>
        <button type="submit" class="btn2 w-full text-sm">Save hours</button>
      </form>`;

    $("#h24").onchange = (e) => {
      $("#hOpen").disabled = $("#hClose").disabled = e.target.checked;
    };
    $("#hoursForm").onsubmit = async (e) => {
      e.preventDefault();
      const all = $("#h24").checked,
        open = all ? "00:00" : $("#hOpen").value,
        close = all ? "24:00" : $("#hClose").value;
      if (!all && close <= open)
        return flash("Closing time must be later than opening time.", true);
      const r = await SG.pharmacy.updateHours(store.id, open, close);
      r.error
        ? flash(r.error, true)
        : (await reload("✓ Hours updated"), renderProfile());
    };
  }

  const canEdit = () => store.status === "active";

  const LOCK_TEXT = {
    pending:
      "Your application is pending admin approval. You can add medicines once it is approved.",
    rejected:
      "Your application was not approved. Submit a new application and get approved by the admin before adding medicines.",
    suspended: "Your store is suspended, so you can't add medicines.",
  };

  function renderAddLock() {
    const form = $("#addForm");
    const lock = !canEdit();
    form
      .querySelectorAll("input, select, button")
      .forEach((el) => (el.disabled = lock));
    form.style.opacity = lock ? "0.55" : "";
    let note = $("#addLockNote");
    if (lock) {
      if (!note) {
        form.insertAdjacentHTML(
          "beforebegin",
          `<p id="addLockNote" class="text-xs font-medium p-3 rounded-xl mb-3" style="background:rgba(180,83,9,0.08);color:var(--warn)" role="status"></p>`,
        );
        note = $("#addLockNote");
      }
      note.textContent = "🔒 " + (LOCK_TEXT[store.status] || LOCK_TEXT.pending);
    } else if (note) {
      note.remove();
    }
  }

  // ---------- Pay-to-go-live modal (simulated GCash / card checkout) ----------
  function openPayModal() {
    const fee = store.fee || SG.PRICES.partner[store.billing] || 0;
    const per = store.billing === "yearly" ? "yr" : "mo";
    const old = document.getElementById("sgPayModal");
    if (old) old.remove();

    const modal = document.createElement("div");
    modal.id = "sgPayModal";
    modal.className = "modal";
    modal.innerHTML = `
      <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <span class="pill">🏪 Partner plan</span>
            <h3 class="text-lg font-extrabold tracking-tight mt-2">Complete your payment</h3>
            <p class="mut text-xs mt-0.5">Pay your plan fee so the SpotGamot team can review ${SG.esc(store.name)}. It is refunded if your application is rejected.</p>
          </div>
          <button type="button" data-close class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)" aria-label="Close">✕</button>
        </div>

        <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background:var(--bg);border-color:var(--line)">
          <span class="text-sm font-semibold">${store.billing === "yearly" ? "Yearly" : "Monthly"} plan</span>
          <span class="font-extrabold">${SG.peso(fee)}<span class="text-xs mut font-normal">/${per}</span></span>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" class="chip on justify-center" data-method="GCash">GCash</button>
          <button type="button" class="chip justify-center" data-method="Card">Credit / debit card</button>
        </div>

        <form id="payForm" class="space-y-3" novalidate>
          <div id="payGcash">
            <label class="text-xs font-bold block mb-1.5" for="payGcashNo">GCash mobile number</label>
            <input id="payGcashNo" class="inp" inputmode="numeric" maxlength="11" placeholder="09XXXXXXXXX" autocomplete="off">
          </div>
          <div id="payCard" class="hidden space-y-3">
            <div>
              <label class="text-xs font-bold block mb-1.5" for="payCardNo">Card number</label>
              <input id="payCardNo" class="inp" inputmode="numeric" maxlength="19" placeholder="1234 5678 9012 3456" autocomplete="off">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-xs font-bold block mb-1.5" for="payExp">Expiry (MM/YY)</label>
                <input id="payExp" class="inp" inputmode="numeric" maxlength="5" placeholder="MM/YY" autocomplete="off">
              </div>
              <div>
                <label class="text-xs font-bold block mb-1.5" for="payCvc">CVC</label>
                <input id="payCvc" class="inp" inputmode="numeric" maxlength="4" placeholder="123" autocomplete="off">
              </div>
            </div>
          </div>
          <p id="payErr" class="alert-err" role="alert"></p>
          <p class="text-[11px] mut">Simulated checkout for demo purposes—no real charge is processed. Full wallet or card numbers are never saved.</p>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" data-close class="btn2 text-sm">Cancel</button>
            <button id="payGo" type="submit" class="btn text-sm">Pay ${SG.peso(fee)} &amp; submit</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(modal);

    let method = "GCash";
    const q = (s) => modal.querySelector(s);
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    const close = () => {
      document.removeEventListener("keydown", onKey);
      modal.remove();
    };
    document.addEventListener("keydown", onKey);

    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.closest("[data-close]")) close();
    });

    modal.querySelectorAll("[data-method]").forEach((b) => {
      b.onclick = () => {
        method = b.dataset.method;
        modal
          .querySelectorAll("[data-method]")
          .forEach((x) => x.classList.toggle("on", x === b));
        q("#payGcash").classList.toggle("hidden", method !== "GCash");
        q("#payCard").classList.toggle("hidden", method !== "Card");
        q("#payErr").textContent = "";
      };
    });

    const digits = (v) => String(v).replace(/\D/g, "");
    q("#payCardNo").oninput = (e) => {
      e.target.value = digits(e.target.value)
        .slice(0, 16)
        .replace(/(.{4})/g, "$1 ")
        .trim();
    };
    q("#payExp").oninput = (e) => {
      const d = digits(e.target.value).slice(0, 4);
      e.target.value = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
    };
    q("#payGcashNo").oninput = (e) => {
      e.target.value = digits(e.target.value).slice(0, 11);
    };
    q("#payCvc").oninput = (e) => {
      e.target.value = digits(e.target.value).slice(0, 4);
    };

    function validate() {
      if (method === "GCash") {
        const n = digits(q("#payGcashNo").value);
        if (!/^09\d{9}$/.test(n))
          return {
            error: "Enter a valid 11-digit GCash number starting with 09.",
          };
        return { ref: "GCash ••••" + n.slice(-4) };
      }
      const n = digits(q("#payCardNo").value);
      if (n.length !== 16)
        return { error: "Enter a valid 16-digit card number." };
      const m = q("#payExp").value.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
      if (!m) return { error: "Enter the expiry date as MM/YY." };
      const exp = new Date(2000 + Number(m[2]), Number(m[1]), 1);
      if (exp <= new Date()) return { error: "This card has expired." };
      if (!/^\d{3,4}$/.test(q("#payCvc").value))
        return { error: "Enter the 3 or 4-digit CVC." };
      return { ref: "Card ••••" + n.slice(-4) };
    }

    q("#payForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = q("#payErr");
      err.textContent = "";
      const v = validate();
      if (v.error) {
        err.textContent = v.error;
        return;
      }
      const btn = q("#payGo");
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Processing payment…";
      const r = await SG.pharmacy.pay(method, v.ref);
      if (r.error) {
        err.textContent = r.error;
        btn.disabled = false;
        btn.innerHTML = label;
        return;
      }
      close();
      await reload("✓ Payment received — your application is now under review");
      renderProfile();
    });

    modal.classList.add("open");
  }

  async function reload(msg) {
    store = await SG.pharmacy.get();
    [stock, resv, payment] = await Promise.all([
      SG.pharmacy.stock(store.id),
      SG.pharmacy.reservations(store.id),
      SG.pharmacy.payment(store.id),
    ]);
    renderTop();
    renderStats();
    renderStock();
    renderAddLock();
    flash(msg);
  }
  async function run(fn) {
    const r = await fn();
    r.error ? flash(r.error, true) : reload();
  }

  $("#stock").addEventListener("click", (e) => {
    if (!canEdit()) return;
    const adj = e.target.closest("[data-adj]"),
      del = e.target.closest("[data-del]");
    if (adj) {
      const [id, d] = adj.dataset.adj.split(":").map(Number);
      run(() => SG.pharmacy.adjust(id, d));
    }
    if (del) {
      const row = stock.find((r) => r.medId == del.dataset.del);
      if (row.held > 0)
        return alert(
          `Customers are holding ${row.held} of this item. Hand over or cancel those reservations first.`,
        );
      if (confirm("Remove this product from your stock?"))
        run(() => SG.pharmacy.remove(store.id, row.medId));
    }
  });

  $("#stock").addEventListener("change", (e) => {
    if (!canEdit()) return;
    const q = e.target.dataset.qty,
      pr = e.target.dataset.price;
    const row = stock.find((r) => r.medId == (q || pr));
    if (!row) return;
    run(() =>
      SG.pharmacy.setStock(
        row.medId,
        q ? e.target.value : row.q,
        pr ? e.target.value : row.p,
      ),
    );
  });

  $("#medList").innerHTML = meds
    .map((m) => `<option value="${SG.esc(m.name)}"></option>`)
    .join("");
  $("#aCat").innerHTML = cats
    .map((c) => `<option>${SG.esc(c)}</option>`)
    .join("");

  $("#addForm").onsubmit = async (e) => {
    e.preventDefault();
    if (!canEdit())
      return flash(
        "You can't add medicines until the admin approves your application.",
        true,
      );
    const name = $("#aName").value.trim();
    let med = meds.find((m) => m.name.toLowerCase() === name.toLowerCase());
    if (!med) {
      const r = await SG.pharmacy.addMedicine({
        name,
        generic: $("#aGen").value.trim() || name,
        category: $("#aCat").value,
        rx: $("#aRx").checked,
        description: "Added by a partner drugstore.",
      });
      if (r.error) return flash(r.error, true);
      med = r.med;
      meds.push(med);
      $("#medList").insertAdjacentHTML(
        "beforeend",
        `<option value="${SG.esc(name)}"></option>`,
      );
    }
    const r2 = await SG.pharmacy.setStock(
      med.id,
      $("#aQty").value,
      $("#aPrice").value,
    );
    if (r2.error) return flash(r2.error, true);
    e.target.reset();
    reload();
  };

  await reload("");
  renderProfile();
})();
