/* Tez yozish darslari: ekrandagi klaviatura, barmoqlar va bosqichma-bosqich mashqlar */
(() => {
  const $ = (id) => document.getElementById(id);
  const els = {
    switchBtns: document.querySelectorAll(".ls-switch button"),
    units: $("lsUnits"),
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
    resWpm: $("lsResWpm"),
    resAcc: $("lsResAcc"),
    resTime: $("lsResTime"),
    retry: $("lsRetry"),
    next: $("lsNext"),
    kb: $("lsKeyboard"),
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
    try {
      const all = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
      return all[lang] || {};
    } catch (e) {
      return {};
    }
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

  const isUnlocked = (n) => n === 0 || Boolean(progress[n - 1] && progress[n - 1].completed);
  const lessonCount = () => course.lessons.length;

  function firstOpenLesson() {
    for (let n = 0; n < lessonCount(); n++) {
      if (!progress[n] || !progress[n].completed) return n;
    }
    return lessonCount() - 1;
  }

  function starsFor(target, wpm, acc) {
    if (acc < course.min_accuracy || wpm < target) return 0;
    if (wpm >= target + 10 && acc >= 98) return 3;
    if (wpm >= target + 5 && acc >= 95) return 2;
    return 1;
  }

  function starsHtml(n, total) {
    let out = "";
    for (let i = 0; i < (total || 3); i++) out += `<i class="${i < n ? "on" : ""}">★</i>`;
    return out;
  }

  const keysLabel = (keys) =>
    keys === "*" ? t("ls_final") : keys.split("").map((k) => k.toUpperCase()).join(" ");

  /* ---------- Yo'l xaritasi ---------- */
  const kbdHtml = (keys) =>
    keys
      .split("")
      .map((k) => `<kbd>${TZ.escapeHtml(k.toUpperCase())}</kbd>`)
      .join("");

  // Yo'l xaritasidagi qisqa nom (tugmaning o'zi yoki mashq turi)
  function stepLabel(lesson) {
    if (lesson.kind === "key") return TZ.escapeHtml(lesson.keys.toUpperCase());
    if (lesson.kind === "pair") return TZ.escapeHtml(lesson.keys.toUpperCase().split("").join("+"));
    return TZ.escapeHtml(t("ls_kind_" + lesson.kind + "_short"));
  }

  function renderMap() {
    if (!course) return;
    let totalStars = 0;
    let html = "";
    course.units.forEach((keys, u) => {
      const lessons = course.lessons.filter((l) => l.unit === u);
      const unitDone = lessons.every((l) => progress[l.n] && progress[l.n].completed);
      const unitOpen = isUnlocked(lessons[0].n);
      const active = current && current.unit === u;
      html += `<li class="ls-unit${unitDone ? " done" : ""}${unitOpen ? "" : " locked"}${active ? " active" : ""}">`;
      html += `<div class="ls-unit-head"><span class="ls-unit-num">${u + 1}</span>`;
      html += `<span class="ls-unit-keys">${keys === "*" ? TZ.escapeHtml(t("ls_final")) : kbdHtml(keys)}</span></div>`;
      html += '<div class="ls-steps">';
      lessons.forEach((l) => {
        const p = progress[l.n] || {};
        totalStars += p.stars || 0;
        const open = isUnlocked(l.n);
        const cls = ["ls-step", "k-" + l.kind, p.completed ? "done" : "", current && current.n === l.n ? "active" : ""].join(" ");
        html += `<button type="button" class="${cls}" data-n="${l.n}" ${open ? "" : "disabled"} title="${TZ.escapeHtml(
          open ? lessonTitleText(l) : t("ls_locked")
        )}"><span class="ls-step-name">${open ? "" : "🔒"}${stepLabel(l)}</span><span class="ls-step-stars">${starsHtml(
          p.stars || 0
        )}</span></button>`;
      });
      html += "</div></li>";
    });
    els.units.innerHTML = html;
    const max = lessonCount() * 3;
    els.total.innerHTML = `${totalStars} / ${max} <b>★</b>`;
    els.overall.style.width = (totalStars / max) * 100 + "%";
    els.guest.classList.toggle("hidden", authed);
    els.guest.textContent = t("ls_guest");
    const activeEl = els.units.querySelector(".ls-step.active");
    if (activeEl && els.units.scrollHeight > els.units.clientHeight) {
      const box = els.units.getBoundingClientRect();
      const r = activeEl.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) els.units.scrollTop += r.top - box.top - 60;
    }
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
      t("ls_unit", { n: current.unit + 1 }) + " · " + t("ls_lesson_n", { n: current.n + 1, total: lessonCount() });
    let title = `<span>${TZ.escapeHtml(t("ls_kind_" + current.kind))}</span>`;
    if (current.keys) title += " " + kbdHtml(current.keys);
    if (current.kind === "mix") title += ` <span class="muted">${TZ.escapeHtml(t("ls_with_previous"))}</span>`;
    els.title.innerHTML = title;
    els.goal.innerHTML =
      `<span>${TZ.escapeHtml(t("ls_goal"))}</span>` +
      `<b>${current.target}</b> ${TZ.escapeHtml(t("wpm_unit"))} · <b>${course.min_accuracy}%</b>`;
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
    els.acc.classList.toggle("bad", m.acc < course.min_accuracy);
    els.err.textContent = run.errors;
    els.bar.style.width = (run.idx / run.text.length) * 100 + "%";
  }

  async function openLesson(n) {
    if (!course || !isUnlocked(n)) return;
    current = course.lessons[n];
    renderHeader();
    renderMap();
    hideResult();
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
    startRun(text);
  }

  function startRun(text) {
    clearInterval(liveTimer);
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
    if (!run || run.done) return;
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
    for (const ch of value) handleChar(ch);
  });

  els.input.addEventListener("keydown", (e) => {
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
    if (run && !run.done) els.focus.classList.remove("hidden");
  });
  els.stage.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    focusInput();
  });

  /* ---------- Natija ---------- */
  async function finish() {
    run.done = true;
    clearInterval(liveTimer);
    const m = metrics();
    updateHud();
    highlightNext(undefined);
    els.input.blur();

    const lesson = current;
    let stars = starsFor(lesson.target, m.wpm, m.acc);
    let wpm = m.wpm;
    let acc = m.acc;
    let newBadges = [];

    if (authed) {
      try {
        const res = await TZ.api("/api/lessons/progress/", {
          method: "POST",
          body: { lang, n: lesson.n, chars: run.text.length, errors: run.errors, seconds: Math.round(m.seconds * 100) / 100 },
        });
        stars = res.stars;
        wpm = res.wpm;
        acc = res.accuracy;
        progress[lesson.n] = res.progress;
        newBadges = res.new_badges || [];
      } catch (e) {
        TZ.toast(e.message, "error");
      }
    } else {
      const prev = progress[lesson.n] || { completed: false, stars: 0, best_wpm: 0, best_accuracy: 0, attempts: 0 };
      progress[lesson.n] = {
        completed: prev.completed || stars > 0,
        stars: Math.max(prev.stars, stars),
        best_wpm: Math.max(prev.best_wpm, wpm),
        best_accuracy: Math.max(prev.best_accuracy, acc),
        attempts: prev.attempts + 1,
      };
      saveGuest();
    }

    lastResult = { n: lesson.n, stars, wpm, acc, seconds: m.seconds, target: lesson.target };
    renderResult();
    renderMap();

    if (stars > 0) {
      Sound.play("finish");
      FX.confetti({ count: 40 + stars * 40 });
    } else {
      Sound.play("lose");
    }
    if (newBadges.length) TZ.announceBadges(newBadges);
  }

  function renderResult() {
    const r = lastResult;
    if (!r) return;
    const passed = r.stars > 0;
    const isLast = r.n >= lessonCount() - 1;
    els.stars.innerHTML = starsHtml(r.stars);
    els.stars.className = "ls-stars" + (passed ? " won" : "");
    els.resTitle.textContent = passed ? (isLast ? t("ls_all_done") : t("ls_passed")) : t("ls_failed");
    const reasons = [];
    if (!passed) {
      if (r.acc < course.min_accuracy) reasons.push(t("ls_fail_acc", { acc: Math.round(r.acc), min: course.min_accuracy }));
      if (r.wpm < r.target) reasons.push(t("ls_fail_speed", { wpm: Math.round(r.wpm), target: r.target }));
    } else if (r.stars < 3) {
      reasons.push(t("ls_star_hint", { two: r.target + 5, three: r.target + 10 }));
    } else {
      reasons.push(t("ls_perfect"));
    }
    els.resText.textContent = reasons.join(" ");
    els.resWpm.textContent = Math.round(r.wpm);
    els.resAcc.textContent = Math.round(r.acc) + "%";
    els.resTime.textContent = TZ.formatTime(r.seconds);
    els.next.classList.toggle("hidden", !passed || isLast);
    els.retry.className = "btn btn-lg " + (passed && !isLast ? "btn-ghost" : "btn-primary");
    els.result.classList.remove("hidden");
    els.stage.classList.add("show-result");
    els.focus.classList.add("hidden");
    (passed && !isLast ? els.next : els.retry).focus({ preventScroll: true });
  }

  function hideResult() {
    lastResult = null;
    els.result.classList.add("hidden");
    els.stage.classList.remove("show-result");
  }

  function continueAfterResult() {
    if (!lastResult) return;
    const passed = lastResult.stars > 0;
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
  async function selectLang(next) {
    lang = next;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch (e) {
      /* majburiy emas */
    }
    els.switchBtns.forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
    buildKeyboard(lang);
    layoutHands();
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
    openLesson(firstOpenLesson());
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
    window.addEventListener("resize", layoutHands);
    const user = await TZ.ready();
    authed = Boolean(user && user.authenticated);
    let saved = null;
    try {
      saved = localStorage.getItem(LANG_KEY);
    } catch (e) {
      saved = null;
    }
    selectLang(["uz", "ru", "en"].includes(saved) ? saved : ["uz", "ru", "en"].includes(currentLang) ? currentLang : "uz");
  }

  init();
})();
