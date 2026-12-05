(function () {
  if (SG.geo) SG.geo.handlesChange = true;

  const state = { q: "", cat: "All", inStock: false };
  const $ = (s) => document.querySelector(s);
  const cats = ["All", ...new Set(SG.meds.map((m) => m.category))];

  function renderCats() {
    $("#cats").innerHTML = cats
      .map((c) => `<button class="chip ${state.cat === c ? "on" : ""}" data-cat="${SG.esc(c)}">${SG.esc(c)}</button>`)
      .join("");
  }

  function card(m) {
    const av = SG.availability(m.id);
    const inStock = av.filter((a) => a.q > 0);
    const nearest = inStock[0];
    const lowest = inStock.length ? Math.min(...inStock.map((a) => a.p)) : null;

    const summary = nearest
      ? `<p class="text-sm mt-3.5 leading-relaxed">
           <span style="color:var(--brand)" class="font-bold">● Available at ${inStock.length} of ${av.length} drugstores</span><br>
           <span class="mut text-xs">Nearest: <b style="color:var(--text)">${SG.esc(nearest.store.name)}</b> · ${nearest.store.km} km · from ${SG.peso(lowest)}</span>
         </p>`
      : `<p class="text-sm mt-3.5 font-bold" style="color:var(--danger)">● Out of stock nearby</p>`;

    return `
      <article class="card card-hover p-5 flex flex-col">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-extrabold text-base">${SG.esc(m.name)}</h3>
          ${m.rx ? '<span class="pill" style="color:var(--warn)">Rx required</span>' : ""}
        </div>
        <p class="text-xs mut mt-0.5">${SG.esc(m.generic)} · ${SG.esc(m.category)}</p>
        <div class="flex-1">${summary}</div>
        <a href="medicine.html?id=${m.id}" class="btn2 mt-4 text-sm w-full">View store availability</a>
      </article>`;
  }

  function render() {
    const q = state.q.toLowerCase();
    const list = SG.meds.filter((m) => {
      const matchCat = state.cat === "All" || m.category === state.cat;
      const matchQ = !q || (m.name + " " + m.generic).toLowerCase().includes(q);
      const matchStock = !state.inStock || SG.availability(m.id).some((a) => a.q > 0);
      return matchCat && matchQ && matchStock;
    });
    $("#count").textContent = `${list.length} medicine${list.length === 1 ? "" : "s"} found`;
    $("#list").innerHTML = list.length
      ? list.map(card).join("")
      : `<div class="card p-10 text-center mut md:col-span-2">No medicine matches your search.</div>`;
  }

  $("#q").addEventListener("input", (e) => {
    state.q = e.target.value.trim();
    render();
  });
  $("#inStock").addEventListener("change", (e) => {
    state.inStock = e.target.checked;
    render();
  });
  $("#cats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    state.cat = b.dataset.cat;
    renderCats();
    render();
  });

  window.addEventListener("sg:geo", render);

  renderCats();
  render();
  SG.live.start(render);
})();