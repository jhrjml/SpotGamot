window.SG = window.SG || {};

(function () {
  const db = () => SG.auth.client;

  SG.owner = {
    async partners() {
      const { data, error } = await db()
        .from("drugstores_v")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        console.error(error);
        return [];
      }
      const { data: pays } = await db()
        .from("drugstore_payments")
        .select("drugstore_id, amount, method, reference")
        .is("refunded_at", null);
      const paid = new Map(
        (pays || []).map((x) => [Number(x.drugstore_id), x]),
      );
      return data.map((d) => {
        const billing = d.billing || "monthly";
        return {
          id: d.id,
          name: d.name,
          area: d.area,
          address: d.address,
          license: d.license_no,
          billing,
          fee: SG.PRICES.partner[billing],
          status: d.status,
          appliedAt: new Date(d.created_at).getTime(),
          reason: d.review_reason || "",
          payment: paid.get(Number(d.id)) || null,
        };
      });
    },

    async approve(id) {
      const { error } = await db().rpc("approve_drugstore", { p_id: id });
      return { error: error ? error.message : null };
    },

    async setStatus(id, status, reason) {
      const { error } = await db().rpc("review_drugstore", {
        p_id: id,
        p_status: status,
        p_reason: reason || null,
      });
      return { error: error ? error.message : null };
    },

    async pendingCount() {
      const { count } = await db()
        .from("drugstores_v")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      return count || 0;
    },

    async stats() {
      const [list, prem, cust, resv] = await Promise.all([
        this.partners(),
        db()
          .from("subscriptions")
          .select("billing")
          .eq("kind", "premium")
          .eq("status", "active")
          .gt("current_period_end", new Date().toISOString()),
        db()
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "customer"),
        db().from("reservations").select("id", { count: "exact", head: true }),
      ]);

      const active = list.filter((p) => p.status === "active");
      const partnerMrr = active.reduce(
        (a, p) => a + (p.billing === "yearly" ? p.fee / 12 : p.fee),
        0,
      );

      const rows = prem.data || [];
      const pm = rows.filter((r) => r.billing === "monthly").length;
      const py = rows.length - pm;
      const premiumMrr =
        pm * SG.PRICES.premium.monthly + (py * SG.PRICES.premium.yearly) / 12;

      return {
        active: active.length,
        pending: list.filter((p) => p.status === "pending").length,
        total: list.length,
        partnerMrr: Math.round(partnerMrr),
        premiumMrr: Math.round(premiumMrr),
        mrr: Math.round(partnerMrr + premiumMrr),
        premiumUsers: rows.length,
        freeUsers: Math.max(0, (cust.count || 0) - rows.length),
        reservations: resv.count || 0,
      };
    },
  };
})();
