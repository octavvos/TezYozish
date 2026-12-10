/* Barcha sahifalar uchun umumiy: API, navbar, mavzu, xabarlar */
const TZ = (() => {
  const state = { user: null };

  function csrfToken() {
    // Cookie Django tomonidan yangilanib turadi (login'dan keyin ham), shuning uchun avval shuni olamiz
    const match = document.cookie.match(/csrftoken=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.content : "";
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function errorMessage(code) {
    const key = "err_" + code;
    return I18N[currentLang][key] ? t(key) : t("generic_error");
  }

  async function api(url, options) {
    const opts = options || {};
    const init = {
      method: opts.method || "GET",
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    };
    if (opts.form) {
      init.body = opts.form; // brauzer o'zi multipart Content-Type qo'yadi
    } else if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    if (init.method !== "GET") {
      init.headers["X-CSRFToken"] = csrfToken();
    }

    let response;
    try {
      response = await fetch(url, init);
    } catch (e) {
      throw new Error(t("network_error"));
    }

    let data = null;
    try {
      data = await response.json();
    } catch (e) {
      data = null;
    }

    if (!response.ok) {
      const error = new Error(errorMessage(data && data.error ? data.error : "generic"));
      error.code = data && data.error ? data.error : "generic";
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function toast(message, type) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.className = "toast show " + (type || "");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      el.className = "toast";
    }, 3200);
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    const rest = String(s % 60).padStart(2, "0");
    return m + ":" + rest;
  }

  async function refreshUser() {
    try {
      state.user = await api("/api/auth/me/");
    } catch (e) {
      state.user = { authenticated: false };
    }
    renderUserBox();
    return state.user;
  }

  function renderUserBox() {
    const box = document.getElementById("userBox");
    if (!box) return;
    const user = state.user || { authenticated: false };
    if (user.authenticated) {
      const avatar = user.avatar
        ? '<img class="avatar avatar-img" src="' + escapeHtml(user.avatar) + '" alt="">'
        : '<span class="avatar">' + escapeHtml(user.username.charAt(0).toUpperCase()) + "</span>";
      box.innerHTML =
        (user.is_admin ? '<a class="btn btn-ghost btn-sm admin-link" href="/boshqaruv/" title="Boshqaruv">🛡 Boshqaruv</a>' : "") +
        '<a class="user-chip" href="/profile/" title="' + escapeHtml(t("profile_title")) + '">' +
        avatar +
        "<span>" + escapeHtml(user.username) + "</span></a>" +
        '<button class="btn btn-ghost btn-sm" id="logoutBtn" type="button">' + t("logout") + "</button>";
      document.getElementById("logoutBtn").addEventListener("click", logout);
    } else {
      box.innerHTML =
        '<a class="btn btn-ghost btn-sm" href="/login/">' + t("login") + "</a>" +
        '<a class="btn btn-primary btn-sm" href="/register/">' + t("register") + "</a>";
    }
    applyI18n(box);
  }

  async function logout() {
    try {
      await api("/api/auth/logout/", { method: "POST" });
    } finally {
      window.location.href = "/";
    }
  }

  function setupNav() {
    const path = window.location.pathname;
    document.querySelectorAll(".nav a").forEach((link) => {
      const href = link.getAttribute("href");
      const active = href === "/" ? path === "/" : path.startsWith(href);
      link.classList.toggle("active", active);
    });
  }

  function setupLangSwitch() {
    const select = document.getElementById("langSelect");
    if (!select) return;
    select.value = currentLang;
    select.addEventListener("change", () => setLang(select.value));
    document.addEventListener("langchange", () => {
      select.value = currentLang;
      renderUserBox();
    });
  }

  function setupTheme() {
    const button = document.getElementById("themeToggle");
    const root = document.documentElement;
    const apply = (theme) => {
      root.dataset.theme = theme;
      try {
        localStorage.setItem("tez_theme", theme);
      } catch (e) {
        /* ixtiyoriy */
      }
    };
    if (button) {
      button.addEventListener("click", () => {
        const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        const current = root.dataset.theme || (dark ? "dark" : "light");
        apply(current === "dark" ? "light" : "dark");
      });
    }
  }

  /* ---------- Saytdagi holat (faqat admin panelida ko'rinadi) ---------- */
  const presence = { detail: {}, lastKey: 0, typing: false, timer: null, pending: null };

  function clientId() {
    try {
      let id = localStorage.getItem("tz_cid");
      if (!id || !/^[a-z0-9]{8,32}$/.test(id)) {
        id = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24);
        localStorage.setItem("tz_cid", id);
      }
      return id;
    } catch (e) {
      return "nostorage" + Math.random().toString(36).slice(2, 10);
    }
  }

  function presenceBody(extra) {
    return JSON.stringify({
      cid: clientId(),
      path: window.location.pathname,
      detail: presence.detail,
      typing: presence.typing,
      hidden: document.hidden,
      ...extra,
    });
  }

  function sendPresence() {
    clearTimeout(presence.pending);
    presence.pending = null;
    presence.typing = Date.now() - presence.lastKey < 10000;
    fetch("/api/presence/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: presenceBody(),
    }).catch(() => {});
  }

  // Sahifa o'z holatini aytadi (masalan: qaysi dars, yozmoqdami); bir zumda yuboriladi
  function setActivity(detail) {
    presence.detail = detail || {};
    clearTimeout(presence.pending);
    presence.pending = setTimeout(sendPresence, 400);
  }

  function setupPresence() {
    document.addEventListener(
      "keydown",
      () => {
        const wasTyping = Date.now() - presence.lastKey < 10000;
        presence.lastKey = Date.now();
        if (!wasTyping && !presence.pending) presence.pending = setTimeout(sendPresence, 400);
      },
      true
    );
    document.addEventListener("visibilitychange", sendPresence);
    window.addEventListener("pagehide", () => {
      const blob = new Blob([presenceBody({ leave: true })], { type: "application/json" });
      if (!(navigator.sendBeacon && navigator.sendBeacon("/api/presence/", blob))) sendPresence();
    });
    presence.timer = setInterval(sendPresence, 15000);
    setTimeout(sendPresence, 1500);
  }

  function init() {
    document.documentElement.lang = currentLang;
    applyI18n();
    setupLangSwitch();
    setupTheme();
    setupNav();
    state.userPromise = refreshUser();
    setupPresence();
  }

  /* Yangi nishonlar haqida xabar (kalitlar API'dan keladi) */
  function announceBadges(keys) {
    if (!keys || !keys.length) return;
    if (typeof Sound !== "undefined") Sound.play("badge");
    keys.forEach((key, i) => {
      setTimeout(() => toast("🏅 " + t("badge_new") + ": " + t("badge_" + key), "success"), i * 2600);
    });
  }

  return {
    announceBadges,
    api,
    toast,
    escapeHtml,
    formatTime,
    csrfToken,
    state,
    refreshUser,
    setActivity,
    ready: () => state.userPromise,
    init,
  };
})();

/* Skriptlar <body> oxirida turadi, shuning uchun DOM tayyor. Sahifa skriptlari TZ.ready() ni shu paytda chaqiradi. */
TZ.init();
