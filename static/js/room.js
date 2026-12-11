/* Poyga xonasi: holat, sanoq, yozish va jonli progress */
(async () => {
  const $ = (id) => document.getElementById(id);
  const root = $("roomRoot");
  const code = root.dataset.code;
  const els = {
    notFound: $("roomNotFound"),
    body: $("roomBody"),
    code: $("roomCode"),
    status: $("roomStatus"),
    startBtn: $("startBtn"),
    leaveBtn: $("leaveBtn"),
    joinPanel: $("joinPanel"),
    joinBtn: $("joinBtn"),
    waitPanel: $("waitPanel"),
    waitText: $("waitText"),
    countdownPanel: $("countdownPanel"),
    countdownNum: $("countdownNum"),
    countdownLabel: $("countdownLabel"),
    racePanel: $("racePanel"),
    raceTitle: $("raceTitle"),
    raceTimer: $("raceTimer"),
    raceDisplay: $("raceDisplay"),
    raceInput: $("raceInput"),
    finishPanel: $("finishPanel"),
    finishTitle: $("finishTitle"),
    resultList: $("resultList"),
    playerList: $("playerList"),
    track: $("raceTrack"),
    grace: $("graceBanner"),
    roomName: $("roomName"),
    line: $("raceLine"),
    podium: $("podium"),
    restTitle: $("restTitle"),
    fullBtn: $("fullBtn"),
    hudWpm: $("hudWpm"),
    hudAcc: $("hudAcc"),
    hudPlace: $("hudPlace"),
  };

  /* 15 ta o'yinchi uchun bir-biridan farq qiladigan mashina ranglari */
  const CAR_COLORS = [
    "#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7",
    "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
    "#06b6d4", "#e11d48", "#8b5cf6", "#eab308", "#0ea5e9",
  ];

  function carSvg(color) {
    return (
      '<svg viewBox="0 0 64 28" aria-hidden="true">' +
      '<path d="M4 18 L8 10 Q10 7 14 7 L34 7 Q38 7 41 10 L47 15 L58 16 Q62 17 62 21 L62 22 L2 22 L2 20 Q2 18 4 18 Z" fill="' + color + '"/>' +
      '<path d="M15 9 L30 9 L30 15 L11 15 Z M33 9 L36 9 Q38 9 40 11 L44 15 L33 15 Z" fill="rgba(255,255,255,0.75)"/>' +
      '<circle cx="15" cy="22" r="5" fill="#111827"/><circle cx="15" cy="22" r="2" fill="#9ca3af"/>' +
      '<circle cx="49" cy="22" r="5" fill="#111827"/><circle cx="49" cy="22" r="2" fill="#9ca3af"/>' +
      "</svg>"
    );
  }

  function colorFor(p) {
    const index = race.participants.indexOf(p);
    return CAR_COLORS[(index < 0 ? 0 : index) % CAR_COLORS.length];
  }

  let race = null;
  let serverOffset = 0; // serverning vaqti - brauzer vaqti (ms)
  let engine = null;
  let lastSent = { correct: -1, errors: -1 };
  let sendTimer = null;
  let pollTimer = null;
  let stopped = false;
  let socket = null;
  let socketLive = false;
  let reconnectDelay = 1000;
  let lastSettleAsk = 0;

  const POLL_FAST = 900; // WebSocket ishlamasa
  const POLL_SLOW = 5000; // WebSocket ishlasa — faqat zaxira

  const serverNow = () => Date.now() + serverOffset;

  /* Ovoz: sanoqdagi har soniya, start, finish */
  let lastCountdown = null;
  let wentLive = false;
  let finishSoundPlayed = false;
  let soundReady = false; // birinchi yuklanishdagi holat uchun ovoz chalinmaydi
  Sound.bindToggle($("soundToggle"));
  const startedMs = () => (race && race.started_at ? new Date(race.started_at).getTime() : 0);

  function statusLabel(status) {
    return t("status_" + status);
  }

  function me() {
    return race ? race.participants.find((p) => p.is_me) : null;
  }

  /* ---------- Holat ---------- */

  async function fetchState() {
    try {
      applyState(await TZ.api("/api/races/" + encodeURIComponent(code) + "/"));
    } catch (error) {
      if (error.status === 404) {
        els.notFound.classList.remove("hidden");
        els.body.classList.add("hidden");
        stopPolling();
        return;
      }
      TZ.toast(error.message, "error");
    }
  }

  /* WebSocket holati hamma uchun bir xil keladi — "men"ni shu yerda belgilaymiz */
  function personalize(state) {
    const myName = TZ.state.user && TZ.state.user.username;
    state.participants.forEach((p) => {
      p.is_me = p.username === myName;
    });
    state.is_host = state.host === myName;
    state.is_member = state.participants.some((p) => p.is_me);
    return state;
  }

  function applyState(state) {
    race = personalize(state);
    serverOffset = new Date(state.server_time).getTime() - Date.now();
    els.notFound.classList.add("hidden");
    els.body.classList.remove("hidden");

    if (!engine && race.text) {
      els.raceTitle.textContent = race.title + " · " + (LANG_NAMES[race.lang] || race.lang);
      engine = new TypingEngine(race.text, {
        display: els.raceDisplay,
        input: els.raceInput,
        onChange: () => {
          queueProgress(false);
          followCursor();
          updateHud();
        },
        onFinish: () => {
          queueProgress(true);
          followCursor();
        },
      });
      engine.setEnabled(false);
      followCursor();
    }

    if (race.status === "finished") {
      stopPolling();
      if (socket) socket.close();
    }
    renderControls();
    renderPlayers();
    renderTrack();
    tick();
  }

  /* ---------- Mashina trassasi ---------- */

  function renderTrack() {
    const total = race.total_chars;
    const lanes = race.participants;
    // Ishtirokchi kam bo'lsa yo'laklar va mashinalar kattaroq
    // Tor ekranda (telefon) mashina yo'lga sig'ishi uchun balandlik eniga qarab ham cheklanadi
    const width = els.track.clientWidth || 800;
    const laneH = Math.round(Math.max(26, Math.min(62, 460 / Math.max(lanes.length, 1), width / 9)));
    els.track.style.setProperty("--lane-h", laneH + "px");
    // Bo'lak (lane) elementlarini qayta ishlatamiz, shunda mashinalar silliq harakatlanadi
    const existing = new Map([...els.track.querySelectorAll(".lane")].map((el) => [el.dataset.id, el]));
    const keep = new Set();

    lanes.forEach((p, i) => {
      const id = String(p.username);
      keep.add(id);
      let lane = existing.get(id);
      if (!lane) {
        lane = document.createElement("div");
        lane.className = "lane";
        lane.dataset.id = id;
        lane.innerHTML =
          '<span class="lane-name"></span>' +
          '<div class="lane-road"><div class="car"></div><span class="finish-flag"></span></div>' +
          '<span class="lane-wpm"></span>';
        lane.querySelector(".car").innerHTML = carSvg(CAR_COLORS[i % CAR_COLORS.length]);
      }
      els.track.appendChild(lane); // tartibni saqlaydi

      const percent = total ? Math.min((p.correct / total) * 100, 100) : 0;
      lane.classList.toggle("me", Boolean(p.is_me));
      lane.classList.toggle("done", Boolean(p.finished));
      lane.querySelector(".lane-name").textContent = p.username + (p.is_me ? " ★" : "");
      lane.querySelector(".lane-name").style.color = colorFor(p);
      lane.querySelector(".car").style.left = "calc((100% - var(--car-w)) * " + (percent / 100).toFixed(4) + ")";
      const wpmEl = lane.querySelector(".lane-wpm");
      if (p.finished) wpmEl.innerHTML = "<b>#" + p.position + "</b> " + Math.round(p.wpm);
      else wpmEl.textContent = race.status === "waiting" ? "" : liveWpm(p) + " · " + Math.round(percent) + "%";
    });

    existing.forEach((el, id) => {
      if (!keep.has(id)) el.remove();
    });
  }

  // Boshqa o'yinchining hozirgi tezligi (so'z/daq): yozgan belgilar / o'tgan vaqt
  function liveWpm(p) {
    if (race.status === "finished") return Math.round(p.wpm); // yakuniy natija
    const started = startedMs();
    const ms = serverNow() - started;
    if (!started || ms < 1500) return 0;
    return Math.round(p.correct / 5 / (ms / 60000));
  }

  // Matndan 2 qator ko'rinadi: kursor turgan qator doim tepada, keyingi qator ostida
  function followCursor() {
    const box = els.raceDisplay;
    const cur = box.querySelector(".cur");
    if (!cur) return;
    const line = parseFloat(getComputedStyle(box).lineHeight) || 40;
    const row = Math.floor(cur.offsetTop / line);
    const maxRow = Math.max(0, Math.round(box.scrollHeight / line) - 2);
    const top = Math.min(row, maxRow) * line;
    if (Math.abs(box.scrollTop - top) > 1) box.scrollTo({ top, behavior: "smooth" });
  }

  function myPlace() {
    const mine = me();
    if (!mine) return null;
    return sortPlayers(race.participants).indexOf(mine) + 1;
  }

  function updateHud() {
    if (!engine || !race) return;
    const mine = me();
    const started = startedMs();
    const live = race.status === "running" && serverNow() >= started;
    let wpm = 0;
    let acc = 100;
    if (mine && mine.finished) {
      wpm = mine.wpm;
      acc = mine.accuracy;
    } else if (live) {
      const m = liveMetrics(engine.correct, engine.errors, (serverNow() - started) / 1000);
      wpm = Math.round(m.wpm);
      acc = engine.correct + engine.errors ? Math.round(m.accuracy) : 100;
    }
    els.hudWpm.textContent = wpm;
    els.hudAcc.textContent = acc + "%";
    const place = myPlace();
    els.hudPlace.textContent = place && race.status !== "waiting" ? place + " / " + race.participants.length : "—";
  }

  /* ---------- Progress yuborish ---------- */

  function queueProgress(immediate) {
    if (!engine) return;
    if (immediate) {
      clearTimeout(sendTimer);
      sendTimer = null;
      sendProgress();
      return;
    }
    if (sendTimer) return;
    sendTimer = setTimeout(() => {
      sendTimer = null;
      sendProgress();
    }, 250);
  }

  async function sendProgress() {
    const correct = engine.correct;
    const errors = engine.errors;
    if (correct === lastSent.correct && errors === lastSent.errors) return;
    lastSent = { correct, errors };
    if (socketLive) {
      socket.send(JSON.stringify({ type: "progress", correct, errors }));
      // O'zimizni darhol yangilaymiz, server javobini kutmasdan
      const mine = me();
      if (mine && race.status === "running") {
        mine.correct = Math.max(mine.correct, correct);
        renderPlayers();
        renderTrack();
      }
      return;
    }
    try {
      applyState(
        await TZ.api("/api/races/" + encodeURIComponent(code) + "/progress/", {
          method: "POST",
          body: { correct, errors },
        })
      );
    } catch (error) {
      lastSent = { correct: -1, errors: -1 };
      if (error.code === "not_started") return;
      TZ.toast(error.message, "error");
    }
  }

  /* ---------- Tugmalar ---------- */

  async function runAction(path, method) {
    try {
      const state = await TZ.api("/api/races/" + encodeURIComponent(code) + "/" + path + "/", { method });
      if (path === "leave") {
        window.location.href = "/races/";
        return;
      }
      applyState(state);
    } catch (error) {
      TZ.toast(error.message, "error");
    }
  }

  /* ---------- Ko'rinish ---------- */

  function renderControls() {
    const mine = me();
    const waiting = race.status === "waiting";
    const running = race.status === "running";
    const finished = race.status === "finished";

    els.code.textContent = race.code;
    els.roomName.textContent = race.name || "";
    els.roomName.classList.toggle("hidden", !race.name);
    // Ishtirokchilar ro'yxati faqat poyga boshlanishidan oldin ko'rinadi
    root.classList.toggle("started", !waiting);
    els.status.textContent = statusLabel(race.status);
    els.status.className = "pill" + (running ? " live" : "");

    els.startBtn.classList.toggle("hidden", !(waiting && race.is_host));
    els.startBtn.disabled = race.participants.length < race.min_players;
    els.leaveBtn.classList.toggle("hidden", !(waiting && race.is_member));
    els.joinPanel.classList.toggle("hidden", !(waiting && !race.is_member));

    els.waitPanel.classList.toggle("hidden", !(waiting && race.is_member));
    els.waitText.textContent = race.is_host
      ? t("room_waiting", { n: race.min_players })
      : t("room_waiting_host");

    els.racePanel.classList.toggle("hidden", finished);
    els.finishPanel.classList.toggle("hidden", !finished);
    if (finished) {
      renderResults();
      celebratePodium();
    }
    els.raceInput.placeholder = mine ? t("type_here") : "";
  }

  function renderPlayers() {
    const total = race.total_chars;
    const sorted = sortPlayers(race.participants);
    els.playerList.innerHTML = "";

    sorted.forEach((p) => {
      const percent = total ? Math.min((p.correct / total) * 100, 100) : 0;
      const showWpm = p.finished || race.status === "finished";
      const you = p.is_me ? " (" + t("room_you") + ")" : "";
      const row = document.createElement("div");
      row.className = "player" + (p.is_me ? " me" : "") + (p.finished ? " finished" : "");
      row.style.borderLeft = "4px solid " + colorFor(p);
      row.innerHTML =
        '<div class="player-top">' +
        '<span class="name">' + TZ.escapeHtml(p.username + you) + "</span>" +
        (p.finished ? '<span class="pos">' + TZ.escapeHtml(t("room_position", { n: p.position })) + "</span>" : "") +
        "</div>" +
        '<div class="rank-bar"><div style="width:' + percent.toFixed(1) + '%"></div></div>' +
        '<div class="player-meta"><span>' + p.correct + " / " + total + " " + TZ.escapeHtml(t("chars_unit")) + "</span>" +
        "<span>" + (showWpm ? p.wpm + " " + TZ.escapeHtml(t("wpm_unit")) : "") + "</span></div>";
      els.playerList.appendChild(row);
    });
  }

  // 1-2-3 o'rinlar shohsupada, qolganlar ro'yxatda
  function renderResults() {
    els.finishTitle.textContent = t("room_finished");
    const sorted = sortPlayers(race.participants);
    const top = sorted.slice(0, 3);
    const medals = ["🥇", "🥈", "🥉"];
    // Shohsupa tartibi: 2-o'rin, 1-o'rin, 3-o'rin
    const order = [1, 0, 2].filter((i) => top[i]);
    els.podium.innerHTML = order
      .map((i) => {
        const p = top[i];
        const done = p.finished ? "" : '<span class="podium-note">' + p.correct + " / " + race.total_chars + "</span>";
        return (
          '<div class="podium-place place-' + (i + 1) + (p.is_me ? " me" : "") + '">' +
          '<div class="podium-medal">' + medals[i] + "</div>" +
          '<div class="podium-car">' + carSvg(colorFor(p)) + "</div>" +
          '<div class="podium-name">' + TZ.escapeHtml(p.username) + (p.is_me ? " ★" : "") + "</div>" +
          '<div class="podium-stats"><b>' + Math.round(p.wpm) + "</b> " + TZ.escapeHtml(t("wpm_unit")) + " · " + Math.round(p.accuracy) + "%</div>" +
          done +
          '<div class="podium-step"><span>' + (i + 1) + "</span></div>" +
          "</div>"
        );
      })
      .join("");

    const rest = sorted.slice(3);
    els.restTitle.classList.toggle("hidden", rest.length === 0);
    els.resultList.innerHTML = "";
    rest.forEach((p) => {
      const li = document.createElement("li");
      li.innerHTML =
        TZ.escapeHtml(p.username) +
        " — " +
        (p.finished ? TZ.escapeHtml(t("room_position", { n: p.position })) : p.correct + " / " + race.total_chars) +
        ' <span>· ' + p.wpm + " " + TZ.escapeHtml(t("wpm_unit")) + " · " + p.accuracy + "%</span>";
      els.resultList.appendChild(li);
    });
  }

  function sortPlayers(players) {
    return [...players].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return (a.position || 99) - (b.position || 99);
      return b.correct - a.correct || a.errors - b.errors;
    });
  }

  /* Har 200 ms: sanoq, taymer va yozish holati */
  function tick() {
    if (!race || !engine) return;
    const now = serverNow();
    const mine = me();
    const started = startedMs();
    const counting = race.status === "running" && now < started;
    const live = race.status === "running" && now >= started;

    els.countdownPanel.classList.toggle("hidden", !counting);
    els.track.classList.toggle("live", live && !(mine && mine.finished));
    if (counting) {
      const n = Math.max(1, Math.ceil((started - now) / 1000));
      els.countdownNum.textContent = n;
      if (n !== lastCountdown) {
        lastCountdown = n;
        if (soundReady) Sound.play("tick");
      }
    }
    if (live && !wentLive && soundReady) {
      wentLive = true;
      // Sahifa poyga o'rtasida ochilgan bo'lsa "start" ovozi kerak emas
      if (now - started < 2000) Sound.play("go");
    }
    if (soundReady && !finishSoundPlayed && mine && (mine.finished || race.status === "finished")) {
      finishSoundPlayed = true;
      Sound.play(mine.finished ? "finish" : "lose");
      if (mine.finished) showWin(mine);
    }

    const endsAt = race.ends_at ? new Date(race.ends_at).getTime() : started + race.time_limit * 1000;
    const remaining = Math.max(0, (endsAt - now) / 1000);
    if (race.status === "running" && live) {
      els.raceTimer.textContent = "⏱ " + TZ.formatTime(remaining);
      els.raceTimer.classList.toggle("urgent", remaining <= 15);
    } else if (race.status === "waiting") {
      els.raceTimer.textContent = statusLabel("waiting");
    } else {
      els.raceTimer.textContent = "";
    }

    // Birinchi mashina marraga yetdi: qolganlarga 45 soniya
    const leader = race.participants.find((p) => p.finished && p.position === 1);
    const graceOn = race.status === "running" && live && Boolean(leader);
    els.grace.classList.toggle("hidden", !graceOn);
    if (graceOn) {
      const timeText = TZ.formatTime(remaining);
      els.grace.innerHTML =
        "🏁 " +
        TZ.escapeHtml(
          mine && mine.finished ? t("room_grace_me", { t: timeText }) : t("room_grace", { name: leader.username, t: timeText })
        ) +
        '<span class="race-grace-bar"><i style="width:' +
        Math.min(100, (remaining / (race.finish_grace || 45)) * 100).toFixed(1) +
        '%"></i></span>';
    }
    // Vaqt tugagach serverdan yakuniy holatni so'raymiz (u poygani yopadi)
    if (race.status === "running" && live && remaining <= 0 && now - lastSettleAsk > 2000) {
      lastSettleAsk = now;
      fetchState();
    }

    const racing = Boolean(mine) && race.status === "running";
    document.body.classList.toggle("race-wide", racing);
    root.classList.toggle("racing", racing);
    updateHud();

    const canType = Boolean(mine) && live && !(mine && mine.finished);
    if (canType && engine.input.disabled && !engine.done) {
      engine.setEnabled(true);
      engine.focus();
    } else if (!canType) {
      engine.setEnabled(false);
    }
  }

  /* ---------- Tantana: marraga yetganda va poyga yakunida ---------- */
  const GOLD = ["#ffd54a", "#ffc53d", "#f59e0b", "#fff3b0", "#ffe08a", "#ffffff"];
  const MEDAL = { 1: "🏆", 2: "🥈", 3: "🥉" };

  function showWin(p) {
    const place = p.position || 0;
    const top3 = place >= 1 && place <= 3;
    const box = document.createElement("div");
    box.className = "win-overlay place-" + (top3 ? place : "x");
    box.innerHTML =
      '<div class="win-card">' +
      '<div class="win-rays"></div>' +
      '<div class="win-icon">' + (MEDAL[place] || "🏁") + "</div>" +
      '<div class="win-title">' +
      TZ.escapeHtml(place === 1 ? t("room_win_1") : top3 ? t("room_win_n", { n: place }) : t("room_win_done", { n: place })) +
      "</div>" +
      '<div class="win-sub">' + TZ.escapeHtml(t("room_win_sub", { wpm: Math.round(p.wpm), acc: Math.round(p.accuracy) })) + "</div>" +
      "</div>";
    els.body.appendChild(box);
    const close = () => {
      box.classList.add("out");
      setTimeout(() => box.remove(), 400);
    };
    box.addEventListener("click", close);
    setTimeout(close, place === 1 ? 5200 : 3800);
    if (place === 1) {
      // G'olibga oltin zarlar: ikki yondan otiladi va tepadan yog'adi
      FX.confetti({ count: 220, colors: GOLD });
      setTimeout(() => FX.confetti({ count: 160, rain: true, colors: GOLD, duration: 5200 }), 250);
      setTimeout(() => FX.confetti({ count: 140, colors: GOLD, spread: 1.2 }), 1200);
    } else if (top3) {
      FX.confetti({ count: 130 });
      setTimeout(() => FX.confetti({ count: 90, rain: true, duration: 4200 }), 300);
    }
  }

  // Poyga tugaganda shohsupa ochiladi — hammaga zarlar yog'adi
  let podiumCelebrated = false;
  function celebratePodium() {
    if (podiumCelebrated || !soundReady) return;
    podiumCelebrated = true;
    setTimeout(() => FX.confetti({ count: 170, rain: true, colors: GOLD, duration: 5000 }), 600);
  }

  function stopPolling() {
    stopped = true;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  }

  function schedulePoll() {
    if (stopped) return;
    clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      if (!document.hidden) await fetchState();
      schedulePoll();
    }, socketLive ? POLL_SLOW : POLL_FAST);
  }

  /* ---------- WebSocket ---------- */

  function applyPlayer(player) {
    if (!race) return;
    const index = race.participants.findIndex((p) => p.username === player.username);
    if (index < 0) return;
    const mine = race.participants[index];
    // O'z progressimizni orqaga qaytarmaymiz (tarmoq kechikishi)
    if (mine.is_me) player.correct = Math.max(player.correct, mine.correct);
    race.participants[index] = Object.assign({}, mine, player, { is_me: mine.is_me });
    renderPlayers();
    renderTrack();
  }

  function connectSocket() {
    if (!("WebSocket" in window) || stopped) return;
    const scheme = location.protocol === "https:" ? "wss://" : "ws://";
    socket = new WebSocket(scheme + location.host + "/ws/races/" + encodeURIComponent(code) + "/");

    socket.addEventListener("open", () => {
      socketLive = true;
      reconnectDelay = 1000;
      schedulePoll();
    });
    socket.addEventListener("message", (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (e) {
        return;
      }
      if (msg.type === "state") applyState(msg.state);
      else if (msg.type === "progress") applyPlayer(msg.player);
      else if (msg.type === "deleted") fetchState();
    });
    socket.addEventListener("close", () => {
      const wasLive = socketLive;
      socketLive = false;
      socket = null;
      if (stopped) return;
      if (wasLive) schedulePoll(); // tezkor polling'ga qaytamiz
      setTimeout(connectSocket, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 15000);
    });
  }

  /* ---------- Ishga tushirish ---------- */

  /* To'liq ekran: sarlavha va boshqa narsalar yashirinadi, poyga butun ekranni egallaydi */
  function syncFullBtn() {
    const on = Boolean(document.fullscreenElement);
    els.fullBtn.textContent = on ? "🗗" : "⛶";
    els.fullBtn.title = t("room_fullscreen");
    els.body.classList.toggle("is-full", on);
  }
  if (document.documentElement.requestFullscreen) {
    els.fullBtn.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await els.body.requestFullscreen();
      } catch (e) {
        /* brauzer ruxsat bermasa — oddiy rejimda qolamiz */
      }
      if (engine) engine.focus();
    });
    document.addEventListener("fullscreenchange", syncFullBtn);
    syncFullBtn();
  } else {
    els.fullBtn.classList.add("hidden");
  }

  els.startBtn.addEventListener("click", () => runAction("start", "POST"));
  els.leaveBtn.addEventListener("click", () => runAction("leave", "POST"));
  els.joinBtn.addEventListener("click", () => runAction("join", "POST"));
  els.raceDisplay.addEventListener("click", () => engine && engine.focus());
  document.addEventListener("langchange", () => {
    if (race) {
      renderControls();
      renderPlayers();
      renderTrack();
      tick();
    }
  });

  await TZ.ready();
  if (!TZ.state.user || !TZ.state.user.authenticated) {
    window.location.href = "/login/?next=" + encodeURIComponent("/races/" + code + "/");
    return;
  }

  await fetchState();
  if (race) {
    const mine = me();
    finishSoundPlayed = race.status === "finished" || Boolean(mine && mine.finished);
    wentLive = race.status === "running" && serverNow() >= startedMs() + 2000;
  }
  soundReady = true;
  if (!stopped) {
    schedulePoll();
    connectSocket();
  }
  setInterval(tick, 200);
})();
