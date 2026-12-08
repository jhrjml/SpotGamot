(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  let tab = SG.qs("tab") || "pending";
  let all = await SG.owner.partners();

  const STATUS = {
    pending: { label: "Pending review", color: "var(--warn)" },
    active: { label: "Active", color: "var(--brand)" },
    rejected: { label: "Rejected", color: "var(--danger)" },
    suspended: { label: "Suspended", color: "var(--danger)" },
  };
  const TABS = [
    ["pending", "Pending", (p) => p.status === "pending"],
    ["active", "Active", (p) => p.status === "active"],
    [
      "other",
      "Rejected & suspended",
      (p) => p.status === "rejected" || p.status === "suspended",
    ],
  ];
  const ago = (t) => {
    const n = Math.floor((Date.now() - t) / 864e5);
    return n <= 0 ? "today" : n === 1 ? "1 day ago" : n + " days ago";
  };

  // ---------- Confirmation / reason modal (replaces confirm() and prompt()) ----------
  function askModal({
    title,
    message,
    confirmText = "Confirm",
    danger = false,
    reason = null,
  }) {
    return new Promise((resolve) => {
      const old = document.getElementById("sgAskModal");
      if (old) old.remove();

      const modal = document.createElement("div");
      modal.id = "sgAskModal";
      modal.className = "modal";
      modal.innerHTML = `
        <div class="card p-6 md:p-7 w-full max-w-md bg-white space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl grid place-items-center text-xl shrink-0" style="background:${danger ? "#fee2e2" : "var(--soft)"}">${danger ? "⚠️" : "🛡️"}</div>
              <h3 class="text-lg font-extrabold tracking-tight">${SG.esc(title)}</h3>
            </div>
            <button type="button" data-cancel class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)" aria-label="Close">✕</button>
          </div>
          <p class="text-sm mut leading-relaxed">${SG.esc(message).replace(/\n/g, "<br>")}</p>
          ${
            reason
              ? `<div>
                   <label class="text-xs font-bold block mb-1.5" for="sgAskReason">${SG.esc(reason.label)}</label>
                   <textarea id="sgAskReason" rows="3" class="inp" placeholder="${SG.esc(reason.placeholder || "")}"></textarea>
                 </div>`
              : ""
          }
          <p id="sgAskErr" class="alert-err" role="alert"></p>
          <div class="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" data-cancel class="btn2 text-sm">Cancel</button>
            <button id="sgAskOk" type="button" class="btn text-sm" ${danger ? 'style="background:var(--danger);border-color:var(--danger);color:#fff"' : ""}>${SG.esc(confirmText)}</button>
          </div>
        </div>`;
      document.body.appendChild(modal);

      const onKey = (e) => {
        if (e.key === "Escape") done(null);
      };
      function done(result) {
        document.removeEventListener("keydown", onKey);
        modal.remove();
        resolve(result);
      }
      document.addEventListener("keydown", onKey);

      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("[data-cancel]")) done(null);
      });
      document.getElementById("sgAskOk").onclick = () => {
        const val = reason
          ? document.getElementById("sgAskReason").value.trim()
          : "";
        if (reason && reason.required && !val) {
          document.getElementById("sgAskErr").textContent =
            "Please enter a reason.";
          return;
        }
        done({ reason: val });
      };

      modal.classList.add("open");
      const ta = document.getElementById("sgAskReason");
      if (ta) ta.focus();
    });
  }

  function actions(p) {
    if (p.status === "pending")
      return `<button class="btn text-sm" data-approve="${p.id}" ${p.payment ? "" : 'disabled title="Payment not received"'}>Approve</button>
              <button class="btn2 text-sm" data-reject="${p.id}" style="color:var(--danger)">Reject</button>`;
    if (p.status === "active")
      return `<button class="btn2 text-sm" data-suspend="${p.id}" style="color:var(--danger)">Suspend</button>`;
    if (p.status === "suspended")
      return `<button class="btn text-sm" data-approve="${p.id}">Reinstate</button>`;
    return "";
  }

  function paymentLine(p) {
    if (p.status === "rejected")
      return `<div class="text-xs mt-0.5 mut">Payment refunded. The owner must submit a new application.</div>`;
    return p.payment
      ? `<div class="text-xs mt-0.5" style="color:var(--brand)">✓ Paid ${SG.peso(p.payment.amount)} · ${SG.esc(p.payment.reference || p.payment.method)}</div>`
      : `<div class="text-xs mt-0.5 font-medium" style="color:var(--warn)">⚠ Payment not received — cannot be approved yet</div>`;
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
            ${paymentLine(p)}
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
        `<button class="chip ${tab === key ? "on" : ""}" data-tab="${key}">${label} (${all.filter(fn).length})</button>`,
    ).join("");
    const activeTab = TABS.find((t) => t[0] === tab) || TABS[0];
    const list = all.filter(activeTab[2]);
    $("#list").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="card p-10 text-center mut">Nothing in this category.</div>`;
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
    const id = Number(
      b.dataset.approve || b.dataset.reject || b.dataset.suspend,
    );
    const p = all.find((x) => x.id === id);
    if (!p) return;

    let run = null;
    let reason = "";

    if (b.dataset.approve) {
      if (p.status === "suspended") {
        const r = await askModal({
          title: "Reinstate store?",
          message: `Put ${p.name} back on SpotGamot? Customers will be able to see it again.`,
          confirmText: "Reinstate",
        });
        if (!r) return;
        run = () => SG.owner.setStatus(id, "active", "");
      } else {
        const r = await askModal({
          title: "Approve application?",
          message: `Approve ${p.name}?\n\nConfirm you have verified license no. ${p.license}. The store goes live right away and the owner's ${SG.peso(p.fee)} payment is kept.`,
          confirmText: "Approve",
        });
        if (!r) return;
        run = () => SG.owner.approve(id);
      }
    } else if (b.dataset.reject) {
      const r = await askModal({
        title: "Reject application?",
        message: `Reject ${p.name}? The reason is shown to the drugstore owner and their payment is refunded.`,
        confirmText: "Reject",
        danger: true,
        reason: {
          label: "Reason",
          placeholder: "e.g. License number could not be verified",
          required: false,
        },
      });
      if (!r) return;
      reason = r.reason || "Does not meet requirements";
      run = () => SG.owner.setStatus(id, "rejected", reason);
    } else if (b.dataset.suspend) {
      const r = await askModal({
        title: "Suspend store?",
        message: `Suspend ${p.name}? Customers will no longer see this store. The reason is shown to the drugstore owner.`,
        confirmText: "Suspend",
        danger: true,
        reason: {
          label: "Reason",
          placeholder: "e.g. Policy violation",
          required: false,
        },
      });
      if (!r) return;
      reason = r.reason || "Policy violation";
      run = () => SG.owner.setStatus(id, "suspended", reason);
    }
    if (!run) return;

    b.disabled = true;
    const res = await run();
    if (res.error) {
      await askModal({
        title: "Something went wrong",
        message: res.error,
        confirmText: "OK",
        danger: true,
      });
      b.disabled = false;
      return;
    }
    location.href = "partners.html?tab=" + tab;
  });

  render();
})();
