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
    const opts = Object.assign({ count: 140, spread: 1, originY: 0.35 }, options || {});
    const canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = (canvas.width = innerWidth * dpr);
    const H = (canvas.height = innerHeight * dpr);
    const colors = ["#7c5cff", "#22d3ee", "#c8ff3d", "#ff4d8d", "#ffc53d", "#ffffff"];
    const parts = [];
    for (let i = 0; i < opts.count; i++) {
      const fromLeft = i % 2 === 0;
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
        p.vy += 0.32 * dpr;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / 2600);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      });
      if (t < 2600) requestAnimationFrame(frame);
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
