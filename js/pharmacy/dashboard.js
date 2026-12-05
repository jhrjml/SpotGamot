(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  let store = await SG.pharmacy.get();
  if (!store) {
    location.replace("signup.html");
    return;
  }
  let stock = [],
    resv = [];
  const meds = await SG.pharmacy.medicines();
  const cats = [...new Set([...meds.map((m) => m.category).filter(Boolean), "Other"])];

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
    const notes = {
      pending: [
        "var(--warn)",
        "⏳ Pending approval",
        "Awaiting admin verification.",
        "The SpotGamot team is reviewing your license. You can set up your inventory now; customers will see your listing once approved."
      ],
      rejected: [
        "var(--danger)",
        "Not approved",
        "Your application was not approved.",
        `Reason: ${reason}. <a href="signup.html" class="br font-bold underline">Update your details and reapply</a>.`
      ],
      suspended: [
        "var(--danger)",
        "Suspended",
        "Your listing is currently suspended.",
        `Reason: ${reason}. Customers cannot see your store until reinstated.`
      ]
    };
    const n = notes[store.status] || notes.pending;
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
  }

  function renderStats() {
    const low = stock.filter((r) => Math.max(0, r.q - r.held) <= 5).length;
    const sales = resv.filter((r) => r.status === "picked").reduce((a, r) => a + r.total, 0);
    $("#stats").innerHTML = [
      ["Products listed", stock.length],
      ["Low / out of stock", low],
      ["Awaiting pick-up", resv.filter((r) => r.status === "ready").length],
      ["Picked-up sales", SG.peso(sales)]
    ]
      .map(
        ([t, v]) =>
          `<div class="card p-4"><div class="text-xs mut font-medium">${t}</div><div class="text-2xl font-extrabold mt-1">${v}</div></div>`
      )
      .join("");
  }

  function renderStock() {
    if (!stock.length) {
      $("#stock").innerHTML = `<tr><td colspan="6" class="py-10 text-center mut">No products yet. Add a medication on the right, or <button id="sample" class="br font-bold underline">load sample inventory</button>.</td></tr>`;
      $("#sample").onclick = async () => {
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
          <td><input type="number" min="0" step="0.5" class="inp !w-20 !py-1.5" data-price="${r.medId}" value="${r.p}" aria-label="Price"></td>
          <td><input type="number" min="0" step="1" class="inp !w-20 !py-1.5" data-qty="${r.medId}" value="${r.q}" aria-label="Quantity on shelf"></td>
          <td class="text-center font-semibold">${r.held}</td>
          <td><span class="text-xs font-bold" style="color:${st.color}">● ${st.label}</span></td>
          <td class="text-right whitespace-nowrap space-x-1">
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:-1" aria-label="Decrease">−</button>
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:1" aria-label="Increase">+</button>
            <button class="btn2 !px-2.5 !py-1.5" data-adj="${r.medId}:10">+10</button>
            <button class="btn2 !px-2.5 !py-1.5" data-del="${r.medId}" aria-label="Remove" style="color:var(--danger)">🗑</button>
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
        ${store.plan_until ? "Renews " + new Date(store.plan_until).toLocaleDateString("en-PH", { dateStyle: "medium" }) : ""}</p>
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
      if (!all && close <= open) return flash("Closing time must be later than opening time.", true);
      const r = await SG.pharmacy.updateHours(store.id, open, close);
      r.error ? flash(r.error, true) : (await reload("✓ Hours updated"), renderProfile());
    };
  }

  async function reload(msg) {
    store = await SG.pharmacy.get();
    [stock, resv] = await Promise.all([SG.pharmacy.stock(store.id), SG.pharmacy.reservations(store.id)]);
    renderTop();
    renderStats();
    renderStock();
    flash(msg);
  }
  async function run(fn) {
    const r = await fn();
    r.error ? flash(r.error, true) : reload();
  }

  $("#stock").addEventListener("click", (e) => {
    const adj = e.target.closest("[data-adj]"),
      del = e.target.closest("[data-del]");
    if (adj) {
      const [id, d] = adj.dataset.adj.split(":").map(Number);
      run(() => SG.pharmacy.adjust(id, d));
    }
    if (del) {
      const row = stock.find((r) => r.medId == del.dataset.del);
      if (row.held > 0)
        return alert(`Customers are holding ${row.held} of this item. Hand over or cancel those reservations first.`);
      if (confirm("Remove this product from your stock?")) run(() => SG.pharmacy.remove(store.id, row.medId));
    }
  });

  $("#stock").addEventListener("change", (e) => {
    const q = e.target.dataset.qty,
      pr = e.target.dataset.price;
    const row = stock.find((r) => r.medId == (q || pr));
    if (!row) return;
    run(() => SG.pharmacy.setStock(row.medId, q ? e.target.value : row.q, pr ? e.target.value : row.p));
  });

  $("#medList").innerHTML = meds.map((m) => `<option value="${SG.esc(m.name)}"></option>`).join("");
  $("#aCat").innerHTML = cats.map((c) => `<option>${SG.esc(c)}</option>`).join("");

  $("#addForm").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#aName").value.trim();
    let med = meds.find((m) => m.name.toLowerCase() === name.toLowerCase());
    if (!med) {
      const r = await SG.pharmacy.addMedicine({
        name,
        generic: $("#aGen").value.trim() || name,
        category: $("#aCat").value,
        rx: $("#aRx").checked,
        description: "Added by a partner drugstore."
      });
      if (r.error) return flash(r.error, true);
      med = r.med;
      meds.push(med);
      $("#medList").insertAdjacentHTML("beforeend", `<option value="${SG.esc(name)}"></option>`);
    }
    const r2 = await SG.pharmacy.setStock(med.id, $("#aQty").value, $("#aPrice").value);
    if (r2.error) return flash(r2.error, true);
    e.target.reset();
    reload();
  };

  await reload("");
  renderProfile();
})();