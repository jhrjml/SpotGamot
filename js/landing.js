(function () {
  const $ = (s) => document.querySelector(s);
  let yearly = false;

  const sw = $("#billSw");
  const dot = $("#billDot");

  function paintPricing() {
    const mode = yearly ? "yearly" : "monthly";
    document.querySelectorAll(".p-prem").forEach((el) => {
      el.textContent = SG.PRICES.premium[mode].toLocaleString("en-PH");
    });
    document.querySelectorAll(".p-ph").forEach((el) => {
      el.textContent = SG.PRICES.partner[mode].toLocaleString("en-PH");
    });
    document.querySelectorAll(".p-per").forEach((el) => {
      el.textContent = yearly ? "yr" : "mo";
    });

    if (sw && dot) {
      sw.setAttribute("aria-pressed", String(yearly));
      dot.style.transform = yearly ? "translateX(1.5rem)" : "translateX(0)";
    }
    const mLbl = $("#lblMonthly");
    const yLbl = $("#lblYearly");
    if (mLbl) mLbl.classList.toggle("mut", yearly);
    if (yLbl) yLbl.classList.toggle("mut", !yearly);
  }

  if (sw) {
    sw.addEventListener("click", () => {
      yearly = !yearly;
      paintPricing();
    });
  }
  paintPricing();

  // Live stock preview updates on hero card
  function paintHeroPreview() {
    const box = $("#heroPreview");
    if (!box || !SG.availability) return;
    const rows = SG.availability(1).slice(0, 3);
    if (!rows.length) return;

    box.innerHTML = rows
      .map(({ store, q, p }) => {
        const st = SG.status(q);
        return `
          <div class="flex items-center justify-between p-3.5 rounded-xl border transition-all" style="background:var(--bg);border-color:var(--line)">
            <span>
              <b class="block">${SG.esc(store.name)}</b>
              <span class="mut text-xs">${store.km} km · ${SG.esc(store.area)} · ${SG.peso(p)}/tab</span>
            </span>
            <span style="color:${st.color}" class="font-bold text-xs px-2.5 py-1 rounded-full">● ${SG.esc(st.label)}</span>
          </div>`;
      })
      .join("");
  }

  if (SG.live) {
    SG.live.start(paintHeroPreview, 10000);
  }
})();