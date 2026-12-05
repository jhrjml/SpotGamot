(function () {
  const $ = (s) => document.querySelector(s);
  SG.geo.handlesChange = true;

  const requestedMed = Number(SG.qs("med")) || 0;
  const state = {
    med: SG.meds.some((m) => m.id === requestedMed) ? requestedMed : 0,
    radius: 0,
    inStock: false,
    pick: false
  };

  $("#med").innerHTML =
    `<option value="0">Any medicine (show all drugstores)</option>` +
    SG.meds.map((m) => `<option value="${m.id}">${SG.esc(m.name)}</option>`).join("");
  $("#med").value = String(state.med);

  const map = L.map("map").setView([SG.geo.pos.lat, SG.geo.pos.lng], 14);
  SG.geo.tiles().addTo(map);
  const layer = L.layerGroup().addTo(map);
  const markers = {};
  let popupOpen = false;
  let initialSynced = false;

  map.on("popupopen", () => (popupOpen = true));
  map.on("popupclose", () => (popupOpen = false));

  function rows() {
    return SG.stores
      .filter((s) => typeof s.lat === "number" && !Number.isNaN(s.lat))
      .map((s) => ({ s, x: state.med ? s.stock[state.med] : null }))
      .filter(
        ({ s, x }) =>
          (!state.med || x) && (!state.inStock || !state.med || x.q > 0) && (!state.radius || s.km <= state.radius)
      )
      .sort((a, b) => a.s.km - b.s.km);
  }

  function popup({ s, x }) {
    const open = s.open24 || !s.opens || !s.closes ? true : SG.isOpen(s);
    const stock = x
      ? (() => {
          const st = SG.status(x.q);
          return `<div style="color:${st.color};font-weight:700;margin-top:6px">● ${st.label}</div><div>${SG.peso(x.p)} each</div>`;
        })()
      : "";
    return `
      <div style="min-width:210px">
        <b style="font-size:.95rem">${SG.esc(s.name)}</b>
        <div style="color:var(--muted);font-size:.8rem;margin-top:2px">${s.km} km away · ${open ? "Open now" : "Closed"}<br>${SG.esc(s.address)}, ${SG.esc(s.area)}</div>
        ${stock}
        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
          <a class="btn2 text-xs py-1.5 px-2.5" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}">Directions</a>
          ${x && x.q ? `<button class="btn text-xs py-1.5 px-3" data-reserve="${state.med}:${s.id}">Reserve</button>` : ""}
        </div>
      </div>`;
  }

  function listItem({ s, x }) {
    const st = x ? SG.status(x.q) : null;
    const open = s.open24 || !s.opens || !s.closes ? true : SG.isOpen(s);
    return `
      <button type="button" class="card card-hover p-3.5 w-full text-left" data-focus="${s.id}">
        <div class="flex justify-between gap-2">
          <b class="text-sm">${SG.esc(s.name)}</b>
          <span class="text-xs br font-bold whitespace-nowrap">${s.km} km</span>
        </div>
        <div class="text-xs mut mt-0.5">${SG.esc(s.area)} · ${open ? "Open now" : "Closed"}</div>
        ${st ? `<div class="text-xs font-bold mt-1.5" style="color:${st.color}">● ${st.label} · ${SG.peso(x.p)}</div>` : ""}
      </button>`;
  }

  function render(fit) {
    if (requestedMed && !state.med && SG.meds.some((m) => m.id === requestedMed)) {
      state.med = requestedMed;
      $("#med").value = String(state.med);
    }

    const rs = rows(),
      me = [SG.geo.pos.lat, SG.geo.pos.lng];
    layer.clearLayers();

    const meMarker = L.marker(me, {
      icon: SG.geo.userIcon(),
      draggable: true,
      title: "You are here (drag to adjust)"
    })
      .bindTooltip("You are here", { permanent: false })
      .addTo(layer);

    meMarker.on("dragend", () => {
      const p = meMarker.getLatLng();
      SG.geo.set({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)), src: "manual" });
    });

    if (state.radius)
      L.circle(me, { radius: state.radius * 1000, color: "#0d9472", weight: 1, fillOpacity: 0.06 }).addTo(layer);

    rs.forEach((r) => {
      const color = r.x ? SG.status(r.x.q).color : "var(--brand)";
      markers[r.s.id] = L.marker([r.s.lat, r.s.lng], { icon: SG.geo.pinIcon(color), title: r.s.name })
        .bindPopup(popup(r))
        .addTo(layer);
    });

    $("#count").textContent = `${rs.length} drugstore${rs.length === 1 ? "" : "s"} · nearest first`;
    $("#list").innerHTML = rs.length
      ? rs.map(listItem).join("")
      : `<div class="card p-6 text-center mut text-sm">No drugstores match. Try a larger distance or another medicine.</div>`;

    if (fit) {
      map.invalidateSize();
      rs.length
        ? map.fitBounds(L.latLngBounds([me, ...rs.map((r) => [r.s.lat, r.s.lng])]).pad(0.2), { maxZoom: 16 })
        : map.setView(me, 14);
    }
  }

  $("#med").onchange = (e) => {
    state.med = Number(e.target.value);
    render(true);
  };
  $("#radius").onchange = (e) => {
    state.radius = Number(e.target.value);
    render(true);
  };
  $("#inStock").onchange = (e) => {
    state.inStock = e.target.checked;
    render(true);
  };

  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-focus]");
    if (!b) return;
    const s = SG.stores.find((x) => x.id === Number(b.dataset.focus));
    if (!s) return;
    map.flyTo([s.lat, s.lng], 16);
    if (markers[s.id]) markers[s.id].openPopup();
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-reserve]");
    if (!b) return;
    const [m, s] = b.dataset.reserve.split(":").map(Number);
    SG.startReserve(m, s);
  });

  function endPick() {
    state.pick = false;
    $("#pick").classList.remove("on");
    map.getContainer().style.cursor = "";
    $("#hint").textContent = "";
  }
  $("#pick").onclick = () => {
    state.pick = !state.pick;
    $("#pick").classList.toggle("on", state.pick);
    map.getContainer().style.cursor = state.pick ? "crosshair" : "";
    $("#hint").textContent = state.pick ? "Click anywhere on the map to move your blue location pin." : "";
  };
  map.on("click", (e) => {
    if (!state.pick) return;
    endPick();
    SG.geo.set({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)), src: "manual" });
  });

  window.addEventListener("sg:geo", () => render(true));

  render(true);
  SG.live.start(() => {
    if (!initialSynced) {
      initialSynced = true;
      render(true);
    } else if (!popupOpen) {
      render(false);
    }
  });
})();