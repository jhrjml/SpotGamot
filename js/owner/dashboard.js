(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  const [s, partners] = await Promise.all([SG.owner.stats(), SG.owner.partners()]);

  $("#stats").innerHTML = [
    ["Monthly recurring revenue", SG.peso(s.mrr)],
    ["Active partner drugstores", s.active],
    ["Pending applications", s.pending],
    ["Premium subscribers", s.premiumUsers.toLocaleString("en-PH")]
  ]
    .map(
      ([t, v]) =>
        `<div class="card p-4"><div class="text-xs mut font-medium">${t}</div><div class="text-2xl font-extrabold mt-1">${v}</div></div>`
    )
    .join("");

  function bar(label, value, total, text) {
    const pct = total ? Math.round((value / total) * 100) : 0;
    return `
      <div>
        <div class="flex justify-between text-sm"><span>${label}</span><b>${text}</b></div>
        <div class="h-2.5 rounded-full mt-1.5 overflow-hidden" style="background:var(--soft)">
          <div class="h-2.5 rounded-full transition-all" style="width:${pct}%;background:var(--brand)"></div>
        </div>
      </div>`;
  }

  $("#revenue").innerHTML =
    bar("Pharmacy partner plans", s.partnerMrr, s.mrr, SG.peso(s.partnerMrr)) +
    bar("Premium subscriptions", s.premiumMrr, s.mrr, SG.peso(s.premiumMrr)) +
    `<p class="text-xs mut pt-1">Yearly plans are normalized to 1/12 per month.</p>`;

  const all = s.premiumUsers + s.freeUsers;
  $("#users").innerHTML =
    bar("Premium", s.premiumUsers, all, s.premiumUsers.toLocaleString("en-PH")) +
    bar("Free", s.freeUsers, all, s.freeUsers.toLocaleString("en-PH")) +
    `<p class="text-xs mut pt-1">Premium conversion: ${all ? Math.round((s.premiumUsers / all) * 100) : 0}% · Total reservations: ${s.reservations}</p>`;

  const pending = partners.filter((p) => p.status === "pending");
  $("#pending").innerHTML = pending.length
    ? pending
        .map(
          (p) => `
        <div class="flex flex-wrap items-center justify-between gap-2 py-3.5 border-t" style="border-color:var(--line)">
          <div>
            <b>${SG.esc(p.name)}</b>
            <div class="text-xs mut mt-0.5">${SG.esc(p.area)} · License ${SG.esc(p.license)} · ${p.billing === "yearly" ? "Yearly" : "Monthly"} plan</div>
          </div>
          <a href="partners.html?tab=pending" class="btn text-sm">Review</a>
        </div>`
        )
        .join("")
    : `<p class="mut text-sm py-4">No applications waiting for review. 🎉</p>`;
})();