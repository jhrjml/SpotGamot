(function () {
  const $ = (s) => document.querySelector(s);

  if (!SG.session.isPremium()) {
    $("#list").innerHTML = `
      <div class="card p-8 text-center">
        <div class="w-12 h-12 rounded-2xl grid place-items-center text-2xl mx-auto mb-3" style="background:var(--soft)">🔒</div>
        <h2 class="font-extrabold text-lg">Premium required</h2>
        <p class="mut text-sm mt-2">Upgrade to reserve medicines and view your pick-up codes.</p>
        <a href="upgrade.html" class="btn mt-5">See Premium plans</a>
      </div>`;
    return;
  }

  const newRef = SG.qs("new");
  if (newRef) {
    $("#banner").innerHTML = `
      <div class="card p-4 mt-4" style="border:2px solid var(--brand)">
        ✅ <b>Reserved!</b> <span class="mut text-sm">Show pick-up code <b style="color:var(--text)">${SG.esc(newRef)}</b> at the pharmacy counter.</span>
      </div>`;
  }

  const STATUS = {
    ready: { label: "Ready for pick-up", color: "var(--brand)" },
    picked: { label: "Picked up", color: "var(--muted)" },
    cancelled: { label: "Cancelled", color: "var(--danger)" }
  };

  function card(r) {
    const m = SG.meds.find((x) => x.id === r.medId) || { name: "Medicine #" + r.medId };
    const s = SG.stores.find((x) => x.id === r.storeId) || { name: "Drugstore (no longer listed)", address: "—", area: "—" };
    const st = STATUS[r.status] || STATUS.ready;
    return `
      <article class="card p-5">
        <div class="flex flex-wrap justify-between gap-3">
          <div>
            <b class="text-base">${SG.esc(m.name)}</b> <span class="pill ml-1">× ${r.qty}</span>
            <div class="text-xs mut mt-1.5">${SG.esc(s.name)} · ${SG.esc(s.address)}, ${SG.esc(s.area)}</div>
            <div class="text-xs mut mt-0.5">Pick-up: <b>${SG.esc(r.slot)}</b> · Paid via ${SG.esc(r.method)}</div>
            <div class="text-xs mut mt-0.5">Reserved ${new Date(r.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</div>
          </div>
          <div class="text-right">
            <div class="text-lg font-extrabold">${SG.peso(r.total)}</div>
            <div class="text-xs font-bold mt-0.5" style="color:${st.color}">● ${st.label}</div>
            <div class="text-xs mut mt-1">Code: <b style="color:var(--text)">${SG.esc(r.ref)}</b></div>
          </div>
        </div>
        ${
          r.status === "ready"
            ? `<div class="mt-4 pt-3 border-t" style="border-color:var(--line)">
                 <button class="btn2 text-xs py-1.5 px-3" data-cancel="${SG.esc(r.ref)}" style="color:var(--danger)">Cancel reservation</button>
               </div>`
            : ""
        }
      </article>`;
  }

  function render() {
    const list = SG.session.reservations();
    $("#list").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="card p-10 text-center mut">No reservations yet. <a class="br font-bold underline" href="../free/browse.html">Find a medicine</a>.</div>`;
  }

  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cancel]");
    if (!b) return;
    if (confirm("Cancel this reservation?")) {
      SG.session.updateReservation(b.dataset.cancel, { status: "cancelled" });
      render();
    }
  });

  render();
})();