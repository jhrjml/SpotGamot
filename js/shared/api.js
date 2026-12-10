window.SG = window.SG || {};

(function () {
  const cfg = window.SG_CONFIG || {};
  const configured = Boolean(
    window.supabase && cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-"),
  );
  if (!configured) {
    console.error(
      "SpotGamot: check js/config.js (URL + publishable key) and ensure the Supabase SDK loads first.",
    );
  }

  // No-op lock prevents session checks from deadlocking across multiple open tabs.
  const client = configured
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          lock: async (name, acquireTimeout, fn) => await fn(),
        },
      })
    : null;

  SG.sb = client;

  const getRoot = () => document.body.dataset.root || "./";

  const HOME = {
    customer: "pages/free/browse.html",
    pharmacy: "pages/pharmacy/dashboard.html",
    owner: "pages/owner/dashboard.html",
  };

  function getMetadataRole(user) {
    const raw =
      user &&
      user.user_metadata &&
      (user.user_metadata.role || user.user_metadata.account_type);
    return ["customer", "pharmacy", "owner"].includes(raw) ? raw : "customer";
  }

  function isSubActive(sub) {
    return Boolean(
      sub &&
      sub.status === "active" &&
      sub.current_period_end &&
      new Date(sub.current_period_end) > new Date(),
    );
  }

  SG.auth = {
    client,
    user: null,
    profile: null,
    subscription: null,
    reservations: [],
    initialHash: location.hash,

    async _fetchSubscriptionFromServer() {
      if (!this.user || !client) return null;

      // 1. Check via SECURITY DEFINER RPC (bypasses RLS blockers)
      let rpcRes = { data: null };
      try {
        rpcRes = await client.rpc("get_my_subscription");
      } catch (_) {}
      const rpcSub = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
      if (isSubActive(rpcSub)) return rpcSub;

      // 2. Fallback to direct table query
      let tblRes = { data: null };
      try {
        tblRes = await client
          .from("subscriptions")
          .select("kind, billing, status, current_period_end, provider_ref")
          .eq("user_id", this.user.id)
          .eq("kind", "premium")
          .eq("status", "active")
          .gt("current_period_end", new Date().toISOString())
          .order("current_period_end", { ascending: false })
          .limit(1)
          .maybeSingle();
      } catch (_) {}

      if (isSubActive(tblRes.data)) return tblRes.data;

      // 3. Fallback to Supabase Auth user_metadata
      const meta = this.user.user_metadata || {};
      if (
        meta.is_premium &&
        meta.premium_until &&
        new Date(meta.premium_until) > new Date()
      ) {
        return {
          kind: "premium",
          billing: meta.premium_billing || "monthly",
          status: "active",
          current_period_end: meta.premium_until,
          provider_ref: meta.premium_ref || null,
        };
      }

      return null;
    },

    async load(session) {
      this.user = session ? session.user : null;
      this.profile = null;
      this.subscription = null;
      this.reservations = [];
      if (!this.user || !client) return;

      const fallbackRole = getMetadataRole(this.user);
      const fallbackName =
        (this.user.user_metadata &&
          (this.user.user_metadata.full_name ||
            this.user.user_metadata.name)) ||
        (this.user.email ? this.user.email.split("@")[0] : "User");

      try {
        const [profRes, serverSub] = await Promise.all([
          client
            .from("profiles")
            .select("role, full_name")
            .eq("id", this.user.id)
            .maybeSingle(),
          this._fetchSubscriptionFromServer(),
        ]);

        if (profRes.data) {
          this.profile = {
            role: profRes.data.role || fallbackRole,
            full_name: profRes.data.full_name || fallbackName,
          };
        } else {
          this.profile = { role: fallbackRole, full_name: fallbackName };
          if (!profRes.error) {
            try {
              const { data: created } = await client
                .from("profiles")
                .upsert(
                  {
                    id: this.user.id,
                    full_name: fallbackName,
                    role: fallbackRole,
                  },
                  { onConflict: "id" },
                )
                .select("role, full_name")
                .maybeSingle();
              if (created) this.profile = created;
            } catch (_) {}
          }
        }

        if (isSubActive(serverSub)) {
          this.subscription = serverSub;
          localStorage.setItem(
            "sg_prem_" + this.user.id,
            JSON.stringify(serverSub),
          );
        } else {
          const localSub = localStorage.getItem("sg_prem_" + this.user.id);
          if (localSub) {
            try {
              const parsed = JSON.parse(localSub);
              if (isSubActive(parsed)) {
                this.subscription = parsed;
                try {
                  await client.rpc("activate_premium", {
                    p_billing: parsed.billing || "monthly",
                    p_provider_ref: parsed.provider_ref || null,
                  });
                } catch (_) {}
              }
            } catch (_) {}
          }
        }

        await this.loadReservations();
      } catch (e) {
        console.warn("Profile lookup fallback active:", e);
        this.profile = { role: fallbackRole, full_name: fallbackName };
      }
    },

    async refresh() {
      if (!client) return;
      try {
        const { data } = await client.auth.getSession();
        await this.load(data.session);
      } catch (e) {
        console.error("Session refresh failed:", e);
      }
    },

    role() {
      if (!this.user) return null;
      return (this.profile && this.profile.role) || getMetadataRole(this.user);
    },

    isPremium() {
      if (!this.user) return false;
      if (isSubActive(this.subscription)) return true;

      const meta = this.user.user_metadata || {};
      if (
        meta.is_premium &&
        meta.premium_until &&
        new Date(meta.premium_until) > new Date()
      ) {
        this.subscription = {
          kind: "premium",
          billing: meta.premium_billing || "monthly",
          status: "active",
          current_period_end: meta.premium_until,
          provider_ref: meta.premium_ref || null,
        };
        return true;
      }

      try {
        const raw = localStorage.getItem("sg_prem_" + this.user.id);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (isSubActive(parsed)) {
            this.subscription = parsed;
            return true;
          }
        }
      } catch (_) {}

      return false;
    },

    async ensurePremium() {
      if (!this.user) return false;
      if (this.isPremium()) return true;

      const serverSub = await this._fetchSubscriptionFromServer();
      if (isSubActive(serverSub)) {
        this.subscription = serverSub;
        localStorage.setItem(
          "sg_prem_" + this.user.id,
          JSON.stringify(serverSub),
        );
        return true;
      }
      return false;
    },

    async updateFullName(fullName) {
      if (!this.user || !client)
        return { error: { message: "Not logged in." } };
      const clean = String(fullName || "").trim();
      if (!clean) return { error: { message: "Name cannot be empty." } };

      const { error } = await client
        .from("profiles")
        .update({ full_name: clean })
        .eq("id", this.user.id);
      if (error) return { error };

      if (!this.profile)
        this.profile = { role: this.role() || "customer", full_name: clean };
      else this.profile.full_name = clean;

      try {
        await client.auth.updateUser({ data: { full_name: clean } });
      } catch (_) {}
      return { ok: true };
    },

    async cancelPremium() {
      if (!this.user || !client)
        return { error: { message: "Not logged in." } };
      const uid = this.user.id;
      let dbError = null;

      // 1. Cancel on the server (SQL function, see cancel_premium.sql)
      try {
        const { error } = await client.rpc("cancel_premium");
        if (error) dbError = error;
      } catch (e) {
        dbError = e;
      }

      // 2. Fallback: direct table update (works only if your RLS allows it)
      if (dbError) {
        try {
          const { error } = await client
            .from("subscriptions")
            .update({ status: "cancelled" })
            .eq("user_id", uid)
            .eq("kind", "premium");
          if (!error) dbError = null;
        } catch (_) {}
      }

      // 3. Clear the Auth metadata + local copy so Premium is not re-activated on next login
      try {
        await client.auth.updateUser({
          data: {
            is_premium: false,
            premium_until: null,
            premium_billing: null,
            premium_ref: null,
          },
        });
      } catch (_) {}
      try {
        localStorage.removeItem("sg_prem_" + uid);
      } catch (_) {}
      if (this.user.user_metadata) {
        this.user.user_metadata.is_premium = false;
        this.user.user_metadata.premium_until = null;
      }
      this.subscription = null;

      if (dbError) {
        console.warn(
          "cancel_premium failed on the server:",
          dbError.message || dbError,
        );
        return {
          error: {
            message:
              "Premium was turned off here, but the server could not be updated. Run cancel_premium.sql in Supabase.",
          },
        };
      }
      return { ok: true };
    },

    async upgradeToPremium(billing = "monthly", paymentRef = "") {
      if (!this.user || !client)
        return { error: { message: "Not logged in." } };
      const bill = billing === "yearly" ? "yearly" : "monthly";
      const days = bill === "yearly" ? 365 : 30;
      const periodEnd = new Date(Date.now() + days * 86400000).toISOString();
      const cleanRef = String(paymentRef || "").trim() || null;

      let rpcRes = await client.rpc("activate_premium", {
        p_billing: bill,
        p_provider_ref: cleanRef,
      });

      if (rpcRes.error) {
        rpcRes = await client.rpc("activate_premium", { p_billing: bill });
        if (rpcRes.error) {
          console.warn("activate_premium RPC fallback:", rpcRes.error.message);
        }
      }

      // Persist Premium status in Auth user_metadata so it auto-detects immediately on login
      try {
        await client.auth.updateUser({
          data: {
            is_premium: true,
            premium_billing: bill,
            premium_until: periodEnd,
            premium_ref: cleanRef,
          },
        });
      } catch (_) {}

      const sub = {
        kind: "premium",
        billing: bill,
        status: "active",
        current_period_end: periodEnd,
        provider_ref: cleanRef,
      };
      localStorage.setItem("sg_prem_" + this.user.id, JSON.stringify(sub));
      this.subscription = sub;
      await this.loadReservations();
      return { ok: true, subscription: sub };
    },

    // ----- Premium Medicine Reservations -----
    _localResKey() {
      return this.user ? "sg_res_" + this.user.id : "sg_res_guest";
    },

    _readLocalReservations() {
      try {
        const raw = localStorage.getItem(this._localResKey());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    },

    _writeLocalReservations(list) {
      try {
        localStorage.setItem(this._localResKey(), JSON.stringify(list));
      } catch (_) {}
    },

    async loadReservations() {
      if (!this.user || !client) {
        this.reservations = [];
        return [];
      }

      const localList = this._readLocalReservations();
      let data = null;
      let error = null;
      try {
        const res = await client.rpc("get_my_reservations");
        data = res.data;
        error = res.error;
      } catch (e) {
        error = e;
      }

      if (!error && Array.isArray(data)) {
        const dbItems = data.map((r) => ({
          id: String(r.id),
          code: r.code,
          drugstore_id: Number(r.drugstore_id),
          medicine_id: Number(r.medicine_id),
          medicine_name: r.medicine_name || `Medicine #${r.medicine_id}`,
          medicine_generic: r.medicine_generic || "",
          rx: Boolean(r.rx),
          store_name: r.store_name || `Drugstore #${r.drugstore_id}`,
          store_area: r.store_area || "",
          store_address: r.store_address || "",
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
          total_price: Number(r.total_price),
          notes: r.notes || "",
          status: r.status || "ready",
          expires_at: r.expires_at,
          created_at: r.created_at,
        }));

        const seenCodes = new Set(dbItems.map((i) => i.code));
        const merged = [
          ...dbItems,
          ...localList.filter((i) => !seenCodes.has(i.code)),
        ];
        this.reservations = merged;
        return merged;
      }

      this.reservations = localList;
      return localList;
    },

    async createReservation({ drugstoreId, medicineId, quantity, notes = "" }) {
      if (!this.user || !client)
        return { error: { message: "Please log in first." } };
      const isPrem = await this.ensurePremium();
      if (!isPrem)
        return {
          error: {
            message: "SpotGamot Premium is required to reserve medicine.",
          },
        };

      const sid = Number(drugstoreId);
      const mid = Number(medicineId);
      const qty = Math.max(1, Math.floor(Number(quantity) || 1));
      const cleanNotes = String(notes || "").trim();

      const med = (SG.meds || []).find((m) => Number(m.id) === mid);
      const store = (SG.stores || []).find((s) => Number(s.id) === sid);
      const slot = store && store.stock ? store.stock[mid] : null;

      if (!med || !store || !slot || Number(slot.q) < qty) {
        return {
          error: { message: "Insufficient stock available at this pharmacy." },
        };
      }

      const unitPrice = Number(slot.p || 0);
      const totalPrice = Number((unitPrice * qty).toFixed(2));
      const fallbackCode = "SG-" + Math.floor(100000 + Math.random() * 900000);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      if (this.subscription && this.subscription.status === "active") {
        try {
          await client.rpc("activate_premium", {
            p_billing: this.subscription.billing || "monthly",
            p_provider_ref: this.subscription.provider_ref || null,
          });
        } catch (_) {}
      }

      const { data: rpcData, error: rpcErr } = await client.rpc(
        "create_reservation",
        {
          p_drugstore_id: sid,
          p_medicine_id: mid,
          p_quantity: qty,
          p_notes: cleanNotes || null,
        },
      );

      if (rpcErr && !/function .*create_reservation/i.test(rpcErr.message)) {
        return {
          error: { message: rpcErr.message || "Could not reserve stock." },
        };
      }

      const created = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      const reservation = {
        id: String((created && created.id) || Date.now()),
        code: (created && created.code) || fallbackCode,
        drugstore_id: sid,
        medicine_id: mid,
        medicine_name: med.name,
        medicine_generic: med.generic || "",
        rx: Boolean(med.rx),
        store_name: store.name,
        store_area: store.area || "",
        store_address: store.address || "",
        quantity: qty,
        unit_price: unitPrice,
        total_price: totalPrice,
        notes: cleanNotes,
        status: "ready",
        expires_at: (created && created.expires_at) || expiresAt,
        created_at: new Date().toISOString(),
      };

      slot.q = Math.max(0, Number(slot.q) - qty);

      const localList = this._readLocalReservations();
      localList.unshift(reservation);
      this._writeLocalReservations(localList);
      await this.loadReservations();

      return { ok: true, reservation };
    },

    async cancelReservation(reservationId, code) {
      if (!this.user || !client)
        return { error: { message: "Not logged in." } };

      const target = this.reservations.find(
        (r) =>
          String(r.id) === String(reservationId) || (code && r.code === code),
      );

      if (reservationId) {
        try {
          await client.rpc("cancel_reservation", {
            p_reservation_id: String(reservationId),
          });
        } catch (_) {}
      }

      if (target && ["ready", "reserved"].includes(target.status)) {
        target.status = "cancelled";
        const store = (SG.stores || []).find(
          (s) => Number(s.id) === Number(target.drugstore_id),
        );
        if (store && store.stock && store.stock[target.medicine_id]) {
          store.stock[target.medicine_id].q += Number(target.quantity || 0);
        }
      }

      const localList = this._readLocalReservations().map((r) =>
        String(r.id) === String(reservationId) || (code && r.code === code)
          ? { ...r, status: "cancelled" }
          : r,
      );
      this._writeLocalReservations(localList);
      await this.loadReservations();
      return { ok: true };
    },

    // ----- Account actions -----
    async signUp({
      email,
      password,
      fullName,
      accountType = "customer",
      next,
    }) {
      if (!configured || !client)
        return {
          error: { message: "Authentication service is not configured." },
        };
      const back =
        new URL(getRoot() + "pages/auth/login.html", location.href).href +
        (next ? "?next=" + encodeURIComponent(next) : "");

      const res = await client.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            account_type: accountType,
          },
          emailRedirectTo: back,
        },
      });

      if (res.error) return { error: res.error };
      if (
        res.data.user &&
        res.data.user.identities &&
        res.data.user.identities.length === 0
      ) {
        return { error: { message: "already registered" } };
      }
      if (res.data.session) {
        await this.load(res.data.session);
      }
      return { signedIn: !!res.data.session };
    },

    async signIn(email, password) {
      if (!configured || !client)
        return {
          error: { message: "Authentication service is not configured." },
        };
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) return { error };
      await this.load(data.session);
      return { role: this.role() };
    },

    async signOut() {
      if (client) {
        try {
          // Don't wait forever if the network call hangs
          await Promise.race([
            client.auth.signOut(),
            new Promise((resolve) => setTimeout(resolve, 4000)),
          ]);
        } catch (e) {
          console.error("Sign out error:", e);
        }
        // If the server call failed, Supabase keeps the saved session. Remove it ourselves
        // so the landing page really shows the logged-out view.
        try {
          Object.keys(localStorage)
            .filter((k) => k.startsWith("sb-") && k.includes("-auth-token"))
            .forEach((k) => localStorage.removeItem(k));
        } catch (_) {}
      }
      this.user = null;
      this.profile = null;
      this.subscription = null;
      this.reservations = [];
      location.href = getRoot() + "index.html";
    },

    async sendReset(email) {
      if (!configured || !client)
        return {
          error: { message: "Authentication service is not configured." },
        };
      const to = new URL(getRoot() + "pages/auth/forgot.html", location.href)
        .href;
      return client.auth.resetPasswordForEmail(email, { redirectTo: to });
    },

    async setPassword(password) {
      if (!configured || !client)
        return {
          error: { message: "Authentication service is not configured." },
        };
      return client.auth.updateUser({ password });
    },

    safeNext(n) {
      return typeof n === "string" &&
        /^pages\/[\w\-\/]+\.html(\?[\w=&%.\-]*)?$/.test(n)
        ? n
        : null;
    },

    goHome(next) {
      const r = this.role();
      const safe = this.safeNext(next);
      let target = HOME[r] || "index.html";

      if (safe) {
        if (r === "owner" && safe.startsWith("pages/owner/")) target = safe;
        else if (r === "pharmacy" && safe.startsWith("pages/pharmacy/"))
          target = safe;
        else if (r === "customer" && safe.startsWith("pages/free/"))
          target = safe;
      }

      location.href = getRoot() + target;
    },

    currentPath() {
      const base = new URL(getRoot(), location.href).href;
      return location.href.split("#")[0].slice(base.length);
    },

    guard(roles) {
      document.documentElement.style.visibility = "hidden";
      const toLogin = () =>
        location.replace(
          getRoot() +
            "pages/auth/login.html?next=" +
            encodeURIComponent(this.currentPath()),
        );
      const timer = setTimeout(toLogin, 8000);
      this.ready
        .then(() => {
          clearTimeout(timer);
          if (!this.user) toLogin();
          else if (roles && !roles.includes(this.role()))
            location.replace(getRoot() + HOME[this.role()]);
          else document.documentElement.style.visibility = "";
        })
        .catch(() => {
          clearTimeout(timer);
          toLogin();
        });
    },

    async paintAccount() {
      if (SG.layout && SG.layout.refreshAccount) {
        await SG.layout.refreshAccount();
      }
    },
  };

  if (client) {
    const check = client.auth
      .getSession()
      .then(({ data }) => SG.auth.load(data.session));
    const giveUp = new Promise((resolve) =>
      setTimeout(() => {
        console.warn("Login check timed out");
        resolve();
      }, 15000),
    );
    SG.auth.ready = Promise.race([check, giveUp]).catch((e) =>
      console.error("Login check failed", e),
    );

    client.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_IN" ||
        event === "USER_UPDATED" ||
        event === "TOKEN_REFRESHED"
      ) {
        if (session && session.user) {
          SG.auth.user = session.user;
          SG.auth.paintAccount();
        }
      } else if (event === "SIGNED_OUT") {
        SG.auth.user = null;
        SG.auth.profile = null;
        SG.auth.subscription = null;
        SG.auth.reservations = [];
        SG.auth.paintAccount();
      }
    });
  } else {
    SG.auth.ready = Promise.resolve();
  }
})();

// ============ Live Catalog & Inventory Sync (Customer Pages) ============
(function () {
  const sb = SG.sb;
  const listeners = new Set();
  let channelStarted = false;

  function calcKm(lat1, lng1, lat2, lng2) {
    if (
      [lat1, lng1, lat2, lng2].some(
        (v) => typeof v !== "number" || Number.isNaN(v),
      )
    )
      return 0;
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return Number(
      (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1),
    );
  }

  function refreshDistances() {
    const pos = SG.geo && SG.geo.pos;
    if (!pos || !Array.isArray(SG.stores)) return;
    SG.stores.forEach((s) => {
      if (typeof s.lat === "number" && typeof s.lng === "number") {
        s.km = calcKm(pos.lat, pos.lng, s.lat, s.lng);
      }
    });
  }

  function notifyListeners() {
    refreshDistances();

    const medSelect = document.getElementById("med");
    if (medSelect && Array.isArray(SG.meds)) {
      const qsMed = SG.qs ? SG.qs("med") : "";
      const current = medSelect.value !== "0" ? medSelect.value : qsMed || "0";
      medSelect.innerHTML =
        `<option value="0">Any medicine (show all drugstores)</option>` +
        SG.meds
          .map((m) => `<option value="${m.id}">${SG.esc(m.name)}</option>`)
          .join("");
      if ([...medSelect.options].some((o) => o.value === current)) {
        medSelect.value = current;
      }
    }

    listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error("[SpotGamot] Live render error:", err);
      }
    });
  }

  async function syncFromSupabase() {
    if (!sb) return;

    const [medsRes, storesRes, stockRes] = await Promise.all([
      sb
        .from("medicines")
        .select("id, name, generic, category, rx, description")
        .order("id"),
      sb
        .from("drugstores_v")
        .select(
          "id, name, license_no, area, address, lat, lng, opens, closes, status",
        )
        .eq("status", "active"),
      sb
        .from("stock")
        .select(
          "drugstore_id, medicine_id, quantity, reserved, price, updated_at",
        ),
    ]);

    if (medsRes.error || storesRes.error || stockRes.error) {
      console.error(
        "[SpotGamot] Supabase sync failed:",
        medsRes.error || storesRes.error || stockRes.error,
      );
      return;
    }

    if (Array.isArray(medsRes.data) && medsRes.data.length) {
      const liveMeds = medsRes.data.map((m) => ({
        id: Number(m.id),
        name: m.name,
        generic: m.generic || "",
        category: m.category || "General",
        rx: Boolean(m.rx),
        desc: m.description || "",
      }));
      SG.meds.splice(0, SG.meds.length, ...liveMeds);
    }

    if (Array.isArray(storesRes.data)) {
      const stockByStore = new Map();
      const latestUpdateByStore = new Map();

      (stockRes.data || []).forEach((row) => {
        const sid = Number(row.drugstore_id);
        const mid = Number(row.medicine_id);
        if (!stockByStore.has(sid)) stockByStore.set(sid, {});
        stockByStore.get(sid)[mid] = {
          q: Math.max(0, Number(row.quantity || 0) - Number(row.reserved || 0)),
          p: Number(row.price || 0),
        };

        if (row.updated_at) {
          const ts = new Date(row.updated_at).getTime();
          if (!Number.isNaN(ts) && ts > (latestUpdateByStore.get(sid) || 0)) {
            latestUpdateByStore.set(sid, ts);
          }
        }
      });

      const pos = (SG.geo && SG.geo.pos) || { lat: 14.5995, lng: 120.9842 };
      const liveStores = storesRes.data.map((d) => {
        const sid = Number(d.id);
        const lat = Number(d.lat);
        const lng = Number(d.lng);
        const lastTs = latestUpdateByStore.get(sid);
        const updatedMin = lastTs
          ? Math.max(0, Math.round((Date.now() - lastTs) / 60000))
          : 0;
        const is24 = !d.opens || !d.closes;
        const openStr = is24 ? "00:00" : String(d.opens).slice(0, 5);
        const closeStr = is24 ? "23:59" : String(d.closes).slice(0, 5);

        return {
          id: sid,
          name: d.name,
          license: d.license_no || "",
          area: d.area || "",
          address: d.address || "",
          lat,
          lng,
          open24: is24,
          open: openStr,
          close: closeStr,
          opens: openStr,
          closes: closeStr,
          updatedMin,
          km: calcKm(pos.lat, pos.lng, lat, lng),
          stock: stockByStore.get(sid) || {},
        };
      });

      SG.stores.splice(0, SG.stores.length, ...liveStores);
    }

    notifyListeners();
  }

  function startRealtime() {
    if (!sb || channelStarted) return;
    channelStarted = true;
    sb.channel("sg-public-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock" },
        () => syncFromSupabase(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "drugstores" },
        () => syncFromSupabase(),
      )
      .subscribe();
  }

  window.addEventListener("sg:geo", refreshDistances, true);

  SG.live = SG.live || {};
  SG.live.start = function (renderFn) {
    if (typeof renderFn === "function") listeners.add(renderFn);
    syncFromSupabase();
    startRealtime();
  };

  syncFromSupabase();
})();
