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
  };

  /* 15 ta o'yinchi uchun bir-biridan farq qiladigan mashina ranglari */
  const CAR_COLORS = [
    "#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7",
    "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
    "#06b6d4", "#e11d48", "#8b5cf6", "#eab308", "#0ea5e9",
  ];

  function carSvg(color) {
    return (
      '<svg viewBox="0 0 64 28" width="46" height="20" aria-hidden="true">' +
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
        onChange: () => queueProgress(false),
        onFinish: () => queueProgress(true),
      });
      engine.setEnabled(false);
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
      lane.querySelector(".car").style.left = "calc((100% - 46px) * " + (percent / 100).toFixed(4) + ")";
      const wpmEl = lane.querySelector(".lane-wpm");
      if (p.finished) wpmEl.textContent = "#" + p.position;
      else wpmEl.textContent = race.status === "waiting" ? "" : Math.round(percent) + "%";
    });

    existing.forEach((el, id) => {
      if (!keep.has(id)) el.remove();
    });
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
    if (finished) renderResults();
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

  function renderResults() {
    els.finishTitle.textContent = t("room_finished");
    els.resultList.innerHTML = "";
    sortPlayers(race.participants).forEach((p) => {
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
      if (mine.finished && mine.position && mine.position <= 3) {
        FX.confetti({ count: mine.position === 1 ? 200 : 110 });
      }
    }

    if (race.status === "running" && live) {
      const remaining = (started + race.time_limit * 1000 - now) / 1000;
      els.raceTimer.textContent = t("room_time_left", { t: TZ.formatTime(remaining) });
    } else if (race.status === "waiting") {
      els.raceTimer.textContent = statusLabel("waiting");
    } else {
      els.raceTimer.textContent = "";
    }

    const canType = Boolean(mine) && live && !(mine && mine.finished);
    if (canType && engine.input.disabled && !engine.done) {
      engine.setEnabled(true);
      engine.focus();
    } else if (!canType) {
      engine.setEnabled(false);
    }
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
