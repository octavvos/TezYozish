/* Boshqaruv paneli (faqat admin): kim online, nima qilmoqda, darslarda qaysi bosqichda */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => TZ.escapeHtml(v == null ? "" : v);
  const LANG = { uz: "O'zbekcha", ru: "Ruscha", en: "Inglizcha" };
  const LANG_SHORT = { uz: "UZ", ru: "RU", en: "EN" };
  const KIND = {
    intro: "Ko'rsatma",
    key: "Yangi tugma",
    pair: "Ikki tugma birga",
    mix: "Aralash",
    words: "So'zlar",
    sentences: "Gaplar",
    review: "Katta takrorlash",
    game: "O'yin",
    caps: "Bosh harflar",
    punct: "Tinish belgilari",
    final: "Yakuniy matn",
    fastwords: "Tez so'zlar",
    tip: "Maslahat",
    text: "Matn",
    test: "Tezlik sinovi",
  };
  const STATE = {
    intro: "ko'rsatmani ko'rmoqda",
    typing: "mashq qilmoqda",
    game: "o'yin o'ynamoqda",
    result: "natijani ko'rmoqda",
  };
  const MODE = { solo: "Mashq", race: "Poyga", daily: "Kunlik" };
  const DEVICE = { desktop: "💻 Kompyuter", mobile: "📱 Telefon", tablet: "📱 Planshet" };

  let data = null;
  let serverOffset = 0; // server va brauzer soatlari farqi

  function ago(iso) {
    if (!iso) return "—";
    const s = Math.max(0, Math.round((Date.now() + serverOffset - new Date(iso).getTime()) / 1000));
    if (s < 60) return s + " soniya oldin";
    const m = Math.round(s / 60);
    if (m < 60) return m + " daqiqa oldin";
    const h = Math.round(m / 60);
    if (h < 24) return h + " soat oldin";
    const d = Math.round(h / 24);
    return d + " kun oldin";
  }

  function duration(iso) {
    const s = Math.max(0, Math.round((Date.now() + serverOffset - new Date(iso).getTime()) / 1000));
    if (s < 60) return s + " s";
    const m = Math.floor(s / 60);
    if (m < 60) return m + " daq";
    return Math.floor(m / 60) + " soat " + (m % 60) + " daq";
  }

  function date(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" }) +
      " " + d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });
  }

  function who(u, client) {
    if (!u) return `<span class="adm-guest">Mehmon <span class="muted">#${esc(client)}</span></span>`;
    const name = u.name ? ` <span class="muted">${esc(u.name)}</span>` : "";
    return `<b>${esc(u.username)}</b>${name}`;
  }

  // Sahifa manzili va sahifa yuborgan ma'lumotdan odam o'qiydigan matn
  function activity(p) {
    const path = p.path || "/";
    const d = p.detail || {};
    if (path.startsWith("/lessons")) {
      if (!d.n) return `📚 Darslar — yo'l xaritasini ko'rmoqda${d.lang ? " (" + LANG[d.lang] + ")" : ""}`;
      const keys = d.keys && d.kind !== "mix" ? " " + d.keys.toUpperCase().split("").join(" ") : "";
      let text = `📚 Darslar (${LANG_SHORT[d.lang] || ""}): <b>${esc(d.unit)}-bosqich, ${esc(d.n)}-dars</b> — ${esc(KIND[d.kind] || d.kind)}${esc(keys)}`;
      text += ` · ${esc(STATE[d.state] || "")}`;
      if (d.state === "result") text += d.passed ? ` (✅ o'tdi, ${esc(d.wpm)} so'z/daq)` : ` (❌ o'tmadi, ${esc(d.wpm)} so'z/daq)`;
      return text;
    }
    const race = path.match(/^\/races\/([^/]+)\//);
    if (race) return `🏁 Poyga xonasida: <b>${esc(race[1].toUpperCase())}</b>`;
    const pages = {
      "/": "🏠 Bosh sahifa",
      "/practice/": "⌨️ Erkin mashq",
      "/races/": "🏁 Poygalar ro'yxati",
      "/daily/": "📅 Kunlik musobaqa",
      "/leaderboard/": "🏆 Reyting",
      "/history/": "📈 Natijalar",
      "/profile/": "👤 Profil",
      "/login/": "🔑 Kirish sahifasi",
      "/register/": "📝 Ro'yxatdan o'tmoqda",
      "/boshqaruv/": "🛡 Boshqaruv paneli",
    };
    return pages[path] || esc(path);
  }

  function lessonCell(lessons) {
    const langs = Object.keys(lessons || {});
    if (!langs.length) return '<span class="muted">boshlamagan</span>';
    return langs
      .map((lang) => {
        const l = lessons[lang];
        const pct = Math.round((l.done / l.total) * 100);
        const where = l.next ? `${l.unit}/${l.units}-bosqich, ${l.next}-dars` : "hammasi tugagan 🎓";
        return `<div class="adm-lesson"><span class="adm-lang">${LANG_SHORT[lang]}</span><span>${where}</span>` +
          `<span class="adm-bar"><i style="width:${pct}%"></i></span><span class="muted">${l.done}/${l.total}</span></div>`;
      })
      .join("");
  }

  function renderStats(c) {
    const items = [
      ["🟢", c.online, "Hozir online", `${c.online_users} foydalanuvchi · ${c.online_guests} mehmon`],
      ["⌨️", c.typing, "Hozir yozmoqda", "so'nggi 10 soniyada"],
      ["👥", c.users_total, "Ro'yxatdan o'tganlar", `bugun +${c.users_today}`],
      ["👀", c.visitors_today, "Bugun kirganlar", "brauzerlar soni"],
      ["📝", c.sessions_today, "Bugungi natijalar", "mashq, poyga, kunlik"],
    ];
    $("admStats").innerHTML = items
      .map(([icon, value, label, sub]) =>
        `<div class="card adm-stat"><span class="adm-stat-icon">${icon}</span><b>${esc(value)}</b><span>${esc(label)}</span><small class="muted">${esc(sub)}</small></div>`)
      .join("");
  }

  function renderOnline(list) {
    $("admOnlineCount").textContent = `(${list.length})`;
    $("admOnlineEmpty").classList.toggle("hidden", list.length > 0);
    $("admOnline").innerHTML = list
      .map((p) => {
        const flags = [];
        if (p.typing) flags.push('<span class="adm-flag typing">⌨ yozmoqda</span>');
        if (p.hidden) flags.push('<span class="adm-flag away">boshqa oynada</span>');
        return `<tr${p.user ? ` data-user="${p.user.id}"` : ""}><td>${who(p.user, p.client)}</td><td>${activity(p)} ${flags.join(" ")}</td>` +
          `<td>${DEVICE[p.device] || esc(p.device)}</td><td>${duration(p.started_at)}</td><td class="muted">${ago(p.last_seen)}</td></tr>`;
      })
      .join("");
  }

  function renderUsers() {
    if (!data) return;
    const q = $("admSearch").value.trim().toLowerCase();
    const rows = data.users.filter((u) => !q || u.username.toLowerCase().includes(q) || (u.name || "").toLowerCase().includes(q));
    $("admUserCount").textContent = `(${data.users.length})`;
    $("admUsers").innerHTML = rows
      .map((u) => {
        const status = u.online
          ? '<span class="adm-dot on"></span> <b class="adm-on">online</b>'
          : `<span class="adm-dot"></span> ${ago(u.last_seen)}`;
        const admin = u.is_admin ? ' <span class="adm-flag">admin</span>' : "";
        return `<tr data-user="${u.id}" class="adm-click"><td>${who(u)}${admin}</td><td>${status}</td><td>${lessonCell(u.lessons)}</td>` +
          `<td class="num">${u.sessions}</td><td class="num">${u.best_wpm ? u.best_wpm + " so'z/daq" : "—"}</td><td class="muted">${date(u.date_joined)}</td></tr>`;
      })
      .join("");
  }

  async function load() {
    try {
      data = await TZ.api("/api/boshqaruv/");
    } catch (e) {
      $("admUpdated").textContent = "xatolik: " + e.message;
      return;
    }
    serverOffset = new Date(data.now).getTime() - Date.now();
    renderStats(data.counts);
    renderOnline(data.online);
    renderUsers();
    $("admUpdated").textContent = "yangilandi: " + new Date().toLocaleTimeString("uz-UZ");
  }

  async function openUser(id) {
    $("admModal").classList.remove("hidden");
    $("admDetail").innerHTML = '<p class="muted">Yuklanmoqda…</p>';
    let d;
    try {
      d = await TZ.api(`/api/boshqaruv/user/${id}/`);
    } catch (e) {
      $("admDetail").innerHTML = `<p>${esc(e.message)}</p>`;
      return;
    }
    const summary = data && data.users.find((u) => u.id === id);
    const lessonsRows = d.lessons
      .map((l) => {
        const keys = l.keys && l.kind !== "mix" ? " " + l.keys.toUpperCase() : "";
        const res = l.completed ? `✅ ${"★".repeat(l.stars)}` : "⏳ tugallanmagan";
        const speed = l.target ? `${l.best_wpm} / ${l.target} so'z/daq · ${l.best_accuracy}%` : "—";
        return `<tr><td>${LANG_SHORT[l.lang]}</td><td>${l.unit}-bosqich, <b>${l.n}-dars</b></td><td>${esc(KIND[l.kind] || l.kind)}${esc(keys)}</td>` +
          `<td>${res}</td><td>${speed}</td><td class="num">${l.attempts}</td><td class="muted">${ago(l.updated_at)}</td></tr>`;
      })
      .join("");
    const sessionRows = d.sessions
      .map((s) => `<tr><td>${MODE[s.mode] || s.mode}</td><td>${LANG_SHORT[s.lang]}</td><td class="num">${s.wpm}</td><td class="num">${s.accuracy}%</td><td>${s.seconds} s</td><td class="muted">${date(s.created_at)}</td></tr>`)
      .join("");
    $("admDetail").innerHTML =
      `<h2>${who(d.user)}</h2>` +
      (summary ? `<div class="adm-detail-lessons">${lessonCell(summary.lessons)}</div>` : "") +
      `<h3>📚 Darslar (oxirgi harakatlar)</h3>` +
      (lessonsRows
        ? `<div class="table-wrap"><table class="results compact"><thead><tr><th>Til</th><th>Dars</th><th>Turi</th><th>Natija</th><th>Tezlik / maqsad</th><th>Urinish</th><th>Qachon</th></tr></thead><tbody>${lessonsRows}</tbody></table></div>`
        : '<p class="muted">Hali darslarni boshlamagan.</p>') +
      `<h3>📝 So'nggi natijalar</h3>` +
      (sessionRows
        ? `<div class="table-wrap"><table class="results compact"><thead><tr><th>Rejim</th><th>Til</th><th>so'z/daq</th><th>Aniqlik</th><th>Vaqt</th><th>Qachon</th></tr></thead><tbody>${sessionRows}</tbody></table></div>`
        : '<p class="muted">Hali natija yo\'q.</p>');
  }

  document.addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-user]");
    if (row) openUser(Number(row.dataset.user));
  });
  $("admClose").addEventListener("click", () => $("admModal").classList.add("hidden"));
  $("admModal").addEventListener("click", (e) => {
    if (e.target.id === "admModal") $("admModal").classList.add("hidden");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("admModal").classList.add("hidden");
  });
  $("admSearch").addEventListener("input", renderUsers);

  load();
  setInterval(load, 10000);
})();
