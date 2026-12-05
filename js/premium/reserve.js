(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  const medId = Number(SG.qs("med"));
  const storeId = Number(SG.qs("store"));
  const med = SG.meds.find((m) => m.id === medId);
  const store = SG.stores.find((s) => s.id === storeId);
  const item = store && med ? store.stock[med.id] : null;

  if (SG.auth && !SG.auth.user) {
    const dest = `pages/premium/reserve.html?med=${medId}&store=${storeId}`;
    location.replace(`../auth/login.html?next=${encodeURIComponent(dest)}`);
    return;
  }

  if (!SG.session.isPremium()) {
    $("#content").innerHTML = `
      <div class="card p-8 text-center">
        <div class="w-12 h-12 rounded-2xl grid place-items-center text-2xl mx-auto mb-3" style="background:var(--soft)">🔒</div>
        <h1 class="text-xl font-extrabold">Premium required to reserve</h1>
        <p class="mut text-sm mt-2">Upgrade to SpotGamot Premium to reserve medicines online and skip the queue at pick-up.</p>
        <a href="upgrade.html" class="btn mt-5">See Premium plans</a>
      </div>`;
    return;
  }

  if (!med || !store || !item || item.q <= 0) {
    $("#content").innerHTML = `
      <div class="card p-8 text-center mut">
        This item is currently unavailable for reservation. <a href="../free/browse.html" class="br font-bold underline">Find another branch</a>
      </div>`;
    return;
  }

  const maxQty = Math.min(item.q, 20);

  $("#content").innerHTML = `
    <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight">Reserve for pick-up</h1>
    <p class="mut text-sm mt-1">Pay online to hold your medicine at the pharmacy counter.</p>

    <div class="grid md:grid-cols-[1fr_290px] gap-5 mt-6 items-start">
      <form id="f" class="card p-6 space-y-4">
        <div class="p-4 rounded-xl border" style="background:var(--bg);border-color:var(--line)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <b class="text-base">${SG.esc(med.name)}</b>
              ${med.rx ? '<span class="pill ml-1.5" style="color:var(--warn)">Rx required at pick-up</span>' : ""}
              <div class="text-xs mut mt-0.5">${SG.esc(store.name)} · ${SG.esc(store.address)}, ${SG.esc(store.area)}</div>
            </div>
            <span class="text-sm font-bold br">${SG.peso(item.p)} / unit</span>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="text-sm font-semibold block mb-1.5" for="qty">Quantity <span class="mut font-normal text-xs">(${item.q} in stock)</span></label>
            <input id="qty" type="number" min="1" max="${maxQty}" value="1" class="inp" required>
          </div>
          <div>
            <label class="text-sm font-semibold block mb-1.5" for="slot">Pick-up window</label>
            <select id="slot" class="inp">
              <option>Within 1 hour (Express)</option>
              <option>Today · 2:00 PM – 5:00 PM</option>
              <option>Today · 5:00 PM – 8:00 PM</option>
              <option>Tomorrow · 9:00 AM – 12:00 PM</option>
            </select>
          </div>
        </div>

        <div>
          <label class="text-sm font-semibold block mb-1.5" for="method">Payment method</label>
          <select id="method" class="inp">
            <option>GCash</option>
            <option>Maya</option>
            <option>Credit / debit card</option>
          </select>
        </div>

        ${
          med.rx
            ? `<div class="text-xs p-3 rounded-xl" style="background:rgba(180,83,9,0.08);color:var(--warn)">
                 ⚠️ <b>Prescription required:</b> Bring a valid doctor’s prescription when claiming this medication.
               </div>`
            : ""
        }

        <button id="go" type="submit" class="btn w-full py-3">Confirm &amp; pay ${SG.peso(item.p)}</button>
      </form>

      <aside class="card p-5 space-y-3">
        <h2 class="font-extrabold text-base">Order summary</h2>
        <div class="flex justify-between text-sm mut">
          <span>Unit price</span>
          <span>${SG.peso(item.p)}</span>
        </div>
        <div class="flex justify-between text-sm mut">
          <span>Quantity</span>
          <span id="sumQty">1</span>
        </div>
        <div class="flex justify-between text-sm mut">
          <span>Reservation fee</span>
          <span class="br font-semibold">FREE (Premium)</span>
        </div>
        <div class="border-t pt-3 flex justify-between font-extrabold text-base" style="border-color:var(--line)">
          <span>Total</span>
          <span id="sumTotal">${SG.peso(item.p)}</span>
        </div>
      </aside>
    </div>`;

  function updateTotal() {
    const q = Math.max(1, Math.min(maxQty, Math.floor(Number($("#qty").value) || 1)));
    const total = q * item.p;
    $("#sumQty").textContent = String(q);
    $("#sumTotal").textContent = SG.peso(total);
    $("#go").textContent = `Confirm & pay ${SG.peso(total)}`;
  }

  $("#qty").addEventListener("input", updateTotal);

  $("#f").addEventListener("submit", (e) => {
    e.preventDefault();
    const qty = Math.max(1, Math.min(maxQty, Math.floor(Number($("#qty").value) || 1)));
    const total = qty * item.p;
    const ref = "SG-" + Math.floor(10000 + Math.random() * 90000);

    SG.session.addReservation({
      ref,
      medId: med.id,
      storeId: store.id,
      qty,
      total,
      slot: $("#slot").value,
      method: $("#method").value,
      status: "ready",
      createdAt: Date.now()
    });
    SG.applyReservations();
    location.href = `reservations.html?new=${encodeURIComponent(ref)}`;
  });
})();