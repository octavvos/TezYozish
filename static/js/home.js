/* Bosh sahifa: o'zi yozayotgan demo, yonuvchi klaviatura va mini poyga */
(() => {
  const textEl = document.getElementById("demoText");
  if (!textEl) return;
  const kbEl = document.getElementById("demoKeyboard");
  const raceEl = document.getElementById("demoRace");
  const wpmEl = document.getElementById("demoWpm");
  const accEl = document.getElementById("demoAcc");
  const timeEl = document.getElementById("demoTime");

  const SAMPLES = {
    uz: [
      "Tez yozish har kuni o'n besh daqiqa mashq qilganlarga oson beriladi.",
      "Do'stlaringizni poygaga chaqiring va kim eng tez ekanini aniqlang.",
      "Har bir to'g'ri yozilgan harf sizni marraga bir qadam yaqinlashtiradi.",
    ],
    ru: [
      "Быстрая печать даётся легко тем, кто тренируется каждый день.",
      "Позовите друзей в гонку и узнайте, кто из вас быстрее всех.",
      "Каждая верная буква приближает вас к финишу ещё на шаг.",
    ],
    en: [
      "Typing fast is easy for anyone who practises a little every day.",
      "Invite your friends to a race and find out who is the fastest.",
      "Every correct letter brings you one step closer to the finish line.",
    ],
  };

  const LAYOUTS = {
    latin: ["qwertyuiop", "asdfghjkl", "zxcvbnm"],
    cyrillic: ["йцукенгшщзх", "фывапролджэ", "ячсмитьбю"],
  };

  const CAR_COLORS = ["#7c5cff", "#22d3ee", "#ff4d8d", "#ffc53d"];
  const carSvg = (color) =>
    '<svg viewBox="0 0 64 28" width="34" height="15" aria-hidden="true">' +
    '<path d="M4 18 L8 10 Q10 7 14 7 L34 7 Q38 7 41 10 L47 15 L58 16 Q62 17 62 21 L62 22 L2 22 L2 20 Q2 18 4 18 Z" fill="' + color + '"/>' +
    '<path d="M15 9 L30 9 L30 15 L11 15 Z M33 9 L36 9 Q38 9 40 11 L44 15 L33 15 Z" fill="rgba(255,255,255,0.75)"/>' +
    '<circle cx="15" cy="22" r="5" fill="#111827"/><circle cx="49" cy="22" r="5" fill="#111827"/></svg>';

  let keys = {};
  let layoutName = "";

  function buildKeyboard(lang) {
    const name = lang === "ru" ? "cyrillic" : "latin";
    if (name === layoutName) return;
    layoutName = name;
    keys = {};
    kbEl.innerHTML = "";
    LAYOUTS[name].concat([" "]).forEach((row) => {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      [...row].forEach((ch) => {
        const key = document.createElement("span");
        key.className = "key" + (ch === " " ? " space" : "");
        key.textContent = ch === " " ? "" : ch;
        keys[ch] = key;
        rowEl.appendChild(key);
      });
      kbEl.appendChild(rowEl);
    });
  }

  const lanes = [];
  function buildRace() {
    raceEl.innerHTML = "";
    lanes.length = 0;
    CAR_COLORS.forEach((color) => {
      const lane = document.createElement("div");
      lane.className = "mini-lane";
      const car = document.createElement("div");
      car.className = "mini-car";
      car.innerHTML = carSvg(color);
      lane.appendChild(car);
      raceEl.appendChild(lane);
      lanes.push({ car, progress: 0, speed: 0.75 + Math.random() * 0.4 });
    });
  }

  function flash(ch) {
    const key = keys[ch.toLowerCase()] || (ch === " " ? keys[" "] : null);
    if (!key) return;
    key.classList.add("hit");
    setTimeout(() => key.classList.remove("hit"), 140);
  }

  function render(text, pos) {
    const done = TZ.escapeHtml(text.slice(0, pos));
    const rest = TZ.escapeHtml(text.slice(pos));
    textEl.innerHTML = '<span class="done">' + done + '</span><span class="caret"></span>' + rest;
  }

  let sampleIndex = 0;
  let timer = null;

  function run() {
    clearTimeout(timer);
    const lang = SAMPLES[currentLang] ? currentLang : "uz";
    buildKeyboard(lang);
    buildRace();
    const text = SAMPLES[lang][sampleIndex % SAMPLES[lang].length];
    sampleIndex++;
    let pos = 0;
    const start = performance.now();

    function step() {
      if (document.hidden) {
        timer = setTimeout(step, 400);
        return;
      }
      pos++;
      const ch = text[pos - 1];
      flash(ch);
      render(text, pos);

      const seconds = (performance.now() - start) / 1000;
      const wpm = seconds > 0.6 ? Math.round(pos / 5 / (seconds / 60)) : 0;
      wpmEl.textContent = wpm;
      accEl.textContent = "100%";
      timeEl.textContent = "0:" + String(Math.floor(seconds)).padStart(2, "0");

      // Birinchi mashina — "siz" (yozilgan matn bilan birga yuradi), qolganlari tasodifiy
      const share = pos / text.length;
      lanes.forEach((lane, i) => {
        lane.progress = i === 0 ? share : Math.min(1, lane.progress + (lane.speed / text.length) * (0.6 + Math.random() * 0.8));
        lane.car.style.left = "calc((100% - 40px) * " + lane.progress.toFixed(3) + ")";
      });

      if (pos < text.length) {
        // Inson ritmi: so'z boshida biroz sekinroq
        const pause = ch === " " ? 120 + Math.random() * 110 : 55 + Math.random() * 70;
        timer = setTimeout(step, pause);
      } else {
        timer = setTimeout(run, 2200);
      }
    }
    render(text, 0);
    timer = setTimeout(step, 700);
  }

  document.addEventListener("langchange", run);
  if (FX.reduced) {
    buildKeyboard(currentLang);
    buildRace();
    render(SAMPLES[currentLang] ? SAMPLES[currentLang][0] : SAMPLES.uz[0], 0);
  } else {
    run();
  }
})();
