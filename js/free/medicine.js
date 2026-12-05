(function () {
  if (SG.geo) SG.geo.handlesChange = true;

  const id = Number(SG.qs("id"));
  const $ = (s) => document.querySelector(s);
  let sort = "distance";

  function row(med, a) {
    const s = a.store,
      st = SG.status(a.q),
      open = SG.isOpen(s);
    const isPrem = SG.session.isPremium();
    return `
      <div class="py-4 border-t flex flex-wrap items-center justify-between gap-3" style="border-color:var(--line)">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <b class="text-base">${SG.esc(s.name)}</b>
            <span class="pill" style="${open ? "" : "color:var(--danger)"}">${open ? "Open now" : "Closed"}</span>
          </div>
          <div class="text-xs mut mt-1">${s.km} km · ${SG.esc(s.address)}, ${SG.esc(s.area)}</div>
          <div class="text-xs mut mt-0.5">${SG.hoursLabel(s)} · ${SG.updatedLabel(s.updatedMin)}</div>
        </div>
        <div class="text-right">
          <div class="text-base font-extrabold">${SG.peso(a.p)} <span class="mut text-xs font-normal">each</span></div>
          <div class="text-xs font-bold mt-0.5" style="color:${st.color}">● ${st.label}</div>
          <button
            class="${isPrem ? "btn" : "btn2"} text-xs py-1.5 px-3.5 mt-2"
            ${a.q ? "" : "disabled"}
            data-reserve="${med.id}:${s.id}">
            ${isPrem ? "Reserve pick-up" : "🔒 Reserve"}
          </button>
        </div>
      </div>`;
  }

  function render() {
    const med = SG.meds.find((m) => m.id === id);
    if (!med) {
      $("#detail").innerHTML = `<div class="card p-10 text-center mut">Loading medicine details… <a class="br font-bold underline" href="browse.html">Back to search</a></div>`;
      return;
    }

    let av = SG.availability(med.id);
    if (sort === "price") av.sort((x, y) => x.p - y.p);

    $("#detail").innerHTML = `
      <div class="card p-6">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight">${SG.esc(med.name)}</h1>
          ${med.rx ? '<span class="pill" style="color:var(--warn)">Rx required</span>' : ""}
          <span class="pill ml-auto"><span class="live-dot"></span> Live stock</span>
        </div>
        <p class="text-sm mut mt-1">${SG.esc(med.generic)} · ${SG.esc(med.category)}</p>
        <p class="text-sm mt-3 leading-relaxed">${SG.esc(med.desc)}</p>
        <a href="map.html?med=${med.id}" class="btn2 text-sm mt-4">🗺️ View all branches on map</a>
      </div>

      <div class="card p-6 mt-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 class="font-extrabold text-lg">Available at ${av.length} drugstore${av.length === 1 ? "" : "s"}</h2>
          <select id="sort" class="inp !w-auto text-sm py-1.5">
            <option value="distance" ${sort === "distance" ? "selected" : ""}>Nearest first</option>
            <option value="price" ${sort === "price" ? "selected" : ""}>Lowest price</option>
          </select>
        </div>
        ${av.map((a) => row(med, a)).join("")}
        <p class="text-xs mut mt-4 pt-3 border-t" style="border-color:var(--line)">
          Want to lock in stock before heading out? Reservations and online payment are included with SpotGamot Premium.
        </p>
      </div>`;

    $("#sort").onchange = (e) => {
      sort = e.target.value;
      render();
    };
    document.querySelectorAll("[data-reserve]").forEach((b) => {
      b.onclick = () => {
        const [m, s] = b.dataset.reserve.split(":").map(Number);
        SG.startReserve(m, s);
      };
    });
  }

  window.addEventListener("sg:geo", render);

  render();
  SG.live.start(render);
})();