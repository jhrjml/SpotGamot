window.SG = window.SG || {};

(function () {
  const G = SG.geo;
  G.handlesChange = false;

  G.locate = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({ ok: false, reason: "Your browser doesn’t support location." });
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ ok: true, lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) =>
          resolve({
            ok: false,
            reason:
              e.code === 1
                ? "Location permission was denied. Enable it in your browser’s site settings or pick a spot on the map."
                : "Couldn’t get your GPS location. Please try again or pick a spot on the map."
          }),
        { timeout: 10000, maximumAge: 300000 }
      );
    });

  G.request = async () => {
    const r = await G.locate();
    if (r.ok) G.set({ lat: r.lat, lng: r.lng, src: "gps" });
    return r;
  };

  G.tiles = () =>
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });

  G.pinIcon = (color) =>
    L.divIcon({
      className: "",
      html: `<div class="pin" style="background:${color}"></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 31],
      popupAnchor: [0, -28]
    });

  G.userIcon = () =>
    L.divIcon({
      className: "",
      html: `<div class="pin" style="background:#2563eb"></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 31],
      popupAnchor: [0, -28]
    });

  const LABEL = {
    gps: "your current GPS location",
    manual: "your pinned map location",
    default: "central Manila (default)"
  };

  function fmtCoords(p) {
    return `${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}`;
  }

  // ---------- Interactive Map Picker Modal ----------
  let modalMap = null;
  let storeLayer = null;
  let userMarker = null;
  let draftPos = null;

  function ensureModal() {
    if (document.getElementById("geoModal")) return;

    const modal = document.createElement("div");
    modal.id = "geoModal";
    modal.className = "modal";
    modal.innerHTML = `
      <div class="card p-5 md:p-6 w-full max-w-2xl space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="font-extrabold text-lg md:text-xl">Choose your location</h3>
            <p class="mut text-xs md:text-sm mt-0.5">Click anywhere on the map or drag the blue pin to set where you are.</p>
          </div>
          <button id="geoModalClose" type="button" class="btn2 !px-3 !py-1.5 text-sm" aria-label="Close">✕</button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border" style="background:var(--bg);border-color:var(--line)">
          <span id="geoModalCoords" class="text-xs font-semibold"></span>
          <button id="geoModalGps" type="button" class="btn2 !px-3 !py-1.5 text-xs">📡 Use my current GPS</button>
        </div>

        <p id="geoModalErr" class="alert-err" role="alert"></p>

        <div id="geoPickerMap" class="map rounded-xl overflow-hidden border" style="height:330px;border-color:var(--line)"></div>

        <div class="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button id="geoModalCancel" type="button" class="btn2">Cancel</button>
          <button id="geoModalSave" type="button" class="btn">Confirm location</button>
        </div>
      </div>`;

    document.body.appendChild(modal);

    const close = () => modal.classList.remove("open");
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    document.getElementById("geoModalClose").onclick = close;
    document.getElementById("geoModalCancel").onclick = close;

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) close();
    });

    document.getElementById("geoModalGps").onclick = async (e) => {
      const btn = e.target;
      const errEl = document.getElementById("geoModalErr");
      errEl.textContent = "";
      btn.disabled = true;
      btn.textContent = "Locating…";

      const r = await G.locate();
      btn.disabled = false;
      btn.textContent = "📡 Use my current GPS";

      if (!r.ok) {
        errEl.textContent = r.reason;
        return;
      }
      moveDraftPin(r.lat, r.lng, "gps", true);
    };

    document.getElementById("geoModalSave").onclick = () => {
      if (draftPos) {
        G.set({
          lat: Number(draftPos.lat.toFixed(6)),
          lng: Number(draftPos.lng.toFixed(6)),
          src: draftPos.src || "manual"
        });
      }
      close();
    };
  }

  function refreshStoreMarkers() {
    if (!storeLayer) return;
    storeLayer.clearLayers();
    (SG.stores || []).forEach((s) => {
      if (typeof s.lat === "number" && typeof s.lng === "number") {
        L.marker([s.lat, s.lng], { icon: G.pinIcon("var(--brand)"), title: s.name })
          .bindTooltip(`${s.name} (${s.area})`)
          .addTo(storeLayer);
      }
    });
  }

  function moveDraftPin(lat, lng, src = "manual", recenter = false) {
    draftPos = { lat: Number(lat), lng: Number(lng), src };
    const coordEl = document.getElementById("geoModalCoords");
    if (coordEl) {
      coordEl.innerHTML = `📌 Selected pin: <b style="color:var(--brand)">${draftPos.lat.toFixed(5)}, ${draftPos.lng.toFixed(5)}</b>`;
    }
    if (userMarker) {
      userMarker.setLatLng([draftPos.lat, draftPos.lng]);
    }
    if (modalMap && recenter) {
      modalMap.setView([draftPos.lat, draftPos.lng], 15);
    }
  }

  G.openPicker = () => {
    if (!window.L) {
      alert("Map library is still loading. Please try again in a moment.");
      return;
    }
    ensureModal();
    const modal = document.getElementById("geoModal");
    document.getElementById("geoModalErr").textContent = "";
    modal.classList.add("open");

    draftPos = { lat: G.pos.lat, lng: G.pos.lng, src: G.pos.src };

    if (!modalMap) {
      modalMap = L.map("geoPickerMap").setView([draftPos.lat, draftPos.lng], 14);
      G.tiles().addTo(modalMap);
      storeLayer = L.layerGroup().addTo(modalMap);

      userMarker = L.marker([draftPos.lat, draftPos.lng], {
        icon: G.userIcon(),
        draggable: true,
        title: "Your location (drag or click map)"
      })
        .bindTooltip("You are here", { permanent: false })
        .addTo(modalMap);

      userMarker.on("dragend", () => {
        const pos = userMarker.getLatLng();
        moveDraftPin(pos.lat, pos.lng, "manual", false);
      });

      modalMap.on("click", (e) => {
        moveDraftPin(e.latlng.lat, e.latlng.lng, "manual", false);
      });
    }

    refreshStoreMarkers();
    moveDraftPin(draftPos.lat, draftPos.lng, draftPos.src, false);

    setTimeout(() => {
      modalMap.invalidateSize();
      modalMap.setView([draftPos.lat, draftPos.lng], 14);
    }, 60);
  };

  // ---------- "Distances from…" bar ----------
  function paintBar(msg) {
    const el = document.getElementById("geoBar");
    if (!el) return;
    el.innerHTML = `
      <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
        <span aria-hidden="true">📍</span>
        <span>
          Distances from <b>${LABEL[G.pos.src] || LABEL.default}</b>
          <span class="mut text-xs ml-1">(${fmtCoords(G.pos)})</span>
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2 ml-auto">
        <button id="geoPickBtn" type="button" class="btn2 text-xs py-1.5 px-3">🗺️ Choose on map</button>
        <button id="geoBtn" type="button" class="btn2 text-xs py-1.5 px-3">${
          G.pos.src === "gps" ? "📡 Refresh GPS" : "📡 Use my GPS"
        }</button>
      </div>
      ${msg ? `<span class="w-full text-xs" style="color:var(--danger)" role="status">${SG.esc(msg)}</span>` : ""}`;

    document.getElementById("geoPickBtn").onclick = () => G.openPicker();
    document.getElementById("geoBtn").onclick = async (e) => {
      e.target.disabled = true;
      e.target.textContent = "Locating…";
      const r = await G.request();
      if (!r.ok) paintBar(r.reason);
    };
  }

  window.addEventListener("sg:geo", () => {
    if (!G.handlesChange) location.reload();
    else paintBar();
  });

  const main = document.querySelector("main");
  if (main && document.body.dataset.geo !== "off") {
    const bar = document.createElement("div");
    bar.id = "geoBar";
    bar.className = "card px-4 py-3 mb-5 flex flex-wrap items-center gap-2 text-sm";
    main.insertBefore(bar, main.firstChild);
    paintBar();
  }
})();