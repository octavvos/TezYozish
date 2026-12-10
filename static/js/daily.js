/* Kunlik musobaqa: bugungi matn, urinishlar va kunlik reyting */
(() => {
  const $ = (id) => document.getElementById(id);
  const els = {
    lang: $("dailyLang"),
    date: $("dailyDate"),
    left: $("dailyLeft"),
    restart: $("dailyRestart"),
    title: $("dailyTitle"),
    display: $("textDisplay"),
    input: $("typeInput"),
    wpm: $("statWpm"),
    acc: $("statAcc"),
    time: $("statTime"),
    rank: $("statRank"),
    fill: $("progressFill"),
    resultCard: $("resultCard"),
    resWpm: $("resWpm"),
    resAcc: $("resAcc"),
    again: $("againBtn"),
    notice: $("resultNotice"),
    body: $("dailyBody"),
    empty: $("dailyEmpty"),
    yCard: $("yesterdayCard"),
    yTitle: $("yesterdayTitle"),
    yList: $("yesterdayList"),
  };

  let data = null;
  let engine = null;
  let secondsLeft = 0;
  let loadedAt = 0;

  els.lang.value = currentLang;
  Sound.bindToggle($("soundToggle"));

  function updateLive(e) {
    const metrics = liveMetrics(e.correct, e.errors, e.elapsedSeconds());
    els.fill.style.width = (e.correct / e.text.length) * 100 + "%";
    els.acc.textContent = (e.typedLength ? metrics.accuracy : 100) + "%";
    els.wpm.textContent = metrics.wpm;
  }

  function tick() {
    if (engine) els.time.textContent = TZ.formatTime(engine.elapsedSeconds());
    if (data) {
      const left = Math.max(0, secondsLeft - (Date.now() - loadedAt) / 1000);
      const h = Math.floor(left / 3600);
      const m = Math.floor((left % 3600) / 60);
      els.left.textContent = t("daily_left", { t: h + ":" + String(m).padStart(2, "0") });
      if (left <= 0) {
        secondsLeft = Infinity; // yangi kun boshlandi — bir marta qayta yuklaymiz
        load();
      }
    }
  }

  function renderRanking() {
    if (!data) return;
    els.date.textContent = data.date;
    els.title.textContent = data.text.title;
    els.rank.textContent = data.me ? "#" + data.me.rank : "—";

    els.body.innerHTML = "";
    els.empty.classList.toggle("hidden", data.rows.length > 0);
    data.rows.forEach((row) => {
      const tr = document.createElement("tr");
      if (row.is_me) tr.className = "me-row";
      const medal = row.rank <= 3 ? ["🥇", "🥈", "🥉"][row.rank - 1] + " " : "";
      tr.innerHTML =
        '<td class="num">' + medal + row.rank + "</td>" +
        "<td>" + TZ.escapeHtml(row.username) + (row.is_me ? " (" + TZ.escapeHtml(t("lb_you")) + ")" : "") + "</td>" +
        '<td class="num">' + row.best_wpm + " <span class=\"muted\">· " + row.accuracy + "%</span></td>";
      els.body.appendChild(tr);
    });

    const y = data.yesterday;
    els.yCard.classList.toggle("hidden", !(y && y.winners.length));
    if (y && y.winners.length) {
      els.yTitle.textContent = y.date + " · " + y.title;
      els.yList.innerHTML = "";
      y.winners.forEach((w) => {
        const li = document.createElement("li");
        li.innerHTML =
          ["🥇", "🥈", "🥉"][w.rank - 1] + " <strong>" + TZ.escapeHtml(w.username) + "</strong> — " +
          w.best_wpm + " " + TZ.escapeHtml(t("wpm_unit"));
        els.yList.appendChild(li);
      });
    }
  }

  function startText() {
    els.resultCard.classList.add("hidden");
    if (!engine) {
      engine = new TypingEngine(data.text.body, {
        display: els.display,
        input: els.input,
        onChange: updateLive,
        onFinish: finish,
      });
    } else {
      engine.reset(data.text.body);
    }
    updateLive(engine);
    engine.focus();
  }

  async function load() {
    try {
      data = await TZ.api("/api/daily/?lang=" + encodeURIComponent(els.lang.value));
      secondsLeft = data.seconds_left;
      loadedAt = Date.now();
      renderRanking();
      startText();
    } catch (error) {
      TZ.toast(error.message, "error");
    }
  }

  async function refreshRanking() {
    if (document.hidden || !data) return;
    try {
      const fresh = await TZ.api("/api/daily/?lang=" + encodeURIComponent(els.lang.value));
      if (fresh.text.id !== data.text.id) return load();
      data = fresh;
      renderRanking();
    } catch (error) {
      /* keyingi safar */
    }
  }

  async function finish(e) {
    const seconds = Math.max(e.elapsedSeconds(), 0.5);
    const local = liveMetrics(e.text.length, e.errors, seconds);
    els.resWpm.textContent = local.wpm;
    els.resAcc.textContent = local.accuracy + "%";
    els.resultCard.classList.remove("hidden");
    els.notice.className = "notice";
    els.notice.textContent = "";
    Sound.play("finish");

    await TZ.ready();
    if (!TZ.state.user || !TZ.state.user.authenticated) {
      els.notice.innerHTML =
        TZ.escapeHtml(t("daily_guest")) + ' <a href="/login/?next=/daily/">' + TZ.escapeHtml(t("login")) + "</a>";
      return;
    }

    try {
      const saved = await TZ.api("/api/sessions/", {
        method: "POST",
        body: { text_id: data.text.id, correct_chars: e.text.length, errors: e.errors, seconds, mode: "daily" },
      });
      els.resWpm.textContent = saved.wpm;
      els.resAcc.textContent = saved.accuracy + "%";
      const before = data.me ? data.me.best_wpm : 0;
      await refreshRanking();
      els.notice.className = "notice success";
      if (saved.wpm > before) FX.confetti();
      els.notice.textContent =
        saved.wpm > before && data.me
          ? t("daily_new_best", { n: data.me.rank })
          : t("daily_saved", { n: data.me ? data.me.rank : "—" });
      TZ.announceBadges(saved.new_badges);
    } catch (error) {
      els.notice.textContent = error.message;
      if (error.code === "daily_expired") load();
    }
  }

  els.lang.addEventListener("change", load);
  els.restart.addEventListener("click", () => data && startText());
  els.again.addEventListener("click", () => data && startText());
  els.display.addEventListener("click", () => engine && engine.focus());
  document.addEventListener("langchange", renderRanking);

  setInterval(tick, 500);
  setInterval(refreshRanking, 15000);
  load();
})();
