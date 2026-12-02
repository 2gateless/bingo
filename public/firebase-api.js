// Firebase Realtime Database 연동 백엔드 어댑터
// - FIREBASE_CONFIG.databaseURL (또는 앱 내 설정에 저장된 URL)이 있으면 Firebase로 실시간 동기화합니다.
// - 설정이 비어 있으면 local-api.js(체험 모드) 또는 로컬 Node 서버가 그대로 동작합니다.
(() => {
  const SAVED_URL_KEY = "sarangbang_firebase_url";
  const GAME_TYPES = ["sudoku", "crossword", "tetris", "bingo"];
  const GAME_LABELS = { sudoku: "스도쿠", crossword: "십자말풀이", tetris: "테트리스", bingo: "빙고" };
  const BINGO_MIN_ONLINE = 3;
  const MAX_CALLS_PER_USER = 2;
  const BINGO_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  function getActiveConfig() {
    const base = window.FIREBASE_CONFIG || {};
    const savedUrl = (localStorage.getItem(SAVED_URL_KEY) || "").trim();
    const databaseURL = (base.databaseURL || savedUrl || "").trim();
    if (!databaseURL) return null;
    return {
      ...base,
      databaseURL,
      apiKey: base.apiKey || "public-rtdb"
    };
  }

  const cfg = getActiveConfig();
  window.SarangbangBackend = {
    mode: cfg ? "firebase" : "local",
    getSavedFirebaseUrl: () => localStorage.getItem(SAVED_URL_KEY) || (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.databaseURL) || "",
    saveFirebaseUrl: (url) => {
      const cleaned = String(url || "").trim().replace(/\/+$/, "");
      if (cleaned) localStorage.setItem(SAVED_URL_KEY, cleaned);
      else localStorage.removeItem(SAVED_URL_KEY);
      location.reload();
    }
  };

  if (!cfg || typeof window.firebase === "undefined") {
    return;
  }

  // Firebase 초기화
  const app = window.firebase.apps && window.firebase.apps.length
    ? window.firebase.app()
    : window.firebase.initializeApp(cfg);
  const db = app.database();
  const rootRef = db.ref("sarangbang");

  window.__FIREBASE_ACTIVE__ = true;

  // Firebase 키에 허용되지 않는 문자(., #, $, [, ], /) 인코딩
  const encodeKey = (s) => encodeURIComponent(String(s || "")).replace(/\./g, "%2E");
  const normalizeWord = (w) =>
    typeof w === "string"
      ? w.trim().toLowerCase().replace(/[\s~`!@#$%^&*()_\-+={}[\]|\\:;"'<>,.?/·•]/g, "")
      : "";
  const cleanWord = (w) => (typeof w === "string" ? w.trim().replace(/\s+/g, " ").slice(0, 14) : "");
  const cleanNick = (n) => (typeof n === "string" ? n.trim().replace(/\s+/g, " ").slice(0, 10) : "");

  let cache = {
    users: {},
    presence: {},
    gameScores: { sudoku: {}, crossword: {}, tetris: {}, bingo: {} },
    scoreHistory: {},
    days: {},
    guestbook: {},
    keywordManualOffset: 0
  };
  let currentNick = "";
  let presenceBoundFor = "";
  let connectedListener = null;
  let initialLoaded = false;

  const readyPromise = new Promise((resolve) => {
    rootRef.on(
      "value",
      (snap) => {
        const val = snap.val() || {};
        cache = {
          users: val.users || {},
          presence: val.presence || {},
          gameScores: {
            sudoku: (val.gameScores && val.gameScores.sudoku) || {},
            crossword: (val.gameScores && val.gameScores.crossword) || {},
            tetris: (val.gameScores && val.gameScores.tetris) || {},
            bingo: (val.gameScores && val.gameScores.bingo) || {}
          },
          scoreHistory: val.scoreHistory || {},
          days: val.days || {},
          guestbook: val.guestbook || {},
          keywordManualOffset: val.keywordManualOffset || 0
        };
        if (!initialLoaded) {
          initialLoaded = true;
          resolve();
        }
        if (currentNick) {
          window.dispatchEvent(new CustomEvent("sarangbang:state", { detail: buildState(currentNick) }));
        }
      },
      (err) => {
        console.error("Firebase 연결 오류:", err);
        if (!initialLoaded) {
          initialLoaded = true;
          resolve();
        }
      }
    );
  });

  function bindPresence(nick) {
    if (!nick || presenceBoundFor === nick) return;
    const connectedRef = db.ref(".info/connected");
    if (connectedListener) {
      connectedRef.off("value", connectedListener);
      connectedListener = null;
    }
    if (presenceBoundFor) {
      const prevRef = rootRef.child("presence").child(encodeKey(presenceBoundFor));
      prevRef.onDisconnect().cancel().catch(() => {});
      prevRef.remove().catch(() => {});
    }
    presenceBoundFor = nick;
    const key = encodeKey(nick);
    const pRef = rootRef.child("presence").child(key);
    connectedListener = (snap) => {
      if (snap.val() === true) {
        pRef.onDisconnect().remove();
        pRef.set({ nickname: nick, at: Date.now() });
      }
    };
    connectedRef.on("value", connectedListener);
  }

  // 백그라운드 전환 시 실시간 DB 연결 일시 중지 (모바일 데이터·배터리 절약)
  let isBgOffline = false;
  function goOfflineForBackground() {
    if (isBgOffline) return;
    isBgOffline = true;
    db.goOffline();
  }
  function goOnlineForForeground() {
    if (!isBgOffline) return;
    isBgOffline = false;
    db.goOnline();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) goOfflineForBackground();
    else goOnlineForForeground();
  });
  window.addEventListener("pagehide", goOfflineForBackground);
  window.addEventListener("pageshow", () => {
    if (!document.hidden) goOnlineForForeground();
  });

  function getMeta() {
    const KB = window.KeywordBank;
    const kst = KB.getKstDateParts(new Date());
    const n = KB.DAILY_KEYWORDS.length;
    const off = cache.keywordManualOffset || 0;
    const keyword = KB.DAILY_KEYWORDS[(((kst.keywordIndex + off) % n) + n) % n];
    return { ...kst, keyword, dayRoundKey: off === 0 ? kst.dateKey : `${kst.dateKey}-r${off}` };
  }

  function getStarterCalledWords(meta) {
    const s = meta.keyword.suggestions || [];
    let h = 0;
    for (const ch of meta.dayRoundKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const a = h % s.length;
    const b = (a + 5 + (h % 7)) % s.length === a ? (a + 1) % s.length : (a + 5 + (h % 7)) % s.length;
    return [s[a], s[b]].map((w) => ({
      word: w,
      norm: normalizeWord(w),
      by: "기본 단어",
      at: 0,
      isStarter: true
    }));
  }

  function getDayData(meta) {
    const raw = (cache.days && cache.days[meta.dayRoundKey]) || {};
    const boardsObj = {};
    Object.values(raw.boards || {}).forEach((b) => {
      if (b && b.nickname) boardsObj[b.nickname] = b;
    });
    const extraCalls = Object.values(raw.calledWords || {});
    const starters = getStarterCalledWords(meta);
    const seen = new Set(starters.map((c) => c.norm));
    const calledWords = [...starters];
    extraCalls
      .sort((a, b) => (a.at || 0) - (b.at || 0))
      .forEach((c) => {
        if (c && c.norm && !seen.has(c.norm)) {
          seen.add(c.norm);
          calledWords.push(c);
        }
      });
    return { boards: boardsObj, calledWords };
  }

  function evaluateDay(day) {
    const boards = day.boards || {};
    const locked = Object.keys(boards).filter((n) => boards[n].locked);
    const counts = {};
    const sample = {};
    locked.forEach((nick) => {
      const seen = new Set();
      (boards[nick].cells || []).forEach((cell) => {
        const nm = normalizeWord(cell);
        if (!nm || seen.has(nm)) return;
        seen.add(nm);
        counts[nm] = (counts[nm] || 0) + 1;
        sample[nm] = sample[nm] || cell;
      });
    });
    const shared = Object.keys(counts).filter((k) => counts[k] >= 2);
    const active = new Set([...day.calledWords.map((c) => c.norm), ...shared]);
    const evals = {};

    Object.keys(boards).forEach((nick) => {
      const b = boards[nick];
      const cells = Array.isArray(b.cells) ? b.cells : Array(9).fill("");
      if (!b.locked) {
        evals[nick] = { nickname: nick, locked: false, cells, matchedMask: Array(9).fill(false), matchedCount: 0, completedLines: [], lineCount: 0 };
        return;
      }
      const mask = cells.map((c) => active.has(normalizeWord(c)));
      const lines = [];
      BINGO_LINES.forEach((ln, i) => { if (ln.every((x) => mask[x])) lines.push(i); });
      evals[nick] = {
        nickname: nick,
        locked: true,
        lockedAt: b.lockedAt || 0,
        callsUsed: b.callsUsed || 0,
        cells,
        matchedMask: mask,
        matchedCount: mask.filter(Boolean).length,
        completedLines: lines,
        lineCount: lines.length,
        firstBingoAt: b.firstBingoAt || (lines.length > 0 ? b.lockedAt || 1 : null)
      };
    });

    let firstNick = null;
    let firstAt = Infinity;
    let maxMatched = 0;
    locked.forEach((n) => {
      const e = evals[n];
      if (e.firstBingoAt && e.firstBingoAt < firstAt) { firstAt = e.firstBingoAt; firstNick = n; }
      maxMatched = Math.max(maxMatched, e.matchedCount);
    });

    const rankings = Object.values(evals).map((e) => {
      e.isFirstBingoWinner = e.nickname === firstNick;
      e.isMostCellsLeader = e.locked && maxMatched > 0 && e.matchedCount === maxMatched;
      e.score = e.locked ? e.matchedCount * 50 + e.lineCount * 100 + (e.isFirstBingoWinner ? 150 : 0) : 0;
      return e;
    });
    rankings.sort((a, b) => (a.locked !== b.locked ? (a.locked ? -1 : 1) : b.score - a.score || b.matchedCount - a.matchedCount));
    rankings.forEach((r, i) => { r.rank = i + 1; });

    return {
      rankings,
      byNick: evals,
      sharedList: shared.map((k) => ({ word: sample[k], norm: k, count: counts[k] })),
      firstNick,
      lockedCount: locked.length
    };
  }

  function buildPresence() {
    const online = new Set();
    Object.values(cache.presence || {}).forEach((p) => {
      if (p && p.nickname) online.add(p.nickname);
    });
    if (currentNick) online.add(currentNick);
    Object.values(cache.users || {}).forEach((u) => {
      if (u && u.isDemo && u.demoOnline) online.add(u.nickname);
    });

    const members = Object.values(cache.users || {})
      .filter((u) => u && u.nickname)
      .map((u) => ({
        nickname: u.nickname,
        online: online.has(u.nickname),
        lastSeenAt: u.lastSeenAt || u.joinedAt || 0,
        isDemo: !!u.isDemo
      }))
      .sort((a, b) => (a.online !== b.online ? (a.online ? -1 : 1) : b.lastSeenAt - a.lastSeenAt));

    return {
      onlineCount: online.size,
      bingoMinOnline: BINGO_MIN_ONLINE,
      bingoUnlocked: online.size >= BINGO_MIN_ONLINE,
      onlineNicknames: [...online],
      members
    };
  }

  function buildLeaderboards(bingoEval) {
    const nicks = new Set();
    Object.values(cache.users || {}).forEach((u) => u && u.nickname && nicks.add(u.nickname));

    const scoreMap = { sudoku: {}, crossword: {}, tetris: {}, bingo: {} };
    GAME_TYPES.forEach((g) => {
      Object.values(cache.gameScores[g] || {}).forEach((entry) => {
        if (entry && entry.nickname) {
          scoreMap[g][entry.nickname] = entry;
          nicks.add(entry.nickname);
        }
      });
    });

    // 오늘 빙고 평가 점수도 반영
    (bingoEval.rankings || []).forEach((r) => {
      if (!r.locked) return;
      const prev = scoreMap.bingo[r.nickname];
      const best = Math.max(prev ? prev.bestScore || 0 : 0, r.score);
      scoreMap.bingo[r.nickname] = {
        nickname: r.nickname,
        bestScore: best,
        lastScore: r.score,
        playCount: prev ? Math.max(1, prev.playCount || 1) : 1,
        lastDetail: `${r.matchedCount}칸 · ${r.lineCount}줄`,
        updatedAt: (prev && prev.updatedAt) || r.lockedAt || Date.now()
      };
      nicks.add(r.nickname);
    });

    const byGame = {};
    GAME_TYPES.forEach((g) => {
      byGame[g] = Object.values(scoreMap[g])
        .filter((r) => (r.bestScore || 0) > 0 || (r.playCount || 0) > 0)
        .sort((a, b) => (b.bestScore || 0) - (a.bestScore || 0) || (b.playCount || 0) - (a.playCount || 0))
        .map((r, i) => ({ ...r, rank: i + 1 }));
    });

    const bestOf = (g, n) => (scoreMap[g][n] && scoreMap[g][n].bestScore) || 0;
    const overall = [...nicks]
      .map((n) => {
        const row = {
          nickname: n,
          sudokuBest: bestOf("sudoku", n),
          crosswordBest: bestOf("crossword", n),
          tetrisBest: bestOf("tetris", n),
          bingoBest: bestOf("bingo", n)
        };
        row.combinedScore = row.sudokuBest + row.crosswordBest + row.tetrisBest + row.bingoBest;
        row.totalPlays = GAME_TYPES.reduce((a, g) => a + ((scoreMap[g][n] && scoreMap[g][n].playCount) || 0), 0);
        return row;
      })
      .sort((a, b) => b.combinedScore - a.combinedScore || b.totalPlays - a.totalPlays)
      .map((r, i) => ({ ...r, rank: i + 1 }));

    const recentFeed = Object.values(cache.scoreHistory || {})
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 12);

    return { overall, byGame, recentFeed };
  }

  function buildState(viewer) {
    const meta = getMeta();
    const day = getDayData(meta);
    const ev = evaluateDay(day);
    const myBoard = viewer ? ev.byNick[viewer] || null : null;
    const canSee = !!(myBoard && myBoard.locked);

    const gbList = Object.values(cache.guestbook || {})
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 60)
      .map((m) => ({
        ...m,
        likes: m.likes ? (Array.isArray(m.likes) ? m.likes : Object.keys(m.likes).map((k) => decodeURIComponent(k))) : []
      }));

    return {
      serverTime: Date.now(),
      firebaseMode: true,
      presence: buildPresence(),
      leaderboards: buildLeaderboards(ev),
      today: {
        dateKey: meta.dateKey,
        dayRoundKey: meta.dayRoundKey,
        year: meta.year,
        month: meta.month,
        day: meta.day,
        secondsUntilMidnight: meta.secondsUntilMidnight,
        keyword: meta.keyword,
        maxPlayersTarget: 7,
        participantCount: Object.keys(day.boards).length,
        lockedCount: ev.lockedCount,
        maxCallsPerUser: MAX_CALLS_PER_USER,
        canSeeAnswers: canSee,
        calledWords: canSee ? day.calledWords : day.calledWords.map((c) => ({ word: "🔒 완성 후 공개", by: c.by, at: c.at, hidden: true })),
        calledWordsTotalCount: day.calledWords.length,
        sharedWords: canSee ? ev.sharedList : [],
        sharedWordsCount: ev.sharedList.length,
        earliestBingoNick: ev.firstNick,
        rankings: ev.rankings.map((r) => ({ ...r, cells: canSee || r.nickname === viewer ? r.cells : r.cells.map(() => "?") })),
        myBoard
      },
      guestbook: gbList,
      hasDemoData: Object.values(cache.users || {}).some((u) => u && u.isDemo)
    };
  }

  async function handleRequest(path, body, query) {
    await readyPromise;
    const nick = cleanNick(body.nickname || query.get("nickname") || "");
    const ok = (data) => ({ status: 200, data });
    const fail = (status, error) => ({ status, data: { error } });

    if (path === "/api/state") {
      if (nick) { currentNick = nick; bindPresence(nick); }
      return ok(buildState(nick));
    }

    if (path === "/api/login") {
      if (!nick) return fail(400, "이름을 입력해 주세요.");
      currentNick = nick;
      bindPresence(nick);
      const key = encodeKey(nick);
      const now = Date.now();
      const prev = cache.users[key] || {};
      await rootRef.child("users").child(key).set({
        nickname: nick,
        joinedAt: prev.joinedAt || now,
        lastSeenAt: now,
        isDemo: false
      });
      return ok({ ok: true, nickname: nick, state: buildState(nick) });
    }

    if (path === "/api/rename") {
      const oldNick = cleanNick(body.oldNickname || body.nickname || "");
      const newNick = cleanNick(body.newNickname || "");
      if (!oldNick) return fail(400, "먼저 입장해 주세요.");
      if (!newNick) return fail(400, "새 닉네임을 입력해 주세요.");
      if (oldNick === newNick) return fail(400, "기존 닉네임과 동일합니다.");

      const oldKey = encodeKey(oldNick);
      const newKey = encodeKey(newNick);
      const hasDupUser = Boolean(cache.users && cache.users[newKey]);
      const hasDupScore = GAME_TYPES.some((g) => Boolean(cache.gameScores[g] && cache.gameScores[g][newKey]));
      if (hasDupUser || hasDupScore) {
        return fail(409, "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해 주세요.");
      }

      const now = Date.now();
      const updates = {};

      // 1) 사용자 정보 이동
      const prevUser = (cache.users && cache.users[oldKey]) || {};
      updates[`users/${newKey}`] = {
        ...prevUser,
        nickname: newNick,
        joinedAt: prevUser.joinedAt || now,
        lastSeenAt: now,
        isDemo: false
      };
      updates[`users/${oldKey}`] = null;
      updates[`presence/${oldKey}`] = null;

      // 2) 리더보드(게임별 점수) 이동
      GAME_TYPES.forEach((g) => {
        const entry = cache.gameScores[g] && cache.gameScores[g][oldKey];
        if (entry) {
          updates[`gameScores/${g}/${newKey}`] = { ...entry, nickname: newNick };
          updates[`gameScores/${g}/${oldKey}`] = null;
        }
      });

      // 3) 최근 점수 기록 닉네임 변경
      Object.entries(cache.scoreHistory || {}).forEach(([k, item]) => {
        if (item && item.nickname === oldNick) {
          updates[`scoreHistory/${k}/nickname`] = newNick;
        }
      });

      // 4) 빙고 보드 및 외친 단어 닉네임 변경
      Object.entries(cache.days || {}).forEach(([dayKey, dayVal]) => {
        if (!dayVal) return;
        if (dayVal.boards && dayVal.boards[oldKey]) {
          updates[`days/${dayKey}/boards/${newKey}`] = { ...dayVal.boards[oldKey], nickname: newNick };
          updates[`days/${dayKey}/boards/${oldKey}`] = null;
        }
        Object.entries(dayVal.calledWords || {}).forEach(([cwKey, cw]) => {
          if (cw && cw.by === oldNick) {
            updates[`days/${dayKey}/calledWords/${cwKey}/by`] = newNick;
          }
        });
      });

      // 5) 인사말(Hello) 작성자 및 좋아요 닉네임 변경
      Object.entries(cache.guestbook || {}).forEach(([k, m]) => {
        if (!m) return;
        if (m.nickname === oldNick) {
          updates[`guestbook/${k}/nickname`] = newNick;
        }
        if (m.likes && m.likes[oldKey]) {
          updates[`guestbook/${k}/likes/${newKey}`] = true;
          updates[`guestbook/${k}/likes/${oldKey}`] = null;
        }
      });

      await rootRef.update(updates);
      currentNick = newNick;
      bindPresence(newNick);
      return ok({ ok: true, nickname: newNick, state: buildState(newNick) });
    }

    if (path === "/api/heartbeat") {
      if (nick) {
        currentNick = nick;
        bindPresence(nick);
        await rootRef.child("users").child(encodeKey(nick)).child("lastSeenAt").set(Date.now());
      }
      return ok({ ok: true, presence: buildPresence() });
    }

    if (path === "/api/score") {
      if (!nick) return fail(400, "먼저 입장해 주세요.");
      if (!["sudoku", "crossword", "tetris"].includes(body.game)) return fail(400, "잘못된 게임입니다.");
      const sc = Math.max(0, Math.min(999999, Math.round(Number(body.score) || 0)));
      if (sc <= 0) return fail(400, "점수가 0점보다 커야 합니다.");

      const key = encodeKey(nick);
      const prev = (cache.gameScores[body.game] && cache.gameScores[body.game][key]) || {};
      const isNewRecord = sc > (prev.bestScore || 0);
      const now = Date.now();
      const detail = String(body.detail || "").slice(0, 60);

      await rootRef.child("gameScores").child(body.game).child(key).set({
        nickname: nick,
        bestScore: isNewRecord ? sc : prev.bestScore || sc,
        totalScore: (prev.totalScore || 0) + sc,
        playCount: (prev.playCount || 0) + 1,
        lastScore: sc,
        lastDetail: detail,
        updatedAt: now,
        isDemo: false
      });

      const histRef = rootRef.child("scoreHistory").push();
      await histRef.set({
        id: histRef.key,
        nickname: nick,
        game: body.game,
        gameLabel: GAME_LABELS[body.game],
        score: sc,
        isNewRecord,
        detail,
        createdAt: now
      });

      return ok({ ok: true, isNewRecord, bestScore: isNewRecord ? sc : prev.bestScore, numericScore: sc, state: buildState(nick) });
    }

    if (path === "/api/board") {
      if (!nick) return fail(400, "먼저 입장해 주세요.");
      const p = buildPresence();
      if (!p.bingoUnlocked) return fail(403, `3명 이상 동시 접속 시 열립니다 (현재 ${p.onlineCount}명)`);
      const meta = getMeta();
      const day = getDayData(meta);
      if (day.boards[nick] && day.boards[nick].locked) return fail(400, "이미 완성하셨습니다.");
      if (!Array.isArray(body.cells) || body.cells.length !== 9) return fail(400, "9칸을 모두 채워 주세요.");

      const cells = body.cells.map(cleanWord);
      if (body.lock) {
        const seen = [];
        for (let i = 0; i < 9; i++) {
          const nm = normalizeWord(cells[i]);
          if (!nm) return fail(400, `${i + 1}번 칸이 비어 있습니다.`);
          if (seen.includes(nm)) return fail(400, `'${cells[i]}' 단어가 중복되었습니다.`);
          seen.push(nm);
        }
      }

      await rootRef.child("days").child(meta.dayRoundKey).child("boards").child(encodeKey(nick)).set({
        nickname: nick,
        cells,
        locked: !!body.lock,
        lockedAt: body.lock ? Date.now() : null,
        callsUsed: 0
      });
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/call-word") {
      const word = cleanWord(body.word);
      const nm = normalizeWord(word);
      if (!nm) return fail(400, "단어를 입력해 주세요.");
      const meta = getMeta();
      const day = getDayData(meta);
      const b = day.boards[nick];
      if (!b || !b.locked) return fail(400, "먼저 빙고판을 완성해 주세요.");
      if ((b.callsUsed || 0) >= MAX_CALLS_PER_USER) return fail(400, "오늘 외칠 기회를 모두 사용했습니다.");
      if (day.calledWords.some((c) => c.norm === nm)) return fail(400, "이미 불린 단어입니다.");

      const callRef = rootRef.child("days").child(meta.dayRoundKey).child("calledWords").push();
      await callRef.set({ word, norm: nm, by: nick, at: Date.now() });
      await rootRef.child("days").child(meta.dayRoundKey).child("boards").child(encodeKey(nick)).child("callsUsed").set((b.callsUsed || 0) + 1);
      return ok({ ok: true, calledWord: word, state: buildState(nick) });
    }

    if (path === "/api/guestbook") {
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      if (!nick || !message) return fail(400, "인사말을 적어 주세요.");
      const msgRef = rootRef.child("guestbook").push();
      await msgRef.set({ id: msgRef.key, nickname: nick, message, createdAt: Date.now() });
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/guestbook/like") {
      if (!nick || !body.messageId) return fail(400, "잘못된 요청입니다.");
      const likeRef = rootRef.child("guestbook").child(body.messageId).child("likes").child(encodeKey(nick));
      const existing = cache.guestbook[body.messageId] && cache.guestbook[body.messageId].likes && cache.guestbook[body.messageId].likes[encodeKey(nick)];
      if (existing) await likeRef.remove();
      else await likeRef.set(true);
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/guestbook/edit") {
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      if (!nick || !body.messageId || !message) return fail(400, "수정할 내용을 입력해 주세요.");
      const target = cache.guestbook && cache.guestbook[body.messageId];
      if (!target) return fail(404, "인사말을 찾을 수 없습니다.");
      if (target.nickname !== nick) return fail(403, "본인이 작성한 글만 수정할 수 있습니다.");
      await rootRef.child("guestbook").child(body.messageId).update({ message, editedAt: Date.now() });
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/guestbook/delete") {
      if (!nick || !body.messageId) return fail(400, "잘못된 요청입니다.");
      const target = cache.guestbook && cache.guestbook[body.messageId];
      if (!target) return fail(404, "인사말을 찾을 수 없습니다.");
      if (target.nickname !== nick) return fail(403, "본인이 작성한 글만 삭제할 수 있습니다.");
      await rootRef.child("guestbook").child(body.messageId).remove();
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/demo/populate") {
      const meta = getMeta();
      const s = meta.keyword.suggestions;
      const now = Date.now();
      const friends = [
        { nickname: "김철수", online: true, scores: [920, 780, 1150], picks: [0, 1, 2, 4, 6, 8, 9, 11, 13], call: s[0], msg: "오늘 비 오는데 무릎은 괜찮나?" },
        { nickname: "박영수", online: true, scores: [1080, 940, 860], picks: [1, 3, 5, 0, 7, 9, 10, 12, 14], call: s[3], msg: "점심은 뭐 먹었어?" }
      ];
      for (let i = 0; i < friends.length; i++) {
        const f = friends[i];
        if (f.nickname === nick) continue;
        const k = encodeKey(f.nickname);
        await rootRef.child("users").child(k).set({ nickname: f.nickname, joinedAt: now, lastSeenAt: now, isDemo: true, demoOnline: f.online });
        for (let gi = 0; gi < 3; gi++) {
          await rootRef.child("gameScores").child(["sudoku", "crossword", "tetris"][gi]).child(k).set({
            nickname: f.nickname, bestScore: f.scores[gi], totalScore: f.scores[gi], playCount: 1, lastScore: f.scores[gi], lastDetail: "체험 기록", updatedAt: now, isDemo: true
          });
        }
        await rootRef.child("days").child(meta.dayRoundKey).child("boards").child(k).set({
          nickname: f.nickname, cells: f.picks.map((x) => s[x % s.length]), locked: true, lockedAt: now, callsUsed: 1, isDemo: true
        });
        await rootRef.child("guestbook").child(`demo-${k}`).set({
          id: `demo-${k}`, nickname: f.nickname, message: f.msg, createdAt: now - i * 60000, isDemo: true
        });
      }
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/demo/clear") {
      for (const [k, u] of Object.entries(cache.users || {})) {
        if (u && u.isDemo) await rootRef.child("users").child(k).remove();
      }
      for (const g of GAME_TYPES) {
        for (const [k, s] of Object.entries(cache.gameScores[g] || {})) {
          if (s && s.isDemo) await rootRef.child("gameScores").child(g).child(k).remove();
        }
      }
      for (const [k, m] of Object.entries(cache.guestbook || {})) {
        if (m && m.isDemo) await rootRef.child("guestbook").child(k).remove();
      }
      return ok({ ok: true, state: buildState(nick) });
    }

    if (path === "/api/topic/next") {
      await rootRef.child("keywordManualOffset").set((cache.keywordManualOffset || 0) + 1);
      return ok({ ok: true, state: buildState(nick) });
    }

    return fail(404, "지원하지 않는 경로입니다.");
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const raw = typeof input === "string" ? input : input && input.url;
    if (raw) {
      const u = new URL(raw, location.href);
      const idx = u.pathname.indexOf("/api/");
      if (idx >= 0) {
        let body = {};
        try { body = init && init.body ? JSON.parse(init.body) : {}; } catch (_) {}
        const { status, data } = await handleRequest(u.pathname.slice(idx), body, u.searchParams);
        return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
      }
    }
    return realFetch(input, init);
  };

  window.EventSource = function FirebaseEventSource() {
    return { addEventListener() {}, removeEventListener() {}, close() {}, onerror: null };
  };
})();
