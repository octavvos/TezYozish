/* Vizual effektlar: kartadagi sichqoncha yorug'ligi va konfetti. Kutubxonasiz. */
const FX = (() => {
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Sichqoncha ostidagi karta uchun --mx/--my (CSS'dagi yorug'lik dog'i) */
  let raf = 0;
  document.addEventListener(
    "pointermove",
    (event) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const card = event.target.closest && event.target.closest(".card");
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", event.clientX - rect.left + "px");
        card.style.setProperty("--my", event.clientY - rect.top + "px");
      });
    },
    { passive: true }
  );

  /* Konfetti: kichik canvas, ~2 soniyada o'zi yo'qoladi */
  function confetti(options) {
    if (reduced) return;
    // rain: tepadan butun kenglik bo'ylab yog'adi; colors: o'z ranglari (masalan oltin "zar")
    const opts = Object.assign({ count: 140, spread: 1, originY: 0.35, rain: false, colors: null, duration: 2600 }, options || {});
    const canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    // To'liq ekran rejimida ham ko'rinsin
    (document.fullscreenElement || document.body).appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = (canvas.width = innerWidth * dpr);
    const H = (canvas.height = innerHeight * dpr);
    const colors = opts.colors || ["#7c5cff", "#22d3ee", "#c8ff3d", "#ff4d8d", "#ffc53d", "#ffffff"];
    const parts = [];
    for (let i = 0; i < opts.count; i++) {
      const fromLeft = i % 2 === 0;
      if (opts.rain) {
        parts.push({
          x: Math.random() * W,
          y: -Math.random() * H * 0.6,
          vx: (Math.random() - 0.5) * 2 * dpr,
          vy: (2 + Math.random() * 4) * dpr,
          size: (6 + Math.random() * 7) * dpr,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          color: colors[(Math.random() * colors.length) | 0],
          shape: Math.random() < 0.25 ? "circle" : Math.random() < 0.5 ? "star" : "rect",
          sway: Math.random() * Math.PI * 2,
        });
        continue;
      }
      parts.push({
        x: fromLeft ? W * 0.1 : W * 0.9,
        y: H * opts.originY + (Math.random() - 0.5) * 80 * dpr,
        vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 9) * dpr * opts.spread,
        vy: (-7 - Math.random() * 9) * dpr,
        size: (5 + Math.random() * 6) * dpr,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        color: colors[(Math.random() * colors.length) | 0],
        shape: Math.random() < 0.3 ? "circle" : "rect",
      });
    }
    const start = performance.now();
    function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      parts.forEach((p) => {
        if (opts.rain) {
          p.sway += 0.05;
          p.vx = Math.sin(p.sway) * 1.2 * dpr;
        } else {
          p.vy += 0.32 * dpr;
          p.vx *= 0.985;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (opts.duration - t) / 700));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "star") {
          // Yaltiroq yulduzcha (zar)
          const r = p.size / 1.6;
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const rad = k % 2 === 0 ? r : r * 0.45;
            const a = (k * Math.PI) / 5;
            ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      });
      if (t < opts.duration) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  /* Sonni 0 dan maqsadgacha "sanab" ko'rsatish */
  function countUp(el, target, options) {
    const opts = Object.assign({ duration: 900, decimals: 0, suffix: "" }, options || {});
    const value = Number(target) || 0;
    if (reduced || !el) {
      if (el) el.textContent = value.toFixed(opts.decimals) + opts.suffix;
      return;
    }
    const start = performance.now();
    function step(now) {
      const k = Math.min(1, (now - start) / opts.duration);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = (value * eased).toFixed(opts.decimals) + opts.suffix;
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  return { confetti, countUp, reduced };
})();
