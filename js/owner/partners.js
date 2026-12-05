(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  let tab = SG.qs("tab") || "pending";
  let all = await SG.owner.partners();

  const STATUS = {
    pending: { label: "Pending review", color: "var(--warn)" },
    active: { label: "Active", color: "var(--brand)" },
    rejected: { label: "Rejected", color: "var(--danger)" },
    suspended: { label: "Suspended", color: "var(--danger)" }
  };
  const TABS = [
    ["pending", "Pending", (p) => p.status === "pending"],
    ["active", "Active", (p) => p.status === "active"],
    ["other", "Rejected & suspended", (p) => p.status === "rejected" || p.status === "suspended"]
  ];
  const ago = (t) => {
    const n = Math.floor((Date.now() - t) / 864e5);
    return n <= 0 ? "today" : n === 1 ? "1 day ago" : n + " days ago";
  };

  function actions(p) {
    if (p.status === "pending")
      return `<button class="btn text-sm" data-approve="${p.id}">Approve</button>
              <button class="btn2 text-sm" data-reject="${p.id}" style="color:var(--danger)">Reject</button>`;
    if (p.status === "active")
      return `<button class="btn2 text-sm" data-suspend="${p.id}" style="color:var(--danger)">Suspend</button>`;
    if (p.status === "suspended")
      return `<button class="btn text-sm" data-approve="${p.id}">Reinstate</button>`;
    return `<button class="btn2 text-sm" data-approve="${p.id}">Reconsider &amp; approve</button>`;
  }

  function card(p) {
    const st = STATUS[p.status] || STATUS.pending;
    return `
      <article class="card p-5">
        <div class="flex flex-wrap justify-between gap-3">
          <div>
            <b class="text-base">${SG.esc(p.name)}</b>
            <div class="text-xs mut mt-1">${SG.esc(p.address || "")}, ${SG.esc(p.area || "")}</div>
            <div class="text-xs mut mt-0.5">License: <b style="color:var(--text)">${SG.esc(p.license)}</b></div>
            <div class="text-xs mut mt-0.5">${p.billing === "yearly" ? "Yearly" : "Monthly"} plan · ${SG.peso(p.fee)}/${p.billing === "yearly" ? "yr" : "mo"} · Applied ${ago(p.appliedAt)}</div>
            ${p.reason ? `<div class="text-xs mt-1.5 font-medium" style="color:var(--danger)">Reason: ${SG.esc(p.reason)}</div>` : ""}
          </div>
          <div class="text-right">
            <div class="text-xs font-bold" style="color:${st.color}">● ${st.label}</div>
            <div class="flex flex-wrap justify-end gap-2 mt-3">${actions(p)}</div>
          </div>
        </div>
      </article>`;
  }

  function render() {
    $("#tabs").innerHTML = TABS.map(
      ([key, label, fn]) =>
        `<button class="chip ${tab === key ? "on" : ""}" data-tab="${key}">${label} (${all.filter(fn).length})</button>`
    ).join("");
    const activeTab = TABS.find((t) => t[0] === tab) || TABS[0];
    const list = all.filter(activeTab[2]);
    $("#list").innerHTML = list.length ? list.map(card).join("") : `<div class="card p-10 text-center mut">Nothing in this category.</div>`;
  }

  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) {
      tab = b.dataset.tab;
      render();
    }
  });

  $("#list").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const id = Number(b.dataset.approve || b.dataset.reject || b.dataset.suspend);
    const p = all.find((x) => x.id === id);
    if (!p) return;

    let status = null,
      reason = "";
    if (b.dataset.approve) {
      const msg =
        p.status === "pending"
          ? `Approve ${p.name}?\n\nConfirm you have verified license no. ${p.license}.`
          : `Put ${p.name} back on SpotGamot?`;
      if (confirm(msg)) status = "active";
    } else if (b.dataset.reject) {
      const r = prompt(`Reject ${p.name}. Reason (shown to the drugstore):`);
      if (r !== null) {
        status = "rejected";
        reason = r.trim() || "Does not meet requirements";
      }
    } else if (b.dataset.suspend) {
      const r = prompt(`Suspend ${p.name}. Reason (shown to the drugstore):`);
      if (r !== null) {
        status = "suspended";
        reason = r.trim() || "Policy violation";
      }
    }
    if (!status) return;

    b.disabled = true;
    const res = await SG.owner.setStatus(id, status, reason);
    if (res.error) {
      alert(res.error);
      b.disabled = false;
      return;
    }
    location.href = "partners.html?tab=" + tab;
  });

  render();
})();