(async function () {
  const $ = (s) => document.querySelector(s);
  let tab = "ready",
    code = "";

  await SG.auth.ready;
  const store = await SG.pharmacy.get();
  if (!store) {
    location.replace("signup.html");
    return;
  }
  let all = await SG.pharmacy.reservations(store.id);

  const STATUS = {
    ready: { label: "Ready for pick-up", color: "var(--brand)" },
    picked: { label: "Picked up", color: "var(--muted)" },
    cancelled: { label: "Cancelled", color: "var(--danger)" }
  };

  function card(r) {
    const st = STATUS[r.status] || STATUS.ready;
    return `
      <article class="card p-5">
        <div class="flex flex-wrap justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <b class="text-base">${SG.esc(r.name)}</b>
              <span class="pill">× ${r.qty}</span>
              ${r.rx ? '<span class="pill" style="color:var(--warn)">Rx — verify prescription</span>' : ""}
            </div>
            <div class="text-xs mut mt-1.5">Pick-up window: <b>${SG.esc(r.slot || "—")}</b> · Payment ref: ${SG.esc(r.payment || "—")}</div>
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
            ? `
          <div class="flex flex-wrap gap-2.5 mt-4 pt-3 border-t" style="border-color:var(--line)">
            <button class="btn text-sm" data-pick="${SG.esc(r.ref)}">Mark picked up</button>
            <button class="btn2 text-sm" data-refuse="${SG.esc(r.ref)}" style="color:var(--danger)">Can’t fulfil</button>
          </div>`
            : ""
        }
      </article>`;
  }

  function render() {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    let list = all.filter((r) => (tab === "ready" ? r.status === "ready" : r.status !== "ready"));
    if (code) list = list.filter((r) => r.ref.toLowerCase().includes(code.toLowerCase()));
    $("#list").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="card p-10 text-center mut">${
          store.status === "active" || all.length
            ? "No reservations in this view."
            : "Reservations appear here once your store is approved and live."
        }</div>`;
  }

  async function act(fn) {
    const r = await fn();
    if (r.error) return alert(r.error);
    all = await SG.pharmacy.reservations(store.id);
    render();
  }

  document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => {
    tab = b.dataset.tab;
    render();
  }));
  $("#code").oninput = (e) => {
    code = e.target.value.trim();
    render();
  };

  $("#list").addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick]"),
      no = e.target.closest("[data-refuse]");
    if (pick && confirm("Customer showed the code and you handed over the medicine?"))
      act(() => SG.pharmacy.markPicked(pick.dataset.pick));
    if (no && confirm("Cancel this reservation? The hold will be released."))
      act(() => SG.pharmacy.refuse(no.dataset.refuse));
  });

  render();
})();