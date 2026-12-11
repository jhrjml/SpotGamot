(async function () {
  const $ = (s) => document.querySelector(s);
  await SG.auth.ready;

  if (!SG.auth.user) {
    location.replace(
      "../auth/login.html?next=" +
        encodeURIComponent("pages/free/my-medicine.html"),
    );
    return;
  }

  // ---------- Premium gate ----------
  const isPrem = SG.auth.ensurePremium
    ? await SG.auth.ensurePremium()
    : SG.session.isPremium();
  if (!isPrem) {
    $("#top").innerHTML = "";
    $("#list").innerHTML = `
      <div class="card p-8 text-center md:col-span-3">
        <div class="w-12 h-12 rounded-2xl grid place-items-center text-2xl mx-auto mb-3" style="background:var(--soft)">🔒</div>
        <h2 class="font-extrabold text-lg">Premium feature</h2>
        <p class="mut text-sm mt-2">My Medicine keeps track of your tablets, schedule and refills, and rings an alarm when it is time for a dose.</p>
        <button id="goPrem" type="button" class="btn mt-5">See Premium plans</button>
      </div>`;
    $("#goPrem").onclick = () => SG.openUpgradeModal && SG.openUpgradeModal();
    return;
  }

  const db = () => SG.auth.client;
  const uid = SG.auth.user.id;
  let meds = [];

  // ---------- Helpers ----------
  const pad = (n) => String(n).padStart(2, "0");
  const fmtTime = (t) => {
    const [h, m] = t.split(":").map(Number);
    return `${((h + 11) % 12) + 1}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
  };
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const dailyUse = (m) => Math.max(1, m.dose_qty * (m.times || []).length);
  const daysLeft = (m) => Math.floor(m.tablets_left / dailyUse(m));
  const friendlyError = (e) => {
    const msg = (e && e.message) || "Something went wrong. Please try again.";
    if (
      e &&
      (e.code === "42P01" || e.code === "PGRST205" || /my_medicines/.test(msg))
    )
      return "The My Medicine table is missing. Run my_medicine.sql in the Supabase SQL Editor first.";
    return msg;
  };

  function nextDose(m) {
    const times = [...(m.times || [])].sort();
    if (!times.length) return "—";
    const now = new Date();
    const cur = pad(now.getHours()) + ":" + pad(now.getMinutes());
    const next = times.find((t) => t > cur);
    return next ? `Today ${fmtTime(next)}` : `Tomorrow ${fmtTime(times[0])}`;
  }

  function refillInfo(m) {
    const days = daysLeft(m);
    const buyIn = Math.max(0, days - m.refill_lead);
    if (m.tablets_left <= 0)
      return { tone: "danger", msg: "Out of tablets — buy now" };
    if (days <= m.refill_lead)
      return {
        tone: "danger",
        msg: `Running low — buy today (${plural(days, "day")} left)`,
      };
    if (buyIn <= 7)
      return {
        tone: "warn",
        msg: `Refill alert: buy in ${plural(buyIn, "day")}`,
      };
    return { tone: "ok", msg: `Supply lasts about ${plural(days, "day")}` };
  }

  const TONE = {
    danger:
      "background:rgba(220,38,38,0.08);border-color:var(--danger);color:var(--danger)",
    warn: "background:rgba(251,191,36,0.16);border-color:var(--warn);color:var(--warn)",
    ok: "background:var(--soft);border-color:var(--line);color:var(--brand)",
  };

  // ---------- Data ----------
  async function load() {
    const { data, error } = await db()
      .from("my_medicines")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      $("#list").innerHTML =
        `<div class="card p-6 text-sm md:col-span-3" style="color:var(--danger)">${SG.esc(friendlyError(error))}</div>`;
      return false;
    }
    meds = data || [];
    return true;
  }

  async function save(id, patch) {
    const r = id
      ? await db().from("my_medicines").update(patch).eq("id", id)
      : await db().from("my_medicines").insert(patch);
    return r.error ? friendlyError(r.error) : null;
  }

  // ---------- Rendering ----------
  function card(m) {
    const info = refillInfo(m);
    const storeHref = m.medicine_id
      ? `map.html?med=${Number(m.medicine_id)}`
      : "browse.html";
    return `
      <article class="card p-5 flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="font-extrabold text-base">${SG.esc(m.name)}</h3>
            ${m.generic ? `<div class="text-xs mut">${SG.esc(m.generic)}</div>` : ""}
          </div>
          <div class="flex gap-1.5">
            <button type="button" class="btn2 !px-2.5 !py-1 text-xs" data-act="edit" data-id="${m.id}" aria-label="Edit">✎</button>
            <button type="button" class="btn2 !px-2.5 !py-1 text-xs" data-act="delete" data-id="${m.id}" aria-label="Delete" style="color:var(--danger)">🗑</button>
          </div>
        </div>

        <div class="flex items-end gap-2">
          <span class="text-5xl font-extrabold leading-none">${m.tablets_left}</span>
          <span class="text-sm mut pb-1">tablet${m.tablets_left === 1 ? "" : "s"} left</span>
        </div>

        <div class="text-xs space-y-1.5">
          <div><span class="mut">Schedule:</span> <b>${(m.times || []).slice().sort().map(fmtTime).map(SG.esc).join(" · ")}</b>
            <span class="mut">· ${plural(m.dose_qty, "tablet")} per dose</span></div>
          <div><span class="mut">Next dose:</span> <b>${SG.esc(nextDose(m))}</b></div>
          <div class="flex items-center gap-2">
            <span class="mut">Alarm:</span>
            <button type="button" data-act="alarm" data-id="${m.id}" class="font-extrabold px-2.5 py-0.5 rounded-full border text-[11px]"
              style="${m.alarm_on ? "color:var(--brand);border-color:var(--brand);background:var(--soft)" : "color:var(--muted);border-color:var(--line)"}">
              ${m.alarm_on ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        <div class="text-xs font-bold rounded-xl border px-3 py-2.5" style="${TONE[info.tone]}">${SG.esc(info.msg)}</div>

        <div class="grid grid-cols-2 gap-2 mt-auto">
          <button type="button" class="btn2 text-xs py-2" data-act="took" data-id="${m.id}" ${m.tablets_left <= 0 ? "disabled" : ""}>✓ Took a dose</button>
          <button type="button" class="btn2 text-xs py-2" data-act="refill" data-id="${m.id}">＋ Add tablets</button>
        </div>
        <a href="${storeHref}" class="btn text-sm w-full text-center">Find a store</a>
      </article>`;
  }

  function render() {
    $("#list").innerHTML = meds.length
      ? meds.map(card).join("")
      : `<div class="card p-10 text-center md:col-span-3">
           <div class="text-4xl mb-2">💊</div>
           <h2 class="font-extrabold text-lg">No medicines yet</h2>
           <p class="mut text-sm mt-1">Add a medicine to track your tablets, set a daily schedule and get refill alerts.</p>
         </div>`;
  }

  // ---------- Modal helper ----------
  function openSheet({
    title,
    icon = "💊",
    body,
    confirmText = "Save",
    danger = false,
    onMount,
    onConfirm,
  }) {
    const old = document.getElementById("sgMedSheet");
    if (old) old.remove();
    const modal = document.createElement("div");
    modal.id = "sgMedSheet";
    modal.className = "modal";
    modal.innerHTML = `
      <div class="card p-6 w-full max-w-md bg-white space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-2xl grid place-items-center text-xl shrink-0" style="background:${danger ? "#fee2e2" : "var(--soft)"}">${icon}</div>
            <h3 class="text-lg font-extrabold tracking-tight">${SG.esc(title)}</h3>
          </div>
          <button type="button" data-close class="w-8 h-8 rounded-xl border grid place-items-center text-sm font-bold mut shrink-0" style="border-color:var(--line);background:var(--bg)" aria-label="Close">✕</button>
        </div>
        <div>${body}</div>
        <p data-err class="alert-err" role="alert"></p>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" data-close class="btn2 text-sm">Cancel</button>
          <button type="button" data-ok class="btn text-sm" ${danger ? 'style="background:var(--danger);border-color:var(--danger);color:#fff"' : ""}>${SG.esc(confirmText)}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    const close = () => {
      document.removeEventListener("keydown", onKey);
      modal.remove();
    };
    document.addEventListener("keydown", onKey);
    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.closest("[data-close]")) close();
    });

    const ok = modal.querySelector("[data-ok]");
    ok.onclick = async () => {
      const errEl = modal.querySelector("[data-err]");
      errEl.textContent = "";
      ok.disabled = true;
      const label = ok.textContent;
      ok.textContent = "Saving…";
      const err = await onConfirm(modal);
      if (err) {
        errEl.textContent = err;
        ok.disabled = false;
        ok.textContent = label;
        return;
      }
      close();
    };
    modal.classList.add("open");
    if (onMount) onMount(modal);
  }

  // ---------- Add / edit ----------
  function openForm(existing) {
    const m = existing || {
      name: "",
      tablets_left: 30,
      dose_qty: 1,
      times: ["08:00"],
      alarm_on: true,
      refill_lead: 5,
    };
    let times = [...(m.times || ["08:00"])];
    const options = (SG.meds || [])
      .map((x) => `<option value="${SG.esc(x.name)}"></option>`)
      .join("");

    openSheet({
      title: existing ? "Edit medicine" : "Add medicine",
      body: `
        <div class="space-y-3">
          <div>
            <label class="text-xs font-bold block mb-1.5" for="mName">Medicine name</label>
            <input id="mName" list="mList" class="inp" placeholder="e.g. Losartan 50mg" value="${SG.esc(m.name)}" autocomplete="off">
            <datalist id="mList">${options}</datalist>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-xs font-bold block mb-1.5" for="mLeft">Tablets you have</label>
              <input id="mLeft" type="number" min="0" step="1" class="inp" value="${m.tablets_left}">
            </div>
            <div>
              <label class="text-xs font-bold block mb-1.5" for="mDose">Tablets per dose</label>
              <input id="mDose" type="number" min="1" step="1" class="inp" value="${m.dose_qty}">
            </div>
          </div>
          <div>
            <label class="text-xs font-bold block mb-1.5">Schedule (times each day)</label>
            <div id="mTimes" class="space-y-2"></div>
            <button type="button" id="mAddTime" class="btn2 text-xs mt-2">＋ Add another time</button>
          </div>
          <label class="flex items-center gap-2 text-sm cursor-pointer">
            <input id="mAlarm" type="checkbox" ${m.alarm_on ? "checked" : ""}> Ring an alarm at these times
          </label>
          <div>
            <label class="text-xs font-bold block mb-1.5" for="mLead">Buy a refill this many days before running out</label>
            <input id="mLead" type="number" min="0" step="1" class="inp" value="${m.refill_lead}">
          </div>
        </div>`,
      confirmText: existing ? "Save changes" : "Add medicine",
      onMount: (modal) => {
        const box = modal.querySelector("#mTimes");
        const paint = () => {
          box.innerHTML = times
            .map(
              (t, i) => `
            <div class="flex items-center gap-2">
              <input type="time" class="inp" data-i="${i}" value="${t}">
              ${times.length > 1 ? `<button type="button" class="btn2 !px-2.5 !py-1.5 text-xs" data-rm="${i}" aria-label="Remove time">✕</button>` : ""}
            </div>`,
            )
            .join("");
        };
        paint();
        box.addEventListener("input", (e) => {
          if (e.target.dataset.i !== undefined)
            times[Number(e.target.dataset.i)] = e.target.value;
        });
        box.addEventListener("click", (e) => {
          const rm = e.target.closest("[data-rm]");
          if (rm) {
            times.splice(Number(rm.dataset.rm), 1);
            paint();
          }
        });
        modal.querySelector("#mAddTime").onclick = () => {
          if (times.length >= 6) return;
          times.push("20:00");
          paint();
        };
      },
      onConfirm: async (modal) => {
        const name = modal.querySelector("#mName").value.trim();
        const left = Number(modal.querySelector("#mLeft").value);
        const dose = Number(modal.querySelector("#mDose").value);
        const lead = Number(modal.querySelector("#mLead").value);
        const clean = [
          ...new Set(times.filter((t) => /^\d{2}:\d{2}$/.test(t))),
        ].sort();
        if (!name) return "Enter the medicine name.";
        if (!Number.isInteger(left) || left < 0)
          return "Tablets you have must be 0 or more.";
        if (!Number.isInteger(dose) || dose < 1)
          return "Tablets per dose must be at least 1.";
        if (!clean.length) return "Add at least one time for your schedule.";
        if (!Number.isInteger(lead) || lead < 0)
          return "Refill days must be 0 or more.";

        const cat = (SG.meds || []).find(
          (x) => x.name.toLowerCase() === name.toLowerCase(),
        );
        const err = await save(existing ? existing.id : null, {
          name: cat ? cat.name : name,
          medicine_id: cat ? cat.id : null,
          generic: cat ? cat.generic : existing ? existing.generic : null,
          tablets_left: left,
          dose_qty: dose,
          times: clean,
          alarm_on: modal.querySelector("#mAlarm").checked,
          refill_lead: lead,
        });
        if (err) return err;
        await load();
        render();
      },
    });
  }

  function openRefill(m) {
    openSheet({
      title: "Add tablets",
      icon: "＋",
      body: `
        <p class="text-sm mut mb-3">You have <b>${m.tablets_left}</b> tablets of <b>${SG.esc(m.name)}</b>. How many did you buy?</p>
        <input id="rQty" type="number" min="1" step="1" class="inp" value="30">`,
      confirmText: "Add tablets",
      onConfirm: async (modal) => {
        const qty = Number(modal.querySelector("#rQty").value);
        if (!Number.isInteger(qty) || qty < 1)
          return "Enter a whole number of tablets.";
        const err = await save(m.id, { tablets_left: m.tablets_left + qty });
        if (err) return err;
        await load();
        render();
      },
    });
  }

  function openDelete(m) {
    openSheet({
      title: "Remove medicine?",
      icon: "⚠️",
      danger: true,
      body: `<p class="text-sm mut">Remove <b>${SG.esc(m.name)}</b> from My Medicine? Its schedule and alarms will stop.</p>`,
      confirmText: "Remove",
      onConfirm: async () => {
        const { error } = await db()
          .from("my_medicines")
          .delete()
          .eq("id", m.id);
        if (error) return friendlyError(error);
        await load();
        render();
      },
    });
  }

  async function tookDose(m) {
    if (m.tablets_left <= 0) return;
    const left = Math.max(0, m.tablets_left - m.dose_qty);
    const err = await save(m.id, {
      tablets_left: left,
      last_taken: new Date().toISOString(),
    });
    if (err) return alert(err);
    m.tablets_left = left;
    render();
  }

  // ---------- Alarms (ring while this page is open) ----------
  const FIRED_KEY = "sg_medfired_" + uid;
  const readFired = () => {
    try {
      return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}");
    } catch (_) {
      return {};
    }
  };
  const writeFired = (o) => {
    try {
      localStorage.setItem(FIRED_KEY, JSON.stringify(o));
    } catch (_) {}
  };
  const ringing = []; // {id, time}
  const snoozed = {}; // key -> timestamp

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((t) => {
        const o = ctx.createOscillator(),
          g = ctx.createGain();
        o.frequency.value = 880;
        o.connect(g);
        g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15, ctx.currentTime + t);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + 0.2);
      });
    } catch (_) {}
  }

  function paintBanner() {
    const el = $("#alarmBanner");
    el.innerHTML = ringing
      .map((r, i) => {
        const m = meds.find((x) => x.id === r.id);
        if (!m) return "";
        return `
        <div class="card p-4 flex flex-wrap items-center justify-between gap-3" style="border:2px solid var(--brand)">
          <div class="text-sm">⏰ <b>Time to take ${SG.esc(m.name)}</b>
            <span class="mut">(${fmtTime(r.time)} · ${plural(m.dose_qty, "tablet")})</span></div>
          <div class="flex gap-2">
            <button type="button" class="btn2 text-xs" data-ring="snooze" data-i="${i}">Snooze 10 min</button>
            <button type="button" class="btn text-xs" data-ring="took" data-i="${i}">✓ Took it</button>
          </div>
        </div>`;
      })
      .join("");
  }

  function ring(m, time) {
    if (!ringing.some((r) => r.id === m.id && r.time === time))
      ringing.push({ id: m.id, time });
    paintBanner();
    beep();
    try {
      if ("Notification" in window && Notification.permission === "granted")
        new Notification(`Time to take ${m.name}`, {
          body: `${plural(m.dose_qty, "tablet")} · ${fmtTime(time)}`,
        });
    } catch (_) {}
  }

  function tick() {
    const now = new Date();
    const cur = pad(now.getHours()) + ":" + pad(now.getMinutes());
    const day = todayKey();
    const fired = readFired();
    Object.keys(fired).forEach((k) => {
      if (!k.includes("|" + day + "|")) delete fired[k];
    });
    meds
      .filter((m) => m.alarm_on)
      .forEach((m) =>
        (m.times || []).forEach((t) => {
          const key = `${m.id}|${day}|${t}`;
          if (t === cur && !fired[key]) {
            fired[key] = 1;
            ring(m, t);
          }
        }),
      );
    writeFired(fired);
    Object.keys(snoozed).forEach((k) => {
      if (Date.now() >= snoozed[k]) {
        const [id, t] = k.split("|");
        delete snoozed[k];
        const m = meds.find((x) => x.id === id);
        if (m) ring(m, t);
      }
    });
    // keep "Next dose" fresh
    if (now.getSeconds() < 20) render();
  }

  $("#alarmBanner").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ring]");
    if (!b) return;
    const r = ringing[Number(b.dataset.i)];
    if (!r) return;
    ringing.splice(Number(b.dataset.i), 1);
    const m = meds.find((x) => x.id === r.id);
    paintBanner();
    if (!m) return;
    if (b.dataset.ring === "snooze")
      snoozed[`${m.id}|${r.time}`] = Date.now() + 10 * 60000;
    else await tookDose(m);
  });

  // ---------- Notification permission ----------
  function paintNotify() {
    const el = $("#notifyBox");
    if (!("Notification" in window)) {
      el.innerHTML = "";
      return;
    }
    if (Notification.permission === "default") {
      el.innerHTML = `<button type="button" id="notifyBtn" class="btn2 text-xs">🔔 Enable browser notifications</button>`;
      $("#notifyBtn").onclick = async () => {
        await Notification.requestPermission();
        paintNotify();
      };
    } else if (Notification.permission === "denied") {
      el.innerHTML = `<span class="text-xs mut">Notifications are blocked in your browser settings. Alarms will still show here with a sound.</span>`;
    } else {
      el.innerHTML = `<span class="text-xs font-bold br">🔔 Notifications on</span>`;
    }
  }

  // ---------- Wire up ----------
  $("#addBtn").onclick = () => openForm(null);

  $("#list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const m = meds.find((x) => x.id === b.dataset.id);
    if (!m) return;
    const act = b.dataset.act;
    if (act === "edit") openForm(m);
    else if (act === "delete") openDelete(m);
    else if (act === "refill") openRefill(m);
    else if (act === "took") tookDose(m);
    else if (act === "alarm") {
      const err = await save(m.id, { alarm_on: !m.alarm_on });
      if (err) return alert(err);
      m.alarm_on = !m.alarm_on;
      render();
    }
  });

  paintNotify();
  if (await load()) {
    render();
    tick();
    setInterval(tick, 15000);
  }
})();
