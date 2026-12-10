/* Ovozlar: sanoq, start, finish va nishon. Web Audio bilan yaratiladi — fayl yuklanmaydi. */
const Sound = (() => {
  const KEY = "tez_sound";
  let ctx = null;
  let enabled = true;
  try {
    enabled = localStorage.getItem(KEY) !== "off";
  } catch (e) {
    /* saqlab bo'lmasa ham ishlaydi */
  }

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  // Brauzer ovozni faqat foydalanuvchi bosgandan keyin ruxsat beradi — birinchi bosishda tayyorlaymiz.
  ["pointerdown", "keydown"].forEach((name) =>
    document.addEventListener(name, () => enabled && audio(), { once: true, capture: true })
  );

  function tone(freq, start, duration, type, volume) {
    const ac = audio();
    if (!ac) return;
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.18, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  const sounds = {
    tick: () => tone(660, 0, 0.18, "square", 0.08),
    go: () => {
      tone(880, 0, 0.35, "square", 0.1);
      tone(1320, 0.05, 0.3, "sine", 0.08);
    },
    finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.28, "triangle", 0.16)),
    lose: () => [440, 392, 330].forEach((f, i) => tone(f, i * 0.14, 0.3, "triangle", 0.12)),
    badge: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.22, "sine", 0.12)),
  };

  return {
    play(name) {
      if (!enabled || !sounds[name]) return;
      try {
        sounds[name]();
      } catch (e) {
        /* ovoz ishlamasa sahifa ishlashda davom etadi */
      }
    },
    get enabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      try {
        localStorage.setItem(KEY, enabled ? "on" : "off");
      } catch (e) {
        /* e'tiborsiz */
      }
      if (enabled) sounds.tick();
      return enabled;
    },
    /* Tugmani ovoz holati bilan bog'laydi */
    bindToggle(button) {
      if (!button) return;
      const render = () => {
        button.textContent = enabled ? "🔊" : "🔇";
        button.title = t(enabled ? "sound_on" : "sound_off");
        button.setAttribute("aria-label", button.title);
        button.setAttribute("aria-pressed", String(enabled));
      };
      button.addEventListener("click", () => {
        this.toggle();
        render();
      });
      document.addEventListener("langchange", render);
      render();
    },
  };
})();
