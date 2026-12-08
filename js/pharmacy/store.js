window.SG = window.SG || {};

(function () {
  const db = () => SG.auth.client;
  const hhmm = (t) => (t || "").slice(0, 5);
  const friendly = (e) =>
    (e && e.message) || "Something went wrong. Please try again.";
  const res = (error) => (error ? { error: friendly(error) } : {});

  SG.pharmacy = {
    friendly,
    _store: null,

    async get() {
      await SG.auth.ready;
      if (!SG.auth.user) return null;
      const { data } = await db()
        .from("drugstores_v")
        .select("*")
        .eq("owner_id", SG.auth.user.id)
        .maybeSingle();
      this._store = data
        ? {
            ...data,
            open: hhmm(data.opens),
            close: hhmm(data.closes),
            fee: SG.PRICES.partner[data.billing] || 0,
          }
        : null;
      return this._store;
    },

    async register(d) {
      const { error } = await db().rpc("apply_drugstore", {
        p_name: d.name,
        p_license: d.license,
        p_area: d.area,
        p_address: d.address,
        p_lat: d.lat,
        p_lng: d.lng,
        p_opens: d.open,
        p_closes: d.close,
        p_billing: d.billing,
      });
      if (error) return res(error);
      await SG.auth.refresh();
      return {};
    },

    async updateHours(id, open, close) {
      const { error } = await db()
        .from("drugstores")
        .update({ opens: open, closes: close })
        .eq("id", id);
      return res(error);
    },

    async medicines() {
      const { data } = await db().from("medicines").select("*").order("name");
      return data || [];
    },

    async addMedicine(d) {
      const { data, error } = await db()
        .from("medicines")
        .insert(d)
        .select()
        .single();
      return error ? res(error) : { med: data };
    },

    async stock(storeId) {
      const { data, error } = await db()
        .from("stock")
        .select(
          "medicine_id, quantity, reserved, price, medicines(name, generic, rx)",
        )
        .eq("drugstore_id", storeId);
      if (error) {
        console.error(error);
        return [];
      }
      return data
        .map((r) => ({
          medId: r.medicine_id,
          q: r.quantity,
          held: r.reserved,
          p: Number(r.price),
          name: r.medicines.name,
          generic: r.medicines.generic,
          rx: r.medicines.rx,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async setStock(medId, q, price) {
      const { error } = await db().rpc("set_stock", {
        p_medicine: medId,
        p_qty: Math.max(0, Math.floor(Number(q) || 0)),
        p_price: Math.max(0, Number(price) || 0),
      });
      return res(error);
    },

    async adjust(medId, delta) {
      const { error } = await db().rpc("adjust_stock", {
        p_medicine: medId,
        p_delta: delta,
      });
      return res(error);
    },

    async remove(storeId, medId) {
      const { error } = await db()
        .from("stock")
        .delete()
        .eq("drugstore_id", storeId)
        .eq("medicine_id", medId);
      return res(error);
    },

    async loadSample() {
      const sample = {
        1: [42, 6],
        2: [15, 9],
        3: [0, 14],
        4: [20, 11],
        5: [12, 10],
        6: [8, 8],
        7: [3, 7],
      };
      const out = await Promise.all(
        Object.entries(sample).map(([id, [q, p]]) =>
          this.setStock(Number(id), q, p),
        ),
      );
      return out.find((r) => r.error) || {};
    },

    async pay(method, reference) {
      const { error } = await db().rpc("record_drugstore_payment", {
        p_method: method,
        p_reference: reference,
      });
      return res(error);
    },

    // The active (non-refunded) payment for this store, or null
    async payment(storeId) {
      const { data } = await db()
        .from("drugstore_payments")
        .select("amount, method, reference, paid_at")
        .eq("drugstore_id", storeId)
        .is("refunded_at", null)
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data || null;
    },

    async reservations(storeId) {
      const { data, error } = await db()
        .from("reservations")
        .select(
          "code, qty, total, pickup_slot, payment_ref, status, created_at, medicines(name, rx)",
        )
        .eq("drugstore_id", storeId)
        .order("created_at", { ascending: false });
      if (error) {
        console.error(error);
        return [];
      }
      return data.map((r) => ({
        ref: r.code,
        qty: r.qty,
        total: Number(r.total),
        slot: r.pickup_slot,
        payment: r.payment_ref,
        status: r.status,
        createdAt: new Date(r.created_at).getTime(),
        name: r.medicines ? r.medicines.name : "Unknown medicine",
        rx: r.medicines ? r.medicines.rx : false,
      }));
    },

    async waitingCount() {
      const s = this._store || (await this.get());
      if (!s) return 0;
      const { count } = await db()
        .from("reservations")
        .select("id", { count: "exact", head: true })
        .eq("drugstore_id", s.id)
        .eq("status", "ready");
      return count || 0;
    },

    async markPicked(code) {
      const { error } = await db().rpc("set_reservation_status", {
        p_code: code,
        p_status: "picked",
      });
      return res(error);
    },

    async refuse(code) {
      const { error } = await db().rpc("set_reservation_status", {
        p_code: code,
        p_status: "cancelled",
      });
      return res(error);
    },
  };
})();
