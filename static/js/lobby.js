/* Poyga lobbisi: poyga yaratish, kod bilan yoki ro'yxatdan qo'shilish */
(async () => {
  const $ = (id) => document.getElementById(id);
  const els = {
    notice: $("loginNotice"),
    content: $("lobbyContent"),
    lang: $("createLang"),
    name: $("createName"),
    category: $("createCategory"),
    max: $("createMax"),
    createBtn: $("createBtn"),
    code: $("joinCode"),
    joinBtn: $("joinBtn"),
    list: $("raceList"),
    empty: $("raceEmpty"),
    openSection: $("openSection"),
  };

  await TZ.ready();
  const loggedIn = Boolean(TZ.state.user && TZ.state.user.authenticated);
  if (loggedIn) {
    els.content.classList.remove("hidden");
    els.lang.value = currentLang;
  } else {
    // Kirmaganlar ham ochiq poygalarni ko'radi; qo'shilish uchun kirish so'raladi
    els.notice.classList.remove("hidden");
    els.notice.after(els.openSection);
    els.openSection.style.marginTop = "18px";
  }

  function goToRoom(code) {
    window.location.href = "/races/" + encodeURIComponent(code) + "/";
  }

  async function createRace() {
    els.createBtn.disabled = true;
    try {
      const race = await TZ.api("/api/races/", {
        method: "POST",
        body: {
          lang: els.lang.value,
          category: els.category.value,
          max_players: Number(els.max.value),
          name: els.name.value.trim(),
        },
      });
      goToRoom(race.code);
    } catch (error) {
      TZ.toast(error.message, "error");
      els.createBtn.disabled = false;
    }
  }

  async function joinRace(code) {
    const cleaned = String(code || "").trim().toUpperCase();
    if (!cleaned) return;
    if (!loggedIn) {
      window.location.href = "/login/?next=" + encodeURIComponent("/races/" + cleaned + "/");
      return;
    }
    try {
      await TZ.api("/api/races/" + encodeURIComponent(cleaned) + "/join/", { method: "POST" });
      goToRoom(cleaned);
    } catch (error) {
      TZ.toast(error.message, "error");
      loadRaces();
    }
  }

  function renderRaces(races) {
    els.list.innerHTML = "";
    els.empty.classList.toggle("hidden", races.length > 0);

    races.forEach((race) => {
      const item = document.createElement("div");
      item.className = "race-item" + (race.is_mine ? " mine" : "");
      item.innerHTML =
        '<div class="meta">' +
        '<div class="code">' + TZ.escapeHtml(race.code) + (race.name ? ' <span class="race-name">' + TZ.escapeHtml(race.name) + "</span>" : "") + "</div>" +
        '<div class="sub">' +
        TZ.escapeHtml(LANG_NAMES[race.lang] || race.lang) + " · " +
        TZ.escapeHtml(t("cat_" + race.category)) + " · " +
        TZ.escapeHtml(t("host_label", { name: race.host || "—" })) +
        "</div></div>" +
        '<span class="pill">' +
        TZ.escapeHtml(t("players_count", { n: race.players, max: race.max_players })) +
        "</span>";

      const button = document.createElement("button");
      button.type = "button";
      if (race.is_mine) {
        // Foydalanuvchi bu poygada allaqachon bor — xonaga qaytadi
        button.className = "btn btn-ghost btn-sm";
        button.textContent = t("btn_open_room");
        button.addEventListener("click", () => goToRoom(race.code));
      } else {
        // Ro'yxatda faqat boshlanmagan va to'lmagan poygalar bor — istalgan kishi qo'shila oladi
        button.className = "btn btn-primary btn-sm";
        button.textContent = t("btn_join");
        button.addEventListener("click", () => joinRace(race.code));
      }
      item.appendChild(button);

      els.list.appendChild(item);
    });
  }

  let lastRaces = [];
  let lastKey = "";

  async function loadRaces() {
    if (document.hidden) return;
    try {
      const data = await TZ.api("/api/races/");
      // Hech narsa o'zgarmagan bo'lsa qayta chizmaymiz (aks holda ro'yxat har safar miltillaydi)
      const key = JSON.stringify(data.races.map((r) => [r.code, r.name, r.players, r.max_players, r.is_mine]));
      if (key === lastKey) return;
      lastKey = key;
      lastRaces = data.races;
      renderRaces(lastRaces);
    } catch (error) {
      /* Keyingi urinishda qayta yuklanadi */
    }
  }

  if (loggedIn) {
    els.createBtn.addEventListener("click", createRace);
    els.joinBtn.addEventListener("click", () => joinRace(els.code.value));
    els.code.addEventListener("keydown", (event) => {
      if (event.key === "Enter") joinRace(els.code.value);
    });
  }
  document.addEventListener("langchange", () => renderRaces(lastRaces));

  loadRaces();
  setInterval(loadRaces, 3000);
})();
