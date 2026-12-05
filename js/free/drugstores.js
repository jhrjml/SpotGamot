(function () {
  if (SG.geo) SG.geo.handlesChange = true;

  const $ = (s) => document.querySelector(s);
  const state = { q: "", openNow: false };
  const openIds = new Set();

  function stockList(s) {
    return Object.entries(s.stock)
      .map(([medId, x]) => {
        const m = SG.meds.find((mm) => mm.id === Number(medId));
        if (!m) return "";
        const st = SG.status(x.q);
        return `
        <div class="flex items-center justify-between py-2.5 text-sm border-t" style="border-color:var(--line)">
          <a href="medicine.html?id=${m.id}" class="font-semibold hover:underline">
            ${SG.esc(m.name)} <span class="mut font-normal">· ${SG.peso(x.p)}</span>
          </a>
          <span class="text-xs font-bold" style="color:${st.color}">● ${st.label}</span>
        </div>`;
      })
      .join("");
  }

  function card(s) {
    const open = SG.isOpen(s);
    return `
      <details class="card p-5" data-id="${s.id}" ${openIds.has(s.id) ? "open" : ""}>
        <summary class="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <b class="text-base">${SG.esc(s.name)}</b>
              <span class="pill" style="${open ? "" : "color:var(--danger)"}">${open ? "Open now" : "Closed"}</span>
            </div>
            <div class="text-xs mut mt-1">${s.km} km · ${SG.esc(s.address)}, ${SG.esc(s.area)}</div>
            <div class="text-xs mut mt-0.5">${SG.hoursLabel(s)} · ${SG.updatedLabel(s.updatedMin)}</div>
          </div>
          <span class="text-sm br font-bold">${Object.keys(s.stock).length} products ▾</span>
        </summary>
        <div class="mt-3 pt-1">${stockList(s)}</div>
      </details>`;
  }

  function render() {
    const q = state.q.toLowerCase();
    const list = SG.stores
      .filter((s) => (!q || (s.name + " " + s.area).toLowerCase().includes(q)) && (!state.openNow || SG.isOpen(s)))
      .sort((a, b) => a.km - b.km);
    $("#list").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="card p-10 text-center mut">No drugstores match your filters.</div>`;
  }

  $("#q").addEventListener("input", (e) => {
    state.q = e.target.value.trim();
    render();
  });
  $("#openNow").addEventListener("change", (e) => {
    state.openNow = e.target.checked;
    render();
  });
  $("#list").addEventListener(
    "toggle",
    (e) => {
      const id = Number(e.target.dataset.id);
      e.target.open ? openIds.add(id) : openIds.delete(id);
    },
    true
  );

  window.addEventListener("sg:geo", render);

  render();
  SG.live.start(render);
})();