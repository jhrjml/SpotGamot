window.SG = window.SG || {};

SG.peso = (n) => "₱" + Number(n).toLocaleString("en-PH");

// Escape text before injecting into HTML
SG.esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Read a query-string value, e.g. ?id=3
SG.qs = (name) => new URLSearchParams(location.search).get(name);

// Stock status → label + color
SG.status = (q) => {
  if (q === 0) return { label: "Out of stock", color: "var(--danger)" };
  if (q <= 5) return { label: `Low · ${q} left`, color: "var(--warn)" };
  return { label: `In stock · ${q}`, color: "var(--brand)" };
};

// Is a drugstore open right now?
SG.isOpen = (store) => {
  const toMin = (t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const now = new Date(),
    cur = now.getHours() * 60 + now.getMinutes();
  return cur >= toMin(store.open) && cur < toMin(store.close);
};

SG.hoursLabel = (s) => (s.open === "00:00" && s.close === "24:00" ? "Open 24 hours" : `${s.open} – ${s.close}`);

// All drugstores that carry a medicine, nearest first
SG.availability = (medId) =>
  SG.stores
    .filter((s) => s.stock[medId])
    .map((s) => ({ store: s, q: s.stock[medId].q, p: s.stock[medId].p }))
    .sort((a, b) => a.store.km - b.store.km);

SG.updatedLabel = (min) => (min <= 0 ? "Updated just now" : `Updated ${min} min ago`);

SG.PRICES = {
  premium: { monthly: 99, yearly: 990 },
  partner: { monthly: 1499, yearly: 14990 }
};

// Simulates live demo stock updates for built-in demo stores
SG.live = {
  start(onChange, everyMs = 12000) {
    setInterval(() => {
      SG.stores.forEach((s) => {
        s.updatedMin += 1;
      });
      const demo = SG.stores.filter((s) => !s.partner && Object.keys(s.stock).length);
      if (!demo.length) return;
      const s = demo[Math.floor(Math.random() * demo.length)];
      const ids = Object.keys(s.stock);
      const id = ids[Math.floor(Math.random() * ids.length)];
      s.stock[id].q = Math.max(0, s.stock[id].q + Math.floor(Math.random() * 7) - 3);
      s.updatedMin = 0;
      onChange();
    }, everyMs);
  }
};

// ---------- Session ----------
SG.session = {
  get(k, d) {
    try {
      const v = localStorage.getItem("sg_" + k);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("sg_" + k, JSON.stringify(v));
    } catch (e) {}
  },
  remove(k) {
    try {
      localStorage.removeItem("sg_" + k);
    } catch (e) {}
  },

  premium() {
    const p = this.get("premium", null);
    return p && p.until > Date.now() ? p : null;
  },
  isPremium() {
    return !!this.premium();
  },
  activate(billing) {
    const days = billing === "yearly" ? 365 : 30;
    this.set("premium", { billing, since: Date.now(), until: Date.now() + days * 864e5 });
  },
  cancelPremium() {
    this.remove("premium");
  },

  reservations() {
    return this.get("reservations", []);
  },
  addReservation(r) {
    const l = this.reservations();
    l.unshift(r);
    this.set("reservations", l);
  },
  updateReservation(ref, patch) {
    this.set(
      "reservations",
      this.reservations().map((r) => (r.ref === ref ? { ...r, ...patch } : r))
    );
  }
};

// Legacy local reader for pharmacy partner metadata
SG.partner = {
  get() {
    return SG.session.get("partner", null);
  },
  save(p) {
    SG.session.set("partner", p);
  },
  clear() {
    SG.session.remove("partner");
  }
};

// Deduct active reservations from visible stock
SG.applyReservations = () => {
  SG.session
    .reservations()
    .filter((r) => r.status === "ready")
    .forEach((r) => {
      const s = SG.stores.find((x) => x.id === r.storeId);
      if (s && s.stock[r.medId]) s.stock[r.medId].q = Math.max(0, s.stock[r.medId].q - r.qty);
    });
};
SG.applyReservations();

// Hide suspended demo stores
(function () {
  const off = SG.session.get("suspended", []);
  if (off.length) SG.stores = SG.stores.filter((s) => !off.includes(s.id));
})();

// ---------- Geolocation core ----------
SG.geo = {
  DEFAULT: { lat: 14.5831, lng: 120.9794, src: "default" },
  pos: SG.session.get("loc", null) || { lat: 14.5831, lng: 120.9794, src: "default" },

  distance(a, b) {
    const r = (x) => (x * Math.PI) / 180,
      dLat = r(b.lat - a.lat),
      dLng = r(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  },
  apply() {
    SG.stores.forEach((s) => {
      if (typeof s.lat === "number") s.km = Math.round(this.distance(this.pos, s) * 10) / 10;
    });
  },
  set(p) {
    this.pos = p;
    SG.session.set("loc", p);
    this.apply();
    window.dispatchEvent(new CustomEvent("sg:geo"));
  }
};
SG.geo.apply();