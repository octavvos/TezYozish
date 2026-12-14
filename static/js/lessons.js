/* Tez yozish darslari: ekrandagi klaviatura, barmoqlar va bosqichma-bosqich mashqlar */
(() => {
  const $ = (id) => document.getElementById(id);
  const els = {
    switchBtns: document.querySelectorAll(".ls-switch button"),
    units: $("lsUnits"),
    mapView: $("lsMapView"),
    lessonView: $("lsLessonView"),
    back: $("lsBack"),
    cont: $("lsContinue"),
    done: $("lsDone"),
    total: $("lsTotal"),
    overall: $("lsOverall"),
    guest: $("lsGuest"),
    crumb: $("lsCrumb"),
    title: $("lsTitle"),
    goal: $("lsGoal"),
    wpm: $("lsWpm"),
    acc: $("lsAcc"),
    err: $("lsErr"),
    bar: $("lsBar"),
    stage: $("lsStage"),
    text: $("lsText"),
    input: $("lsInput"),
    focus: $("lsFocus"),
    warn: $("lsLayoutWarn"),
    hint: $("lsHint"),
    result: $("lsResult"),
    stars: $("lsStars"),
    resTitle: $("lsResTitle"),
    resText: $("lsResText"),
    unitDone: $("lsUnitDone"),
    resWpm: $("lsResWpm"),
    resAcc: $("lsResAcc"),
    resTime: $("lsResTime"),
    retry: $("lsRetry"),
    next: $("lsNext"),
    kb: $("lsKeyboard"),
    game: $("lsGame"),
    l1: $("lsL1"),
    l2: $("lsL2"),
    resL1: $("lsResL1"),
    resL2: $("lsResL2"),
    hands: $("lsHands"),
    finger: $("lsFinger"),
  };

  /* ---------- Klaviatura va barmoqlar ---------- */
  // Barmoqlar: L/R — chap/o'ng, P — jimjiloq, R — nomsiz, M — o'rta, I — ko'rsatkich, T — bosh barmoq
  const FINGER_COLORS = {
    LP: "#ff4d8d",
    LR: "#ff9f43",
    LM: "#ffc53d",
    LI: "#3ee8a0",
    RI: "#22d3ee",
    RM: "#4f8bff",
    RR: "#7c5cff",
    RP: "#d36bff",
    T: "#9aa3c7",
  };

  const CODES = [
    ["Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
    ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash"],
    ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"],
    ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
  ];
  const FINGERS = [
    ["LP", "LP", "LR", "LM", "LI", "LI", "RI", "RI", "RM", "RR", "RP", "RP", "RP"],
    ["LP", "LR", "LM", "LI", "LI", "RI", "RI", "RM", "RR", "RP", "RP", "RP", "RP"],
    ["LP", "LR", "LM", "LI", "LI", "RI", "RI", "RM", "RR", "RP", "RP"],
    ["LP", "LR", "LM", "LI", "LI", "RI", "RI", "RM", "RR", "RP"],
  ];
  const CHARS = {
    latin: ["`1234567890-=", "qwertyuiop[]\\", "asdfghjkl;'", "zxcvbnm,./"],
    ru: ["ё1234567890-=", "йцукенгшщзхъ\\", "фывапролджэ", "ячсмитьбю."],
  };
  // Har qator boshidagi va oxiridagi maxsus tugmalar
  const EDGES = [
    [null, ["Backspace", "⌫", "RP", "w2"]],
    [["Tab", "Tab", "LP", "w15"], null],
    [["CapsLock", "Caps", "LP", "w18"], ["Enter", "Enter", "RP", "w22"]],
    [["ShiftLeft", "Shift", "LP", "w24"], ["ShiftRight", "Shift", "RP", "w28"]],
  ];

  const layoutOf = (lang) => (lang === "ru" ? "ru" : "latin");
  const keyEls = {}; // code -> element
  const keyFinger = {}; // code -> finger
  const keyRow = {}; // code -> qator (0 — raqamlar, 1 — yuqori, 2 — asosiy, 3 — pastki)
  let charMap = {}; // belgi -> { code, shift }

  function makeKey(code, label, finger, extra) {
    const el = document.createElement("span");
    el.className = "ls-key" + (extra ? " " + extra : "");
    el.dataset.code = code;
    el.style.setProperty("--fc", FINGER_COLORS[finger]);
    el.textContent = label;
    keyEls[code] = el;
    keyFinger[code] = finger;
    return el;
  }

  function buildKeyboard(lang) {
    const layout = CHARS[layoutOf(lang)];
    els.kb.innerHTML = "";
    charMap = {};
    CODES.forEach((row, r) => {
      const rowEl = document.createElement("div");
      rowEl.className = "ls-kb-row";
      const [left, right] = EDGES[r];
      if (left) rowEl.appendChild(makeKey(left[0], left[1], left[2], "mod " + left[3]));
      row.forEach((code, i) => {
        const ch = layout[r][i];
        const finger = FINGERS[r][i];
        const isLetter = ch.toUpperCase() !== ch.toLowerCase();
        const el = makeKey(code, isLetter ? ch.toUpperCase() : ch, finger, r === 0 ? "num" : "");
        keyRow[code] = r;
        if (code === "KeyF" || code === "KeyJ") el.classList.add("bump");
        rowEl.appendChild(el);
        charMap[ch] = { code, shift: false };
        if (isLetter) charMap[ch.toUpperCase()] = { code, shift: true };
      });
      if (right) rowEl.appendChild(makeKey(right[0], right[1], right[2], "mod " + right[3]));
      els.kb.appendChild(rowEl);
    });
    const spaceRow = document.createElement("div");
    spaceRow.className = "ls-kb-row";
    spaceRow.appendChild(makeKey("Space", "", "T", "space"));
    els.kb.appendChild(spaceRow);
    charMap[" "] = { code: "Space", shift: false };
    if (layoutOf(lang) === "ru") charMap[","] = { code: "Slash", shift: true };
  }

  /* Klaviatura ustida yotgan ikki qo'l. Barmoq uchlari asosiy qatorda (A S D F / J K L ;),
     bosh barmoqlar probelda. Faol barmoq rangga kiradi va kerakli tugmaga cho'ziladi. */
  const HOME = { LP: "KeyA", LR: "KeyS", LM: "KeyD", LI: "KeyF", RI: "KeyJ", RM: "KeyK", RR: "KeyL", RP: "Semicolon" };
  const HANDS = {
    L: { fingers: ["LP", "LR", "LM", "LI"], out: -1 },
    R: { fingers: ["RP", "RR", "RM", "RI"], out: 1 },
  };
  // Barmoq kengligi (tugma kengligiga nisbatan) va bo'g'imning balandligi (tugma balandligiga nisbatan)
  const SHAPE = { P: [0.7, 2.2], R: [0.78, 2.5], M: [0.8, 2.6], I: [0.8, 2.5] };
  let geo = null;
  let reach = {}; // barmoq -> cho'zilishi kerak bo'lgan tugma kodi

  function keyCenter(code, box) {
    const el = keyEls[code];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width, h: r.height };
  }

  function layoutHands() {
    const wrap = els.kb.parentElement;
    if (!wrap.offsetWidth || !keyEls.KeyF) return;
    const box = wrap.getBoundingClientRect();
    const f = keyCenter("KeyF", box);
    geo = { box, kw: f.w, kh: f.h, W: wrap.clientWidth, H: wrap.clientHeight, space: keyCenter("Space", box), home: {} };
    Object.keys(HOME).forEach((fg) => (geo.home[fg] = keyCenter(HOME[fg], box)));
    els.hands.setAttribute("viewBox", `0 0 ${geo.W} ${geo.H}`);
    drawHands();
  }

  const pt = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

  // Uchi yumaloq, asosi ochiq "naycha": to'ldirilganda yopiladi, chiziq esa asosda chizilmaydi
  function capsule(tip, base, wt, wb) {
    const len = Math.hypot(base.x - tip.x, base.y - tip.y) || 1;
    const nx = -(base.y - tip.y) / len;
    const ny = (base.x - tip.x) / len;
    const r = wt / 2;
    const a = { x: tip.x + nx * r, y: tip.y + ny * r };
    const b = { x: tip.x - nx * r, y: tip.y - ny * r };
    const bl = { x: base.x + (nx * wb) / 2, y: base.y + (ny * wb) / 2 };
    const br = { x: base.x - (nx * wb) / 2, y: base.y - (ny * wb) / 2 };
    return `M${pt(bl)} L${pt(a)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(b)} L${pt(br)}`;
  }

  function drawHands() {
    if (!geo) return;
    const { kw, kh, H, space } = geo;
    const box = els.kb.parentElement.getBoundingClientRect();
    let svg = "";
    Object.keys(HANDS).forEach((side) => {
      const hand = HANDS[side];
      const s = hand.out;
      const homes = hand.fingers.map((fg) => geo.home[fg]);
      const cx = homes.reduce((sum, p) => sum + p.x, 0) / homes.length;
      const baseY = homes[0].y + kh * 2.7;
      const parts = hand.fingers.map((fg) => {
        const [wf, lf] = SHAPE[fg[1]];
        const home = geo.home[fg];
        const base = { x: cx + (home.x - cx) * 0.9, y: home.y + kh * lf };
        const target = reach[fg] && keyCenter(reach[fg], box);
        const tip = target ? { x: target.x, y: target.y + kh * 0.05 } : { x: home.x, y: home.y - kh * 0.05 };
        return { fg, tip, base, wt: kw * wf, wb: kw * wf * 1.12 };
      });
      const pinky = parts[0];
      const index = parts[3];
      const pinkyOuter = { x: pinky.base.x + (s * pinky.wb) / 2, y: pinky.base.y };
      const indexInner = { x: index.base.x - (s * index.wb) / 2, y: index.base.y };
      const thumbBase = { x: index.base.x - s * kw * 0.55, y: baseY + kh * 0.7 };
      const thumbTip = { x: space.x + s * space.w * 0.2, y: space.y + kh * 0.1 };
      const wristOuter = { x: pinkyOuter.x - s * kw * 0.1, y: H + 4 };
      const wristInner = { x: thumbBase.x + s * kw * 0.2, y: H + 4 };

      const thumbFg = reach.T === side;
      svg += `<path class="fg${thumbFg ? " on" : ""}" style="--fc:${FINGER_COLORS.T}" d="${capsule(
        thumbTip,
        thumbBase,
        kw * 0.82,
        kw * 1.05
      )}"/>`;
      // Kaft: to'ldirilgan shakl va faqat tashqi chiziqlar
      const topEdge = parts.map((p) => pt(p.base)).join(" L");
      svg += `<path class="palm" d="M${pt(pinkyOuter)} Q${pt({ x: pinkyOuter.x + s * kw * 0.25, y: (pinkyOuter.y + H) / 2 })} ${pt(
        wristOuter
      )} L${pt(wristInner)} Q${pt({ x: wristInner.x, y: thumbBase.y + kh * 0.4 })} ${pt(thumbBase)} L${pt(indexInner)} L${topEdge} Z"/>`;
      svg += `<path class="edge" d="M${pt(pinkyOuter)} Q${pt({ x: pinkyOuter.x + s * kw * 0.25, y: (pinkyOuter.y + H) / 2 })} ${pt(
        wristOuter
      )} M${pt(wristInner)} Q${pt({ x: wristInner.x, y: thumbBase.y + kh * 0.4 })} ${pt({
        x: thumbBase.x - s * kw * 0.1,
        y: thumbBase.y + kh * 0.3,
      })}"/>`;
      parts.forEach((p) => {
        svg += `<path class="fg${reach[p.fg] !== undefined ? " on" : ""}" style="--fc:${FINGER_COLORS[p.fg]}" d="${capsule(
          p.tip,
          p.base,
          p.wt,
          p.wb
        )}"/>`;
      });
    });
    els.hands.innerHTML = svg;
  }

  let litKeys = [];
  function highlightNext(ch) {
    litKeys.forEach((el) => el.classList.remove("next"));
    litKeys = [];
    reach = {};
    els.finger.textContent = "";
    if (ch === undefined) {
      drawHands();
      return;
    }

    const info = charMap[ch] || charMap[ch.toLowerCase()];
    if (!info) {
      drawHands();
      return;
    }
    const press = [info.code];
    if (info.shift) {
      // Shift — tugmani bosayotgan qo'lga qarama-qarshi qo'l bilan bosiladi
      press.push(keyFinger[info.code][0] === "L" ? "ShiftRight" : "ShiftLeft");
    }
    const fingers = press.map((code) => keyFinger[code]);
    press.forEach((code, i) => {
      const fg = fingers[i];
      if (fg === "T") reach.T = "R";
      else reach[fg] = HOME[fg] === code ? null : code;
      if (keyEls[code]) {
        keyEls[code].classList.add("next");
        litKeys.push(keyEls[code]);
      }
    });
    drawHands();
    els.finger.innerHTML = fingers
      .map((f) => `<span style="--fc:${FINGER_COLORS[f]}">${TZ.escapeHtml(t("ls_f_" + f))}</span>`)
      .join(" + ");
  }

  function flashKey(code, cls) {
    const el = keyEls[code];
    if (!el) return;
    el.classList.remove("press", "wrong");
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 180);
  }

  /* ---------- Holat va progress ---------- */
  const GUEST_KEY = "tz_lessons_v2";
  const LANG_KEY = "tz_lesson_lang";
  const APOSTROPHES = "ʻʼ’‘`´";

  let lang = "uz";
  let course = null; // API'dan kelgan kurrikulum
  let progress = {}; // n -> { completed, stars, best_wpm, best_accuracy }
  let authed = false;
  let current = null; // joriy dars obyekti
  let run = null; // joriy urinish holati
  let lastResult = null;
  let liveTimer = null;

  function loadGuest() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}")[lang] || {};
    } catch (e) {
      return {};
    }
    // Eski natijalarni hozirgi qoida bo'yicha qayta baholaymiz (dars tezlik maqsadiga yetganda tugallanadi)
    Object.keys(saved).forEach((n) => {
      const lesson = course.lessons[n];
      const p = saved[n];
      if (!lesson || !p || !lesson.target) return;
      p.stars = starsFor(lesson, p.best_wpm || 0, p.best_accuracy || 0);
      p.completed = p.stars > 0;
    });
    return saved;
  }

  function saveGuest() {
    try {
      const all = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
      all[lang] = progress;
      localStorage.setItem(GUEST_KEY, JSON.stringify(all));
    } catch (e) {
      /* saqlab bo'lmasa ham davom etamiz */
    }
  }

  // Hamma darslar ochiq: istalganini mashq qilish mumkin, tugallanishi esa natijaga bog'liq
  const isUnlocked = () => true;
  const lessonCount = () => course.lessons.length;

  function firstOpenLesson() {
    for (let n = 0; n < lessonCount(); n++) {
      if (!progress[n] || !progress[n].completed) return n;
    }
    return lessonCount() - 1;
  }

  // Serverdagi lessons.stars_for bilan bir xil qoida
  function starsFor(lesson, wpm, acc) {
    const target = lesson.target;
    if (acc < lesson.min_accuracy) return 0;
    if (lesson.require_speed) {
      if (wpm < target) return 0;
      if (wpm >= target + 10 && acc >= 98) return 3;
      if (wpm >= target + 5 && acc >= 95) return 2;
      return 1;
    }
    if (wpm >= target + 5 && acc >= 97) return 3;
    if (wpm >= target && acc >= 92) return 2;
    return 1;
  }

  /* Bosqich nomi tugmalarning qatori va barmoqlaridan tuziladi:
     "Asosiy qator: ko'rsatkich barmoqlar" */
  const FINGER_ORDER = ["I", "M", "R", "P"];
  // Hamma harflar o'rganilgandan keyingi tezlik bosqichlari: "+30" — maqsad 30 so'z/daq
  const isSpeedUnit = (keys) => keys.charAt(0) === "+";
  // Maslahat bosqichlari: "#3" — tez yozish haqidagi 3-mavzu (nomi serverdan keladi)
  const isTipUnit = (keys) => keys.charAt(0) === "#";
  function unitName(u) {
    const keys = course.units[u];
    if (keys === "*") return t("ls_final");
    if (isTipUnit(keys)) return t("ls_tip_unit", { title: (course.tip_titles || [])[Number(keys.slice(1)) - 1] || "" });
    if (isSpeedUnit(keys)) return t("ls_speed_unit", { wpm: keys.slice(1) });
    const rows = new Set();
    const kinds = new Set();
    keys.split("").forEach((k) => {
      const info = charMap[k];
      if (!info) return;
      rows.add(keyRow[info.code]);
      kinds.add(keyFinger[info.code][1]);
    });
    const rowText = [...rows].sort().map((r) => t("ls_row_" + r)).join(" + ");
    const fingers = FINGER_ORDER.filter((f) => kinds.has(f)).map((f) => t("ls_fk_" + f));
    const fingerText = fingers.length > 1 ? fingers.slice(0, -1).join(", ") + " " + t("ls_and") + " " + fingers.slice(-1) : fingers[0];
    return t("ls_unit_name", { rows: rowText, fingers: fingerText });
  }

  // Bosqichdagi yozish darslari bo'yicha o'rtacha eng yaxshi tezlik va aniqlik
  function unitStats(u) {
    const done = course.lessons.filter(
      (l) => l.unit === u && l.kind !== "intro" && l.kind !== "game" && progress[l.n] && progress[l.n].completed
    );
    if (!done.length) return null;
    const avg = (key) => done.reduce((sum, l) => sum + (progress[l.n][key] || 0), 0) / done.length;
    return { wpm: Math.round(avg("best_wpm")), acc: Math.round(avg("best_accuracy")) };
  }

  function starsHtml(n, total) {
    let out = "";
    for (let i = 0; i < (total || 3); i++) out += `<i class="${i < n ? "on" : ""}">★</i>`;
    return out;
  }

  /* ---------- Yo'l xaritasi ---------- */
  const kbdHtml = (keys) =>
    keys
      .split("")
      .map((k) => `<kbd>${TZ.escapeHtml(k.toUpperCase())}</kbd>`)
      .join("");

  /* Yo'l xaritasi kartalari: chiziqli ikonka, ostida dars nomi */
  const svg = (body) =>
    `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const ICONS = {
    intro: svg('<rect x="8" y="12" width="40" height="30" rx="4"/><path d="M20 50h16M28 42v8"/><circle cx="46" cy="42" r="10" class="ac"/><path d="M43 37.5v9l7-4.5z" class="ac"/>'),
    mix: svg('<path d="M10 20h10c8 0 12 24 22 24h10"/><path d="M10 44h10c8 0 12-24 22-24h10"/><path d="M47 14l6 6-6 6M47 38l6 6-6 6" class="ac"/>'),
    words: svg('<rect x="8" y="16" width="48" height="32" rx="6"/><path d="M16 28h10M30 28h18M16 37h20M40 37h8" class="ac"/>'),
    sentences: svg('<path d="M16 8h24l10 10v38H16z"/><path d="M40 8v10h10"/><path d="M22 28h22M22 35h22M22 42h14" class="ac"/>'),
    review: svg('<circle cx="27" cy="27" r="15"/><path d="M38 38l14 14" class="ac"/><path d="M21 27l4 4 8-8" class="ac"/>'),
    caps: svg('<path d="M8 48l12-32 12 32M12 38h16"/><path d="M48 32a7 7 0 1 0 0 12 7 7 0 0 0 0-12zM55 30v18" class="ac"/>'),
    punct: svg('<circle cx="16" cy="44" r="3" class="ac"/><path d="M30 42c0 4-2 7-5 9" class="ac"/><path d="M44 14v22" /><circle cx="44" cy="46" r="3"/>'),
    fastwords: svg('<path d="M30 10L14 36h14l-4 18 22-28H32l6-16z" class="ac"/><path d="M6 22h6M4 32h6M6 42h6"/>'),
    text: svg('<rect x="10" y="10" width="44" height="44" rx="6"/><path d="M18 22h28M18 30h28M18 38h28M18 46h16" class="ac"/>'),
    tip: svg('<path d="M22 40c-5-4-8-9-8-15a18 18 0 0 1 36 0c0 6-3 11-8 15v6H22z"/><path d="M24 52h16M27 58h10" class="ac"/><path d="M32 46V32l-5-5M32 32l5-5" class="ac"/>'),
    test: svg('<circle cx="32" cy="36" r="20"/><path d="M32 36l9-10" class="ac"/><path d="M26 10h12M32 10v6"/><path d="M18 36h3M43 36h3M32 22v3" class="ac"/>'),
    final: svg('<circle cx="32" cy="36" r="18"/><path d="M26 10h12M32 10v8M46 20l4-4"/><path d="M32 36l7-8" class="ac"/>'),
    balloon: svg('<path d="M32 8c-11 0-18 8-18 18 0 12 10 20 18 24 8-4 18-12 18-24 0-10-7-18-18-18z"/><path d="M29 50l3 4 3-4M32 54c-3 4 2 6-1 10" class="ac"/><path d="M24 20c2-4 5-5 8-5"/>'),
    car: svg('<path d="M6 40v-8l8-2 6-10h20l8 10 8 2v8z"/><circle cx="18" cy="42" r="6" class="ac"/><circle cx="46" cy="42" r="6" class="ac"/><path d="M22 30h22"/>'),
  };

  function cardIcon(l) {
    if (l.kind === "key" || l.kind === "pair") {
      const caps = l.keys
        .split("")
        .map((k) => `<b>${TZ.escapeHtml(k.toUpperCase())}</b>`)
        .join("");
      return `<span class="ls-card-keys">${caps}</span>`;
    }
    if (l.kind === "game") return ICONS[gameTheme(l)];
    return ICONS[l.kind] || ICONS.words;
  }

  function cardLabel(l) {
    const up = (k) => k.toUpperCase();
    if (l.kind === "key") return t("ls_card_key", { k: up(l.keys) });
    if (l.kind === "pair") return t("ls_card_pair", { a: up(l.keys[0]), b: up(l.keys.slice(1)) });
    if (l.kind === "game") return t("ls_card_" + gameTheme(l));
    return t("ls_kind_" + l.kind);
  }

  const LOCK_SVG =
    '<svg class="ls-card-lock" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';

  function unitGoal(lessons) {
    const typing = lessons.filter((l) => l.target > 0);
    if (!typing.length) return "";
    const lo = Math.min(...typing.map((l) => l.target));
    const hi = Math.max(...typing.map((l) => l.target));
    return t("ls_unit_goal_speed", { wpm: lo === hi ? lo : `${lo}–${hi}`, acc: typing[0].min_accuracy });
  }

  function renderMap() {
    if (!course) return;
    let totalStars = 0;
    let html = "";
    const next = firstOpenLesson();
    const allDoneMap = course.lessons.every((l) => progress[l.n] && progress[l.n].completed);
    course.units.forEach((keys, u) => {
      const lessons = course.lessons.filter((l) => l.unit === u);
      const unitDone = lessons.every((l) => progress[l.n] && progress[l.n].completed);
      const active = current && current.unit === u;
      const stats = unitStats(u);
      html += `<li class="ls-unit${unitDone ? " done" : ""}${active ? " active" : ""}">`;
      html += `<div class="ls-unit-head"><div class="ls-unit-info"><h3 class="ls-unit-name">${TZ.escapeHtml(
        t("ls_unit", { n: u + 1 })
      )}${unitDone ? ' <span class="ls-unit-check">✓</span>' : ""}</h3>`;
      html += `<p class="ls-unit-sub">${TZ.escapeHtml(unitName(u))}${keys === "*" || isSpeedUnit(keys) || isTipUnit(keys) ? "" : " " + kbdHtml(keys)}</p>`;
      html += `<p class="ls-unit-goal">${TZ.escapeHtml(unitGoal(lessons))} · ${TZ.escapeHtml(
        t("ls_unit_count", { n: lessons.length })
      )}</p></div>`;
      if (stats) {
        html += `<div class="ls-unit-stats">⚡ <b>${stats.wpm}</b> ${TZ.escapeHtml(t("wpm_unit"))}<br>🎯 <b>${stats.acc}%</b></div>`;
      }
      html += '</div><div class="ls-steps">';
      lessons.forEach((l) => {
        const p = progress[l.n] || {};
        totalStars += p.stars || 0;
        const open = isUnlocked(l.n);
        let corner = "";
        if (!open) corner = LOCK_SVG;
        else if (!p.completed && p.attempts && l.target > 0)
          corner = `<span class="ls-card-try" title="${TZ.escapeHtml(t("ls_card_try_title"))}">⚡ ${Math.round(p.best_wpm || 0)}/${l.target}</span>`;
        else if (p.completed) corner = l.kind === "intro" ? '<span class="ls-card-ok">✓</span>' : `<span class="ls-step-stars">${starsHtml(p.stars || 0)}</span>`;
        const cls = [
          "ls-step",
          "k-" + l.kind,
          p.completed ? "done" : "",
          open ? "" : "locked",
          current && current.n === l.n ? "active" : "",
        ].join(" ");
        const num = String(l.n + 1).padStart(2, "0");
        const label = cardLabel(l);
        html += `<button type="button" class="${cls}" data-n="${l.n}" ${open ? "" : "disabled"} title="${TZ.escapeHtml(
          open ? label : t("ls_locked")
        )}"><span class="ls-card-top"><span class="ls-step-num">${num}</span>${corner}</span><span class="ls-card-icon">${cardIcon(
          l
        )}</span><span class="ls-step-name">${TZ.escapeHtml(label)}</span>${
          l.n === next && !allDoneMap ? `<span class="ls-card-here">${TZ.escapeHtml(t("ls_here"))}</span>` : ""
        }</button>`;
      });
      html += "</div></li>";
    });
    els.units.innerHTML = html;
    const max = course.lessons.filter((l) => l.kind !== "intro").length * 3;
    els.total.innerHTML = `${totalStars} / ${max} <b>★</b>`;
    els.overall.style.width = (totalStars / max) * 100 + "%";
    els.guest.classList.toggle("hidden", authed);
    els.guest.textContent = t("ls_guest");
    const doneCount = course.lessons.filter((l) => progress[l.n] && progress[l.n].completed).length;
    els.done.textContent = t("ls_done_count", { done: doneCount, total: lessonCount(), units: course.units.length });
    const allDone = doneCount >= lessonCount();
    els.cont.textContent = allDone ? t("ls_all_done") : t(doneCount ? "ls_continue" : "ls_start", { n: next + 1 });
    const nextBtn = els.units.querySelector(`.ls-step[data-n="${next}"]`);
    if (nextBtn && !allDone) nextBtn.classList.add("next-up");
  }

  function lessonTitleText(l) {
    const keys = l.keys ? " " + l.keys.toUpperCase().split("").join(" ") : "";
    return t("ls_kind_" + l.kind) + keys;
  }

  els.units.addEventListener("click", (e) => {
    const btn = e.target.closest(".ls-step");
    if (!btn || btn.disabled) return;
    openLesson(Number(btn.dataset.n));
  });

  /* ---------- Dars ---------- */
  function renderHeader() {
    if (!current) return;
    els.crumb.textContent =
      t("ls_unit", { n: current.unit + 1 }) +
      " · " +
      unitName(current.unit) +
      " · " +
      t("ls_lesson_n", { n: current.n + 1, total: lessonCount() });
    let title = `<span class="ls-title-num">${TZ.escapeHtml(t("ls_lesson_num", { n: current.n + 1 }))}</span> <span>${TZ.escapeHtml(t("ls_kind_" + current.kind))}</span>`;
    if (current.keys) title += " " + kbdHtml(current.keys);
    if (current.kind === "mix") title += ` <span class="muted">${TZ.escapeHtml(t("ls_with_previous"))}</span>`;
    els.title.innerHTML = title;
    if (current.kind === "intro") {
      els.goal.innerHTML = `<span>${TZ.escapeHtml(t("ls_intro_goal"))}</span>`;
    } else if (current.kind === "game") {
      els.goal.innerHTML =
        `<span>${TZ.escapeHtml(t("ls_goal"))}</span>` +
        TZ.escapeHtml(t("ls_game_goal", { pass: current.game.pass, total: current.game.items }));
    } else {
      els.goal.innerHTML =
        `<span>${TZ.escapeHtml(t("ls_goal"))}</span>` +
        (current.require_speed
          ? `<b>${current.target}</b> ${TZ.escapeHtml(t("wpm_unit"))} · <b>${current.min_accuracy}%</b>`
          : TZ.escapeHtml(t("ls_goal_learn", { acc: current.min_accuracy, target: current.target })));
    }
  }

  function setLabel(el, key) {
    el.dataset.i18n = key;
    el.textContent = t(key);
  }

  function renderText() {
    // So'zlar bo'linmasligi uchun har bir so'z (va undan keyingi bo'sh joy) alohida blokda
    const text = run.text;
    let html = '<span class="w">';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      let cls = i < run.idx ? "ok" : i === run.idx ? "cur" : "";
      if (ch === " ") cls += " sp";
      html += `<span class="${cls}">${TZ.escapeHtml(ch)}</span>`;
      if (ch === " " && i < text.length - 1) html += '</span><span class="w">';
    }
    els.text.innerHTML = html + "</span>";
    els.text.classList.toggle("tiles", Boolean(current && current.tiles));
    run.spans = Array.from(els.text.querySelectorAll(".w > span"));
    measureRows();
    followLine();
  }

  /* Matndan faqat 2 qator ko'rinadi: joriy qator tepada, keyingisi ostida.
     Qator tugagach oyna keyingi qatorga suriladi. */
  let rowTops = [];
  function measureRows() {
    els.text.style.height = "";
    els.text.scrollTop = 0;
    const words = Array.from(els.text.querySelectorAll(".w"));
    const tops = [...new Set(words.map((w) => w.offsetTop))].sort((a, b) => a - b);
    rowTops = tops;
    if (tops.length > 2) {
      const step = tops[1] - tops[0];
      els.text.style.height = Math.ceil(step * 2) + "px";
    }
  }

  function followLine() {
    if (!run || !run.spans || rowTops.length <= 2) return;
    const span = run.spans[Math.min(run.idx, run.spans.length - 1)];
    const word = span && span.parentElement;
    if (!word) return;
    const row = Math.max(0, Math.min(rowTops.indexOf(word.offsetTop), rowTops.length - 2));
    const top = rowTops[row] - rowTops[0];
    if (Math.abs(els.text.scrollTop - top) > 1) els.text.scrollTo({ top, behavior: "smooth" });
  }

  /* Dars butun ekranga sig'ishi uchun klaviaturani (--ku) kichraytiramiz */
  function fitScreen() {
    if (els.lessonView.classList.contains("hidden")) return;
    const wrap = els.kb.parentElement;
    wrap.style.setProperty("--ku", "1px");
    // Ikki marta: birinchi taxmindan keyin qolgan ortiqcha joyni ham olib tashlaymiz
    let scale = 1;
    for (let pass = 0; pass < 3; pass++) {
      // Kontentning (main) haqiqiy pastki cheti bo'yicha o'lchaymiz
      const main = document.querySelector("main");
      const over = main.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
      if (over <= 0 || scale <= 0.6) break;
      const h = wrap.offsetHeight;
      scale = Math.max(0.6, scale * ((h - over - 4) / h));
      wrap.style.setProperty("--ku", scale.toFixed(3) + "px");
    }
    layoutHands();
    if (run && run.spans) {
      measureRows();
      followLine();
    }
  }

  function updateChar(i) {
    const span = run.spans[i];
    if (!span) return;
    let cls = i < run.idx ? "ok" : i === run.idx ? "cur" : "";
    if (run.missed.has(i)) cls += " miss";
    if (run.text[i] === " ") cls += " sp";
    span.className = cls;
  }

  function metrics() {
    const seconds = run.started ? Math.max((performance.now() - run.started) / 1000, 0.5) : 0;
    const wpm = seconds ? Math.round((run.idx / 5 / (seconds / 60)) * 10) / 10 : 0;
    const typed = run.idx + run.errors;
    const acc = typed ? Math.round((run.idx * 1000) / typed) / 10 : 100;
    return { seconds, wpm, acc };
  }

  function updateHud() {
    const m = metrics();
    els.wpm.textContent = Math.round(m.wpm);
    els.wpm.classList.toggle("good", run.started && m.wpm >= current.target);
    els.acc.textContent = Math.round(m.acc) + "%";
    els.acc.classList.toggle("bad", m.acc < current.min_accuracy);
    els.err.textContent = run.errors;
    els.bar.style.width = (run.idx / run.text.length) * 100 + "%";
  }

  function setHash(hash) {
    if (location.hash !== hash) history.pushState(null, "", hash || location.pathname + location.search);
  }

  function showMap(push) {
    stopModes();
    hideResult();
    run = null;
    els.input.blur();
    els.lessonView.classList.add("hidden");
    document.body.classList.remove("ls-in-lesson");
    els.mapView.classList.remove("hidden");
    if (push !== false) setHash("");
    renderMap();
    window.scrollTo({ top: 0 });
    TZ.setActivity({ lang, state: "map" });
  }

  // Admin paneli uchun: foydalanuvchi qaysi darsda va nima qilmoqda
  function reportLesson(state, extra) {
    if (!current) return;
    TZ.setActivity({
      lang,
      n: current.n + 1,
      unit: current.unit + 1,
      kind: current.kind,
      keys: current.keys || "",
      state,
      ...extra,
    });
  }

  // Manzil: #uz-12 — o'zbekcha 12-dars
  function route() {
    const m = location.hash.match(/^#(uz|ru|en)-(\d+)$/);
    if (!m) return showMap(false);
    if (m[1] !== lang) return selectLang(m[1], true);
    const n = Number(m[2]) - 1;
    if (!course || !course.lessons[n] || !isUnlocked(n)) return showMap(false);
    openLesson(n, false);
  }

  window.addEventListener("popstate", route);
  els.back.addEventListener("click", () => showMap());
  els.cont.addEventListener("click", () => openLesson(firstOpenLesson()));

  async function openLesson(n, push) {
    if (!course || !isUnlocked(n)) return;
    const wasHidden = els.lessonView.classList.contains("hidden");
    els.mapView.classList.add("hidden");
    els.lessonView.classList.remove("hidden");
    document.body.classList.add("ls-in-lesson");
    if (push !== false) setHash(`#${lang}-${n + 1}`);
    if (wasHidden) {
      layoutHands();
      window.scrollTo({ top: 0 });
    }
    current = course.lessons[n];
    reportLesson(current.kind === "intro" ? "intro" : current.kind === "game" ? "game" : "typing");
    renderHeader();
    renderMap();
    hideResult();
    stopModes();
    if (current.kind === "intro") {
      startIntro(current);
      requestAnimationFrame(fitScreen);
      return;
    }
    els.text.innerHTML = '<span class="muted">…</span>';
    let text;
    try {
      const data = await TZ.api(`/api/lessons/text/?lang=${lang}&n=${n}`);
      text = data.text;
    } catch (e) {
      els.text.textContent = e.message;
      return;
    }
    if (!current || current.n !== n) return; // foydalanuvchi boshqa darsga o'tib ketdi
    if (current.kind === "game") startGame(text.split(" "));
    else startRun(text);
    requestAnimationFrame(fitScreen);
  }

  function startRun(text) {
    clearInterval(liveTimer);
    setLabel(els.l1, "stat_speed");
    setLabel(els.l2, "stat_accuracy");
    run = { text, idx: 0, errors: 0, missed: new Set(), started: 0, done: false, spans: [] };
    renderText();
    updateHud();
    els.hint.textContent = t("ls_press_start");
    els.hint.classList.remove("hidden");
    els.warn.classList.add("hidden");
    highlightNext(text[0]);
    focusInput();
  }

  function focusInput() {
    if ((!run || run.done) && (!game || game.done)) return;
    els.input.focus({ preventScroll: true });
  }

  function matches(typed, expected) {
    if (typed === expected) return true;
    return expected === "'" && APOSTROPHES.includes(typed);
  }

  function wrongScript(ch) {
    return lang === "ru" ? /[a-z]/i.test(ch) : /[а-яё]/i.test(ch);
  }

  function showWarn(message) {
    els.warn.textContent = message;
    els.warn.classList.remove("hidden");
    clearTimeout(showWarn.timer);
    showWarn.timer = setTimeout(() => els.warn.classList.add("hidden"), 3500);
  }

  function handleChar(ch) {
    if (!run || run.done) return;
    if (ch === "\n" || ch === "\r") return;
    const expected = run.text[run.idx];

    if (!matches(ch, expected) && wrongScript(ch)) {
      showWarn(t("ls_wrong_layout", { layout: lang === "ru" ? "RU (ЙЦУКЕН)" : lang === "uz" ? "UZ / EN (QWERTY)" : "EN (QWERTY)" }));
      return;
    }

    if (!run.started) {
      run.started = performance.now();
      els.hint.classList.add("hidden");
      liveTimer = setInterval(updateHud, 250);
    }

    if (matches(ch, expected)) {
      run.idx += 1;
      updateChar(run.idx - 1);
      updateChar(run.idx);
      followLine();
      if (run.idx >= run.text.length) {
        finish();
        return;
      }
      highlightNext(run.text[run.idx]);
    } else {
      run.errors += 1;
      run.missed.add(run.idx);
      updateChar(run.idx);
      const span = run.spans[run.idx];
      if (span) {
        span.classList.remove("shake");
        void span.offsetWidth;
        span.classList.add("shake");
      }
      const info = charMap[ch] || charMap[ch.toLowerCase()];
      if (info) flashKey(info.code, "wrong");
    }
    updateHud();
  }

  els.input.addEventListener("input", () => {
    const value = els.input.value;
    els.input.value = "";
    for (const ch of value) {
      if (game) gameChar(ch);
      else handleChar(ch);
    }
  });

  els.input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      showMap();
      return;
    }
    if (e.key === "Enter" && !els.result.classList.contains("hidden")) {
      e.preventDefault();
      continueAfterResult();
      return;
    }
    if (e.key === "Tab" || e.key === "Enter") e.preventDefault();
    if (e.getModifierState && e.getModifierState("CapsLock") && /^Key/.test(e.code)) {
      showWarn(t("ls_capslock"));
    }
    if (keyEls[e.code]) flashKey(e.code, "press");
  });

  els.input.addEventListener("focus", () => {
    els.stage.classList.add("focused");
    els.focus.classList.add("hidden");
  });
  els.input.addEventListener("blur", () => {
    els.stage.classList.remove("focused");
    if ((run && !run.done) || (game && !game.done)) els.focus.classList.remove("hidden");
  });
  els.stage.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    focusInput();
  });

  /* ---------- Natija ---------- */
  // Natijani serverga (yoki mehmon uchun brauzerga) yozadi. local — brauzerda hisoblangan natija.
  async function saveResult(lesson, body, local) {
    let out = { ...local, newBadges: [] };
    if (authed) {
      try {
        const res = await TZ.api("/api/lessons/progress/", { method: "POST", body: { lang, n: lesson.n, ...body } });
        out = { ...out, stars: res.stars, passed: res.passed, newBadges: res.new_badges || [] };
        if (lesson.kind !== "game" && lesson.kind !== "intro") out = { ...out, wpm: res.wpm, acc: res.accuracy };
        progress[lesson.n] = res.progress;
      } catch (e) {
        TZ.toast(e.message, "error");
      }
    } else {
      const prev = progress[lesson.n] || { completed: false, stars: 0, best_wpm: 0, best_accuracy: 0, attempts: 0 };
      progress[lesson.n] = {
        completed: prev.completed || out.passed,
        stars: Math.max(prev.stars, out.stars),
        best_wpm: Math.max(prev.best_wpm, out.wpm || 0),
        best_accuracy: Math.max(prev.best_accuracy, out.acc || 0),
        attempts: prev.attempts + 1,
      };
      saveGuest();
    }
    return out;
  }

  function celebrate(r) {
    reportLesson("result", { passed: Boolean(r.passed), stars: r.stars || 0, wpm: Math.round(r.wpm || 0) });
    renderResult();
    renderMap();
    if (r.kind === "intro") {
      Sound.play("go");
    } else if (r.passed) {
      Sound.play("finish");
      FX.confetti({ count: 40 + r.stars * 40 });
    } else {
      Sound.play("lose");
    }
    if (r.newBadges && r.newBadges.length) TZ.announceBadges(r.newBadges);
  }

  async function finish() {
    run.done = true;
    clearInterval(liveTimer);
    const m = metrics();
    updateHud();
    highlightNext(undefined);
    els.input.blur();

    const lesson = current;
    const stars = starsFor(lesson, m.wpm, m.acc);
    const r = await saveResult(
      lesson,
      { chars: run.text.length, errors: run.errors, seconds: Math.round(m.seconds * 100) / 100 },
      { stars, passed: stars > 0, wpm: m.wpm, acc: m.acc }
    );
    lastResult = { n: lesson.n, kind: lesson.kind, seconds: m.seconds, target: lesson.target, ...r };
    celebrate(lastResult);
  }

  /* ---------- Ko'rsatma (animatsiyali "video") ---------- */
  let intro = null;

  function introSteps(lesson) {
    const steps = [];
    const unitKeys = course.units[lesson.unit];
    if (lesson.unit === 0) steps.push({ type: "home" });
    if (unitKeys === "*") {
      const sample = layoutOf(lang) === "ru" ? "Д" : "A";
      steps.push({ type: "shift", ch: sample });
    } else {
      lesson.keys.split("").forEach((k) => steps.push({ type: "key", ch: k }));
    }
    steps.push({ type: "go" });
    return steps;
  }

  function startIntro(lesson) {
    setLabel(els.l1, "stat_speed");
    setLabel(els.l2, "stat_accuracy");
    els.hint.classList.add("hidden");
    els.warn.classList.add("hidden");
    run = null;
    const steps = introSteps(lesson);
    const STEP_MS = { home: 4200, key: 4200, shift: 5200, go: 2200 };
    const total = steps.reduce((sum, st) => sum + STEP_MS[st.type], 0);
    intro = { steps, timers: [], startedAt: performance.now(), total, n: lesson.n };
    els.text.classList.remove("tiles");
    els.text.innerHTML =
      '<div class="ls-intro"><span class="ls-intro-tag">▶ ' +
      TZ.escapeHtml(t("ls_kind_intro")) +
      '</span><div id="lsIntroKey" class="ls-intro-key"></div><p id="lsIntroCap" class="ls-intro-cap"></p>' +
      '<div class="ls-intro-bar"><i id="lsIntroBar"></i></div></div>';
    let at = 0;
    steps.forEach((st) => {
      intro.timers.push(setTimeout(() => playStep(st), at));
      at += STEP_MS[st.type];
    });
    intro.timers.push(setTimeout(endIntro, at));
    const bar = $("lsIntroBar");
    const tick = () => {
      if (!intro) return;
      const p = Math.min(1, (performance.now() - intro.startedAt) / intro.total);
      bar.style.width = p * 100 + "%";
      els.bar.style.width = p * 100 + "%";
      if (p < 1) intro.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  function fingerName(ch) {
    const info = charMap[ch] || charMap[ch.toLowerCase()];
    return info ? t("ls_f_" + keyFinger[info.code]) : "";
  }

  function playStep(st) {
    if (!intro) return;
    const keyEl = $("lsIntroKey");
    const cap = $("lsIntroCap");
    if (st.type === "home") {
      highlightNext(undefined);
      Object.values(HOME).forEach((code) => {
        keyEls[code].classList.add("next");
        litKeys.push(keyEls[code]);
      });
      keyEl.textContent = layoutOf(lang) === "ru" ? "ФЫВА  ОЛДЖ" : "ASDF  JKL;";
      keyEl.classList.add("wide");
      cap.textContent = t(layoutOf(lang) === "ru" ? "ls_intro_home_ru" : "ls_intro_home");
      return;
    }
    keyEl.classList.remove("wide");
    if (st.type === "go") {
      highlightNext(undefined);
      keyEl.textContent = "✓";
      cap.textContent = t("ls_intro_go");
      return;
    }
    highlightNext(st.ch);
    keyEl.textContent = st.ch.toUpperCase();
    cap.textContent =
      st.type === "shift"
        ? t("ls_intro_shift", { key: st.ch })
        : t("ls_intro_key", { key: st.ch.toUpperCase(), finger: fingerName(st.ch) });
    // Tugma uch marta "bosiladi"
    const info = charMap[st.ch] || charMap[st.ch.toLowerCase()];
    [1200, 2100, 3000].forEach((ms) =>
      intro.timers.push(
        setTimeout(() => {
          if (!intro || !info) return;
          flashKey(info.code, "press");
          keyEl.classList.remove("tap");
          void keyEl.offsetWidth;
          keyEl.classList.add("tap");
          Sound.play("tick");
        }, ms)
      )
    );
  }

  function stopIntro() {
    if (!intro) return;
    intro.timers.forEach(clearTimeout);
    cancelAnimationFrame(intro.raf);
    intro = null;
  }

  async function endIntro() {
    const n = intro ? intro.n : null;
    stopIntro();
    highlightNext(undefined);
    if (n === null || !current || current.n !== n) return;
    const lesson = current;
    const r = await saveResult(lesson, { watched: true }, { stars: 0, passed: true });
    lastResult = { n: lesson.n, kind: "intro", ...r, passed: true };
    celebrate(lastResult);
  }

  /* ---------- O'yin: sharlar yoki mashinalar ----------
     Sharlar pastdan osmonga ko'tariladi, mashinalar o'ngdan chapga yo'l bo'ylab yuradi.
     d.p — 0 dan 1 gacha: 1 ga yetsa, so'z qochib ketgan (o'tkazilgan) hisoblanadi. */
  let game = null;
  const BALLOON_COLORS = ["#ff4d8d", "#ffb020", "#3ee8a0", "#22d3ee", "#7c5cff", "#ff7a45", "#4f8bff", "#e14dff"];
  const CAR_COLORS = ["#ff4d6d", "#ffb020", "#22c55e", "#3b82f6", "#a855f7", "#f97316", "#06b6d4", "#e11d48"];
  const LANES = [0.3, 0.56, 0.82];

  const CAR_SVG =
    '<svg class="car-svg" viewBox="0 0 120 52" aria-hidden="true">' +
    '<path class="car-body" d="M8 34c0-6 3-9 9-10l14-2 14-12c3-2 6-3 10-3h26c5 0 9 2 12 5l10 10 9 2c4 1 6 4 6 8v6c0 2-2 4-4 4H12c-2 0-4-2-4-4z"/>' +
    '<path class="car-glass" d="M38 22l11-10c2-1 4-2 6-2h11v12z"/><path class="car-glass" d="M70 10h12c3 0 5 1 7 3l8 9H70z"/>' +
    '<rect class="car-light" x="8" y="30" width="7" height="5" rx="2"/>' +
    '<g class="wheel" transform="translate(30 44)"><g class="spin"><circle r="9"/><path d="M0-9V9M-9 0H9"/></g></g>' +
    '<g class="wheel" transform="translate(94 44)"><g class="spin"><circle r="9"/><path d="M0-9V9M-9 0H9"/></g></g></svg>';

  function gameTheme(lesson) {
    const before = course.lessons.filter((l) => l.kind === "game" && l.n < lesson.n).length;
    return before % 2 === 0 ? "balloon" : "car";
  }

  function startGame(items) {
    run = null;
    els.text.innerHTML = "";
    els.text.classList.add("hidden");
    els.hint.textContent = t("ls_game_hint");
    els.hint.classList.remove("hidden");
    const theme = gameTheme(current);
    els.game.className = "ls-game theme-" + theme;
    els.game.innerHTML =
      theme === "balloon"
        ? '<div class="sky-sun"></div><div class="sky-clouds"></div><div class="sky-clouds back"></div><div class="sky-grass"></div>'
        : '<div class="road"><i></i><i></i></div><div class="road-finish"></div>';
    els.stage.classList.add("gaming");
    setLabel(els.l1, "ls_game_caught");
    setLabel(els.l2, "ls_game_missed");
    game = {
      theme,
      items,
      total: items.length,
      spawned: 0,
      caught: 0,
      missed: 0,
      errors: 0,
      drops: [],
      lock: null,
      clock: 0,
      nextSpawn: 500,
      last: 0,
      started: 0,
      done: false,
    };
    updateGameHud();
    focusInput();
    game.raf = requestAnimationFrame(gameLoop);
  }

  function stopGame() {
    if (!game) return;
    cancelAnimationFrame(game.raf);
    game = null;
    els.game.className = "ls-game hidden";
    els.game.innerHTML = "";
    els.stage.classList.remove("gaming");
    els.text.classList.remove("hidden");
  }

  function stopModes() {
    stopIntro();
    stopGame();
    clearInterval(liveTimer);
  }

  function updateGameHud() {
    els.wpm.textContent = game.caught;
    els.wpm.classList.remove("good");
    els.acc.textContent = game.missed;
    els.acc.classList.toggle("bad", game.missed > game.total - (current.game ? current.game.pass : 16));
    els.err.textContent = game.errors;
    els.bar.style.width = ((game.caught + game.missed) / game.total) * 100 + "%";
  }

  function renderDrop(d) {
    d.wordEl.innerHTML =
      `<b>${TZ.escapeHtml(d.word.slice(0, d.typed))}</b>` + TZ.escapeHtml(d.word.slice(d.typed));
  }

  function placeDrop(d) {
    const W = els.game.clientWidth;
    const H = els.game.clientHeight;
    if (game.theme === "balloon") {
      // Pastdan yuqoriga, biroz chayqalib
      const y = H + 10 - d.p * (H + 150);
      const sway = Math.sin(d.p * 9 + d.seed) * 14;
      d.el.style.transform = `translate(calc(-50% + ${sway.toFixed(1)}px), ${y.toFixed(1)}px)`;
    } else {
      const x = W + 20 - d.p * (W + d.el.offsetWidth + 40);
      d.el.style.transform = `translate(${x.toFixed(1)}px, -50%)`;
    }
  }

  function gameLoop(ts) {
    if (!game || game.done) return;
    const dt = game.last ? Math.min(ts - game.last, 100) : 0;
    game.last = ts;
    const focused = document.activeElement === els.input;
    els.game.classList.toggle("paused", !(focused && game.started));
    if (focused && game.started) {
      game.clock += dt;
      const share = game.spawned / game.total;
      // Vaqt o'tgan sari biroz tezlashadi
      // Tezlik bosqichlarida o'yin tezroq (current.game.speed)
      const pace = (current && current.game && current.game.speed) || 1;
      const travelMs = ((game.theme === "car" ? 8200 : 7200) - 2300 * share) / pace;
      const gapMs = (2100 - 800 * share) / pace;
      if (game.spawned < game.total && game.clock >= game.nextSpawn) {
        spawnDrop();
        game.nextSpawn = game.clock + gapMs;
      }
      game.drops.slice().forEach((d) => {
        d.p += dt / travelMs;
        placeDrop(d);
        if (d.p >= 1) {
          game.missed += 1;
          removeDrop(d, "miss");
          updateGameHud();
        }
      });
      if (game.spawned >= game.total && !game.drops.length) {
        endGame();
        return;
      }
      nextGameKey();
    }
    game.raf = requestAnimationFrame(gameLoop);
  }

  function spawnDrop() {
    const word = game.items[game.spawned];
    const idx = game.spawned;
    game.spawned += 1;
    const el = document.createElement("div");
    const d = { word, typed: 0, p: 0, el, seed: Math.random() * 6 };
    if (game.theme === "balloon") {
      el.className = "ls-drop balloon";
      el.style.setProperty("--bc", BALLOON_COLORS[idx % BALLOON_COLORS.length]);
      el.innerHTML = '<div class="bl-body"><span class="bl-word"></span></div><i class="bl-knot"></i><i class="bl-string"></i>';
      // Yangi shar yaqinda chiqqan sharning ustiga tushmasin
      let x;
      for (let tries = 0; tries < 8; tries++) {
        x = 12 + Math.random() * 76;
        if (!game.drops.some((o) => Math.abs(o.x - x) < 20 && o.p < 0.35)) break;
      }
      d.x = x;
      el.style.left = x + "%";
    } else {
      el.className = "ls-drop ls-car";
      el.style.setProperty("--cc", CAR_COLORS[idx % CAR_COLORS.length]);
      el.innerHTML = '<span class="car-word"></span>' + CAR_SVG;
      // Bo'sh yo'lakni tanlaymiz: shu yo'lakdagi oxirgi mashina yetarlicha uzoqlashgan bo'lishi kerak
      const free = LANES.map((_, i) => i).filter((i) => !game.drops.some((o) => o.lane === i && o.p < 0.4));
      const choices = free.length ? free : [0, 1, 2];
      d.lane = choices[Math.floor(Math.random() * choices.length)];
      el.style.top = LANES[d.lane] * 100 + "%";
    }
    d.wordEl = el.querySelector(game.theme === "balloon" ? ".bl-word" : ".car-word");
    renderDrop(d);
    els.game.appendChild(el);
    placeDrop(d);
    game.drops.push(d);
  }

  function burst(d) {
    // Shar yorilganda rangli parchalar sochiladi
    const box = d.el.getBoundingClientRect();
    const host = els.game.getBoundingClientRect();
    const cx = box.left - host.left + box.width / 2;
    const cy = box.top - host.top + box.height * 0.35;
    const color = getComputedStyle(d.el).getPropertyValue("--bc");
    for (let i = 0; i < 10; i++) {
      const s = document.createElement("i");
      s.className = "ls-shard";
      const a = (i / 10) * Math.PI * 2;
      s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * 60}px;--dy:${Math.sin(a) * 60}px;background:${color}`;
      els.game.appendChild(s);
      setTimeout(() => s.remove(), 600);
    }
  }

  function removeDrop(d, how) {
    game.drops = game.drops.filter((o) => o !== d);
    if (game.lock === d) game.lock = null;
    if (how === "pop" && game.theme === "balloon") burst(d);
    d.el.classList.add(how);
    setTimeout(() => d.el.remove(), 700);
  }

  // Eng xavfli (qochib ketishiga eng yaqin) so'z
  const mostUrgent = (list) => list.reduce((a, b) => (b.p > a.p ? b : a));

  function nextGameKey() {
    let ch;
    if (game.lock) ch = game.lock.word[game.lock.typed];
    else if (game.drops.length) ch = mostUrgent(game.drops).word[0];
    if (ch !== game.hinted) {
      game.hinted = ch;
      highlightNext(ch);
    }
  }

  function gameChar(ch) {
    if (!game || game.done || ch === "\n" || ch === "\r") return;
    if (!game.started) {
      game.started = performance.now();
      els.hint.classList.add("hidden");
      return; // birinchi bosish — o'yinni boshlaydi
    }
    let target = game.lock;
    if (!target) {
      // Shu harf bilan boshlanadigan eng pastdagi so'zni nishonga olamiz
      const candidates = game.drops.filter((d) => matches(ch, d.word[0]));
      if (candidates.length) target = mostUrgent(candidates);
    }
    if (!target || !matches(ch, target.word[target.typed])) {
      if (wrongScript(ch)) {
        showWarn(t("ls_wrong_layout", { layout: lang === "ru" ? "RU (ЙЦУКЕН)" : lang === "uz" ? "UZ / EN (QWERTY)" : "EN (QWERTY)" }));
        return;
      }
      game.errors += 1;
      const info = charMap[ch] || charMap[ch.toLowerCase()];
      if (info) flashKey(info.code, "wrong");
      if (game.lock) {
        game.lock.el.classList.remove("shake");
        void game.lock.el.offsetWidth;
        game.lock.el.classList.add("shake");
      }
      updateGameHud();
      return;
    }
    game.lock = target;
    target.el.classList.add("locked");
    target.typed += 1;
    renderDrop(target);
    if (target.typed >= target.word.length) {
      game.caught += 1;
      removeDrop(target, "pop");
      Sound.play("tick");
    }
    updateGameHud();
    nextGameKey();
  }

  async function endGame() {
    game.done = true;
    cancelAnimationFrame(game.raf);
    highlightNext(undefined);
    els.input.blur();
    const lesson = current;
    const { caught, total, errors } = game;
    const seconds = (performance.now() - game.started) / 1000;
    const pass = lesson.game.pass;
    let stars = 0;
    if (caught >= pass) stars = caught === total && errors <= 2 ? 3 : caught >= pass + 2 ? 2 : 1;
    const r = await saveResult(lesson, { caught, total, errors }, { stars, passed: stars > 0 });
    lastResult = { n: lesson.n, kind: "game", caught, total, errors, seconds, ...r };
    celebrate(lastResult);
  }

  function renderResult() {
    const r = lastResult;
    if (!r) return;
    const passed = r.passed;
    const isLast = r.n >= lessonCount() - 1;
    els.stars.innerHTML = r.kind === "intro" ? "" : starsHtml(r.stars);
    els.stars.className = "ls-stars" + (passed ? " won" : "");
    els.resTitle.textContent =
      r.kind === "intro" ? t("ls_intro_done") : passed ? (isLast ? t("ls_all_done") : t("ls_passed")) : t("ls_failed");
    const reasons = [];
    if (r.kind === "intro") {
      reasons.push(t("ls_intro_next"));
    } else if (r.kind === "game") {
      if (!passed) reasons.push(t("ls_game_fail", { caught: r.caught, pass: current.game.pass }));
      else if (r.stars < 3) reasons.push(t("ls_game_star_hint", { total: r.total }));
      else reasons.push(t("ls_perfect"));
    } else if (!passed) {
      const l = course.lessons[r.n];
      if (r.acc < l.min_accuracy) reasons.push(t("ls_fail_acc", { acc: Math.round(r.acc), min: l.min_accuracy }));
      if (l.require_speed && r.wpm < r.target) reasons.push(t("ls_fail_speed", { wpm: Math.round(r.wpm), target: r.target }));
    } else if (r.stars < 3) {
      reasons.push(
        course.lessons[r.n].require_speed
          ? t("ls_star_hint", { two: r.target + 5, three: r.target + 10 })
          : t("ls_star_hint_learn", { two: r.target, three: r.target + 5 })
      );
    } else {
      reasons.push(t("ls_perfect"));
    }
    els.resText.textContent = reasons.join(" ");
    renderUnitDone(r);
    els.result.querySelector(".ls-res-stats").classList.toggle("hidden", r.kind === "intro");
    if (r.kind === "game") {
      setLabel(els.resL1, "ls_game_caught");
      setLabel(els.resL2, "stat_errors");
      els.resWpm.textContent = `${r.caught}/${r.total}`;
      els.resAcc.textContent = r.errors;
    } else {
      setLabel(els.resL1, "wpm_unit");
      setLabel(els.resL2, "stat_accuracy");
      els.resWpm.textContent = Math.round(r.wpm || 0);
      els.resAcc.textContent = Math.round(r.acc || 0) + "%";
    }
    els.resTime.textContent = TZ.formatTime(r.seconds || 0);
    setLabel(els.retry, r.kind === "intro" ? "ls_intro_replay" : "ls_retry");
    els.next.classList.toggle("hidden", isLast);
    els.retry.className = "btn btn-lg " + (passed && !isLast ? "btn-ghost" : "btn-primary");
    els.result.classList.remove("hidden");
    els.stage.classList.add("show-result");
    els.focus.classList.add("hidden");
    (passed && !isLast ? els.next : els.retry).focus({ preventScroll: true });
  }

  // Bosqichning oxirgi darsi o'tilganda — shu bosqichdagi natija va keyingi bosqich
  function renderUnitDone(r) {
    const lesson = course.lessons[r.n];
    const unitLessons = course.lessons.filter((l) => l.unit === lesson.unit);
    const isUnitEnd = unitLessons[unitLessons.length - 1].n === lesson.n;
    const allDone = unitLessons.every((l) => progress[l.n] && progress[l.n].completed);
    const box = els.unitDone;
    if (!r.passed || !isUnitEnd || !allDone) {
      box.classList.add("hidden");
      return;
    }
    const stats = unitStats(lesson.unit);
    const nextUnit = lesson.unit + 1 < course.units.length ? lesson.unit + 1 : null;
    box.innerHTML =
      `<strong>🎉 ${TZ.escapeHtml(t("ls_unit_done", { n: lesson.unit + 1 }))}</strong>` +
      (stats ? `<span>${TZ.escapeHtml(t("ls_unit_speed", { wpm: stats.wpm, acc: stats.acc }))}</span>` : "") +
      (nextUnit !== null ? `<span class="muted">${TZ.escapeHtml(t("ls_next_unit", { n: nextUnit + 1, name: unitName(nextUnit) }))}</span>` : "");
    box.classList.remove("hidden");
  }

  function hideResult() {
    lastResult = null;
    els.result.classList.add("hidden");
    els.stage.classList.remove("show-result");
  }

  function continueAfterResult() {
    if (!lastResult) return;
    const passed = lastResult.passed;
    if (passed && lastResult.n < lessonCount() - 1) openLesson(lastResult.n + 1);
    else openLesson(lastResult.n);
  }

  els.retry.addEventListener("click", () => current && openLesson(current.n));
  els.next.addEventListener("click", () => lastResult && openLesson(lastResult.n + 1));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && lastResult && document.activeElement === document.body) {
      e.preventDefault();
      continueAfterResult();
    }
  });

  /* ---------- Til ---------- */
  async function selectLang(next, fromRoute) {
    lang = next;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch (e) {
      /* majburiy emas */
    }
    els.switchBtns.forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
    buildKeyboard(lang);
    layoutHands();
    stopModes();
    current = null;
    run = null;
    hideResult();
    try {
      course = await TZ.api(`/api/lessons/?lang=${lang}`);
    } catch (e) {
      els.text.textContent = e.message;
      return;
    }
    if (course.lang !== lang) return;
    progress = authed ? course.progress : loadGuest();
    if (fromRoute) route();
    else showMap();
  }

  els.switchBtns.forEach((b) => b.addEventListener("click", () => b.dataset.lang !== lang && selectLang(b.dataset.lang)));

  document.addEventListener("langchange", () => {
    renderMap();
    renderHeader();
    if (run && !run.done) {
      highlightNext(run.text[run.idx]);
      if (!run.started) els.hint.textContent = t("ls_press_start");
    }
    if (lastResult) renderResult();
  });

  async function init() {
    if (window.ResizeObserver) new ResizeObserver(layoutHands).observe(els.kb.parentElement);
    window.addEventListener("resize", fitScreen);
    const user = await TZ.ready();
    authed = Boolean(user && user.authenticated);
    let saved = null;
    try {
      saved = localStorage.getItem(LANG_KEY);
    } catch (e) {
      saved = null;
    }
    const fromHash = location.hash.match(/^#(uz|ru|en)-/);
    const start = fromHash ? fromHash[1] : ["uz", "ru", "en"].includes(saved) ? saved : ["uz", "ru", "en"].includes(currentLang) ? currentLang : "uz";
    selectLang(start, true);
  }

  init();
})();
