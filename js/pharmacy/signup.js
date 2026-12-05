(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;
  if (!SG.auth.user) return;

  // Check if this user already registered a drugstore
  const existing = await SG.pharmacy.get();
  if (existing && existing.status !== "rejected") {
    $("#wrap").innerHTML = `
      <div class="w-12 h-12 rounded-2xl grid place-items-center text-2xl mb-4" style="background:var(--soft)">🏪</div>
      <h1 class="text-2xl font-extrabold tracking-tight">${SG.esc(existing.name)}</h1>
      <p class="mut text-sm mt-2">
        Your drugstore application is already registered (status: <b style="color:var(--text)">${SG.esc(existing.status)}</b>).
      </p>
      <a href="dashboard.html" class="btn mt-6">Open Stock Dashboard</a>`;
    return;
  }

  let pin = null;
  let marker = null;
  const startLat = existing && existing.lat ? existing.lat : SG.geo.pos.lat;
  const startLng = existing && existing.lng ? existing.lng : SG.geo.pos.lng;

  const map = L.map("pinMap").setView([startLat, startLng], 14);
  SG.geo.tiles().addTo(map);

  function setPin(lat, lng) {
    pin = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    if (marker) {
      marker.setLatLng([pin.lat, pin.lng]);
    } else {
      marker = L.marker([pin.lat, pin.lng], { icon: SG.geo.pinIcon("var(--brand)") }).addTo(map);
    }
    $("#pinStatus").innerHTML = `<span style="color:var(--brand)" class="font-semibold">✓ Pinned at ${pin.lat}, ${pin.lng}</span>`;
  }

  map.on("click", (e) => setPin(e.latlng.lat, e.latlng.lng));

  // Prefill if reapplying after rejection
  if (existing) {
    $("#name").value = existing.name || "";
    $("#license").value = existing.license_no || "";
    $("#area").value = existing.area || "";
    $("#address").value = existing.address || "";
    if (existing.open === "00:00" && existing.close === "24:00") {
      $("#h24").checked = true;
      $("#open").disabled = $("#close").disabled = true;
    } else {
      if (existing.open) $("#open").value = existing.open;
      if (existing.close) $("#close").value = existing.close;
    }
    if (typeof existing.lat === "number" && typeof existing.lng === "number") {
      setPin(existing.lat, existing.lng);
    }
  }

  $("#useMyLoc").onclick = async () => {
    const btn = $("#useMyLoc");
    btn.disabled = true;
    btn.textContent = "Locating…";
    const r = await SG.geo.locate();
    btn.disabled = false;
    btn.textContent = "📍 Use current GPS";
    if (!r.ok) {
      $("#err").textContent = r.reason;
      return;
    }
    $("#err").textContent = "";
    map.setView([r.lat, r.lng], 16);
    setPin(r.lat, r.lng);
  };

  $("#h24").onchange = (e) => {
    $("#open").disabled = $("#close").disabled = e.target.checked;
  };

  function paintBilling() {
    const val = document.querySelector("[name=billing]:checked").value;
    $("#b-monthly").classList.toggle("on", val === "monthly");
    $("#b-yearly").classList.toggle("on", val === "yearly");
  }
  document.querySelectorAll("[name=billing]").forEach((r) => (r.onchange = paintBilling));
  paintBilling();

  $("#f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#err");
    const btn = $("#submit");
    errEl.textContent = "";

    if (!pin) {
      errEl.textContent = "Please click on the map to pin your drugstore’s exact location.";
      return;
    }

    const h24 = $("#h24").checked;
    const open = h24 ? "00:00" : $("#open").value;
    const close = h24 ? "24:00" : $("#close").value;
    if (!h24 && close <= open) {
      errEl.textContent = "Closing time must be later than opening time.";
      return;
    }

    const billing = document.querySelector("[name=billing]:checked").value;
    btn.disabled = true;
    btn.textContent = "Submitting application…";

    const r = await SG.pharmacy.register({
      name: $("#name").value.trim(),
      license: $("#license").value.trim(),
      area: $("#area").value.trim(),
      address: $("#address").value.trim(),
      open,
      close,
      billing,
      lat: pin.lat,
      lng: pin.lng
    });

    if (r.error) {
      errEl.textContent = r.error;
      btn.disabled = false;
      btn.textContent = "Submit drugstore application";
      return;
    }

    location.href = "dashboard.html";
  });
})();