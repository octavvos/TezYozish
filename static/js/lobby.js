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
    // Kirmaganlar uchun faqat kirish taklifi: poygalar ro'yxati umuman yo'q
    els.notice.classList.remove("hidden");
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
      item.className = "race-item";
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
      {
        // Foydalanuvchi bu poygada allaqachon bor — xonaga qaytadi
        button.className = "btn btn-primary btn-sm";
        button.textContent = t("btn_open_room");
        button.addEventListener("click", () => goToRoom(race.code));
      }
      item.appendChild(button);

      els.list.appendChild(item);
    });
  }

  let lastRaces = [];

  async function loadRaces() {
    if (document.hidden) return;
    try {
      const data = await TZ.api("/api/races/");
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

  if (loggedIn) {
    loadRaces();
    setInterval(loadRaces, 5000);
  }
})();
