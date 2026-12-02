// 서버 없는 체험 모드 (GitHub Pages 등 정적 호스팅용)
// - Node 서버(server.js)가 없을 때 /api/* 요청을 가로채 이 기기의 localStorage로 처리합니다.
// - 점수·방명록은 이 기기(브라우저)에만 저장되며, 친구들과 실시간 공유는 되지 않습니다.
(() => {
  if (window.__FIREBASE_ACTIVE__) return;
  const isStaticHost =
    location.protocol === "file:" ||
    /\.github\.io$/i.test(location.hostname) ||
    new URLSearchParams(location.search).get("local") === "1";

  const STORE_KEY = "friends_local_store_v1";
  const GAME_TYPES = ["sudoku", "crossword", "tetris", "bingo"];
  const GAME_LABELS = { sudoku: "스도쿠", crossword: "십자말풀이", tetris: "테트리스", bingo: "추억 빙고" };
  const BINGO_MIN_ONLINE = 3;
  const MAX_CALLS_PER_USER = 2;
  const BINGO_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  let localMode = isStaticHost;
  const realFetch = window.fetch.bind(window);
  const RealEventSource = window.EventSource;

  function normalizeWord(word) {
    if (!word || typeof word !== "string") return "";
    return word.trim().toLowerCase().replace(/[\s~`!@#$%^&*()_\-+={}[\]|\\:;"'<>,.?/·•]/g, "");
  }
  const cleanWord = (w) => (typeof w === "string" ? w.trim().replace(/\s+/g, " ").slice(0, 14) : "");
  const cleanNick = (n) => (typeof n === "string" ? n.trim().replace(/\s+/g, " ").slice(0, 10) : "");

  function initialStore() {
    return {
      users: {},
      gameScores: { sudoku: {}, crossword: {}, tetris: {}, bingo: {} },
      scoreHistory: [],
      days: {},
      guestbook: [
        {
          id: "welcome-1",
          nickname: "사랑방 안내",
          message: "지금은 '체험 모드'입니다. 게임 점수와 인사말이 이 휴대폰(기기)에만 저장됩니다. 친구들과 점수를 함께 나누려면 서버 배포가 필요합니다.",
          createdAt: Date.now(),
          likes: [],
          isSystem: true
        }
      ],
      keywordManualOffset: 0
    };
  }

  let store;
  try {
    store = { ...initialStore(), ...(JSON.parse(localStorage.getItem(STORE_KEY)) || {}) };
  } catch (_) {
    store = initialStore();
  }
  const save = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (_) {}
  };

  let currentNick = "";

  function getMeta() {
    const KB = window.KeywordBank;
    const kst = KB.getKstDateParts(new Date());
    const n = KB.DAILY_KEYWORDS.length;
    const off = store.keywordManualOffset || 0;
    const keyword = KB.DAILY_KEYWORDS[(((kst.keywordIndex + off) % n) + n) % n];
    return { ...kst, keyword, dayRoundKey: off === 0 ? kst.dateKey : `${kst.dateKey}-r${off}` };
  }

  function ensureToday() {
    const meta = getMeta();
    if (!store.days[meta.dayRoundKey]) {
      const s = meta.keyword.suggestions;
      let h = 0;
      for (const ch of meta.dayRoundKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const a = h % s.length;
      const b = (a + 5 + (h % 7)) % s.length === a ? (a + 1) % s.length : (a + 5 + (h % 7)) % s.length;
      store.days[meta.dayRoundKey] = {
        boards: {},
        calledWords: [s[a], s[b]].map((w) => ({ word: w, norm: normalizeWord(w), by: "오늘의 마중물", at: Date.now(), isStarter: true }))
      };
      save();
    }
    return { meta, day: store.days[meta.dayRoundKey] };
  }

  function evaluateDay(day) {
    const boards = day.boards || {};
    const locked = Object.keys(boards).filter((n) => boards[n].locked);
    const counts = {};
    const sample = {};
    locked.forEach((nick) => {
      const seen = new Set();
      boards[nick].cells.forEach((cell) => {
        const nm = normalizeWord(cell);
        if (!nm || seen.has(nm)) return;
        seen.add(nm);
        counts[nm] = (counts[nm] || 0) + 1;
        sample[nm] = sample[nm] || cell;
      });
    });
    const shared = Object.keys(counts).filter((k) => counts[k] >= 2);
    const active = new Set([...day.calledWords.map((c) => c.norm), ...shared]);
    const now = Date.now();
    const evals = {};

    Object.keys(boards).forEach((nick) => {
      const b = boards[nick];
      if (!b.locked) {
        evals[nick] = { nickname: nick, locked: false, cells: b.cells, matchedMask: Array(9).fill(false), matchedCount: 0, completedLines: [], lineCount: 0 };
        return;
      }
      const mask = b.cells.map((c) => active.has(normalizeWord(c)));
      const lines = [];
      BINGO_LINES.forEach((ln, i) => { if (ln.every((x) => mask[x])) lines.push(i); });
      if (lines.length && !b.firstBingoAt) b.firstBingoAt = now;
      evals[nick] = {
        nickname: nick, locked: true, lockedAt: b.lockedAt, callsUsed: b.callsUsed || 0, cells: b.cells,
        matchedMask: mask, matchedCount: mask.filter(Boolean).length, completedLines: lines, lineCount: lines.length,
        firstBingoAt: b.firstBingoAt || null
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
      if (e.locked) {
        const gs = (store.gameScores.bingo[e.nickname] = store.gameScores.bingo[e.nickname] || {
          bestScore: 0, totalScore: 0, playCount: 1, lastScore: 0, lastDetail: "", updatedAt: now, isDemo: !!boards[e.nickname].isDemo
        });
        gs.bestScore = Math.max(gs.bestScore, e.score);
        gs.lastScore = e.score;
        gs.lastDetail = `${e.matchedCount}칸 적중 · ${e.lineCount}줄 빙고`;
      }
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

  function presence() {
    const online = new Set();
    if (currentNick) online.add(currentNick);
    Object.values(store.users).forEach((u) => { if (u.isDemo && u.demoOnline) online.add(u.nickname); });
    const members = Object.values(store.users)
      .map((u) => ({ nickname: u.nickname, online: online.has(u.nickname), lastSeenAt: u.lastSeenAt, isDemo: !!u.isDemo }))
      .sort((a, b) => (a.online !== b.online ? (a.online ? -1 : 1) : (b.lastSeenAt || 0) - (a.lastSeenAt || 0)));
    return {
      onlineCount: online.size,
      bingoMinOnline: BINGO_MIN_ONLINE,
      bingoUnlocked: online.size >= BINGO_MIN_ONLINE,
      onlineNicknames: [...online],
      members
    };
  }

  function leaderboards() {
    const nicks = new Set(Object.keys(store.users));
    GAME_TYPES.forEach((g) => Object.keys(store.gameScores[g] || {}).forEach((n) => nicks.add(n)));
    const byGame = {};
    GAME_TYPES.forEach((g) => {
      const m = store.gameScores[g] || {};
      byGame[g] = Object.keys(m)
        .map((n) => ({ nickname: n, bestScore: m[n].bestScore || 0, lastScore: m[n].lastScore || 0, playCount: m[n].playCount || 0, lastDetail: m[n].lastDetail || "", updatedAt: m[n].updatedAt || 0 }))
        .filter((r) => r.bestScore > 0 || r.playCount > 0)
        .sort((a, b) => b.bestScore - a.bestScore || b.playCount - a.playCount)
        .map((r, i) => ({ ...r, rank: i + 1 }));
    });
    const best = (g, n) => (store.gameScores[g][n] && store.gameScores[g][n].bestScore) || 0;
    const overall = [...nicks]
      .map((n) => {
        const row = { nickname: n, sudokuBest: best("sudoku", n), crosswordBest: best("crossword", n), tetrisBest: best("tetris", n), bingoBest: best("bingo", n) };
        row.combinedScore = row.sudokuBest + row.crosswordBest + row.tetrisBest + row.bingoBest;
        row.totalPlays = GAME_TYPES.reduce((acc, g) => acc + ((store.gameScores[g][n] && store.gameScores[g][n].playCount) || 0), 0);
        return row;
      })
      .sort((a, b) => b.combinedScore - a.combinedScore || b.totalPlays - a.totalPlays)
      .map((r, i) => ({ ...r, rank: i + 1 }));
    return { overall, byGame, recentFeed: (store.scoreHistory || []).slice(-15).reverse() };
  }

  function buildState(viewer) {
    const { meta, day } = ensureToday();
    const ev = evaluateDay(day);
    const myBoard = viewer ? ev.byNick[viewer] || null : null;
    const canSee = !!(myBoard && myBoard.locked);
    save();
    return {
      serverTime: Date.now(),
      localMode: true,
      presence: presence(),
      leaderboards: leaderboards(),
      today: {
        dateKey: meta.dateKey, dayRoundKey: meta.dayRoundKey, year: meta.year, month: meta.month, day: meta.day,
        secondsUntilMidnight: meta.secondsUntilMidnight, keyword: meta.keyword, maxPlayersTarget: 7,
        participantCount: Object.keys(day.boards).length, lockedCount: ev.lockedCount, maxCallsPerUser: MAX_CALLS_PER_USER,
        canSeeAnswers: canSee,
        calledWords: canSee ? day.calledWords : day.calledWords.map((c) => ({ word: "🔒 빙고판 완성 후 공개", by: c.by, at: c.at, hidden: true })),
        calledWordsTotalCount: day.calledWords.length,
        sharedWords: canSee ? ev.sharedList : [],
        sharedWordsCount: ev.sharedList.length,
        earliestBingoNick: ev.firstNick,
        rankings: ev.rankings.map((r) => ({ ...r, cells: canSee || r.nickname === viewer ? r.cells : r.cells.map(() => "?") })),
        myBoard
      },
      guestbook: (store.guestbook || []).slice(-60).reverse(),
      hasDemoData: Object.values(store.users).some((u) => u.isDemo)
    };
  }

  function markUser(nick) {
    if (!nick) return;
    currentNick = nick;
    const now = Date.now();
    store.users[nick] = store.users[nick] || { nickname: nick, joinedAt: now, isDemo: false };
    store.users[nick].lastSeenAt = now;
  }

  function recordScore(nick, game, score, detail, isDemo = false) {
    const now = Date.now();
    const sc = Math.max(0, Math.min(999999, Math.round(Number(score) || 0)));
    const e = (store.gameScores[game][nick] = store.gameScores[game][nick] || { bestScore: 0, totalScore: 0, playCount: 0, lastScore: 0, lastDetail: "", updatedAt: null, isDemo });
    const isNewRecord = sc > (e.bestScore || 0);
    if (isNewRecord) e.bestScore = sc;
    e.totalScore += sc;
    e.playCount += 1;
    e.lastScore = sc;
    e.lastDetail = String(detail || "").slice(0, 60);
    e.updatedAt = now;
    store.scoreHistory.push({ id: `sc-${now}`, nickname: nick, game, gameLabel: GAME_LABELS[game], score: sc, isNewRecord, detail: e.lastDetail, createdAt: now, isDemo });
    store.scoreHistory = store.scoreHistory.slice(-80);
    save();
    return { isNewRecord, bestScore: e.bestScore, numericScore: sc };
  }

  function populateDemo(requester) {
    const { meta, day } = ensureToday();
    const s = meta.keyword.suggestions;
    const now = Date.now();
    const friends = [
      { nickname: "김철수", online: true, scores: [920, 780, 1150], picks: [0, 1, 2, 4, 6, 8, 9, 11, 13], call: s[0], msg: "오늘 비 오는데 무릎은 괜찮나? 스도쿠 한 판 하니 머리가 맑아지네~" },
      { nickname: "박영수", online: true, scores: [1080, 940, 860], picks: [1, 3, 5, 0, 7, 9, 10, 12, 14], call: s[3], msg: "점심은 뭐 먹었어? 나는 칼국수 한 그릇 하고 십자말풀이 풀고 가네 허허." },
      { nickname: "이정호", online: false, scores: [760, 660, 1420], picks: [2, 4, 6, 8, 10, 12, 14, 15, 16], call: s[6], msg: "테트리스 오랜만에 하니 손가락 운동 제대로 되구먼!" }
    ];
    friends.forEach((f, i) => {
      if (f.nickname === requester) return;
      store.users[f.nickname] = { nickname: f.nickname, joinedAt: now, lastSeenAt: f.online ? now : now - 7200000, isDemo: true, demoOnline: f.online };
      ["sudoku", "crossword", "tetris"].forEach((g, gi) => {
        store.gameScores[g][f.nickname] = { bestScore: f.scores[gi], totalScore: f.scores[gi], playCount: 1, lastScore: f.scores[gi], lastDetail: "체험용 예시 기록", updatedAt: now - (i + 1) * 900000, isDemo: true };
      });
      day.boards[f.nickname] = { cells: f.picks.map((x) => s[x % s.length]), locked: true, lockedAt: now, callsUsed: 1, isDemo: true };
      const nm = normalizeWord(f.call);
      if (!day.calledWords.some((c) => c.norm === nm)) day.calledWords.push({ word: f.call, norm: nm, by: f.nickname, at: now, isDemo: true });
      if (!store.guestbook.some((g) => g.id === `demo-${f.nickname}`)) {
        store.guestbook.push({ id: `demo-${f.nickname}`, nickname: f.nickname, message: f.msg, createdAt: now - (3 - i) * 500000, likes: [], isDemo: true });
      }
    });
    save();
  }

  function clearDemo() {
    Object.keys(store.users).forEach((n) => { if (store.users[n].isDemo) delete store.users[n]; });
    GAME_TYPES.forEach((g) => Object.keys(store.gameScores[g]).forEach((n) => { if (store.gameScores[g][n].isDemo) delete store.gameScores[g][n]; }));
    store.scoreHistory = store.scoreHistory.filter((h) => !h.isDemo);
    Object.values(store.days).forEach((d) => {
      Object.keys(d.boards).forEach((n) => { if (d.boards[n].isDemo) delete d.boards[n]; });
      d.calledWords = d.calledWords.filter((c) => !c.isDemo);
    });
    store.guestbook = store.guestbook.filter((g) => !g.isDemo);
    save();
  }

  function handle(path, method, body, query) {
    const nick = cleanNick(body.nickname || query.get("nickname") || "");
    const ok = (data) => ({ status: 200, data });
    const fail = (status, error) => ({ status, data: { error } });

    if (path === "/api/state") { markUser(nick); return ok(buildState(nick)); }
    if (path === "/api/login") {
      if (!nick) return fail(400, "닉네임(성함 또는 별명)을 입력해 주세요.");
      markUser(nick); save();
      return ok({ ok: true, nickname: nick, state: buildState(nick) });
    }
    if (path === "/api/rename") {
      const oldNick = cleanNick(body.oldNickname || body.nickname || "");
      const newNick = cleanNick(body.newNickname || "");
      if (!oldNick) return fail(400, "먼저 닉네임을 입력해 주세요.");
      if (!newNick) return fail(400, "새 닉네임을 입력해 주세요.");
      if (oldNick === newNick) return fail(400, "기존 닉네임과 동일합니다.");
      const hasDup = Boolean(store.users[newNick]) || GAME_TYPES.some((g) => Boolean(store.gameScores[g] && store.gameScores[g][newNick]));
      if (hasDup) return fail(409, "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해 주세요.");

      const now = Date.now();
      const prevUser = store.users[oldNick] || { joinedAt: now, isDemo: false };
      delete store.users[oldNick];
      store.users[newNick] = { ...prevUser, nickname: newNick, lastSeenAt: now, isDemo: false };

      GAME_TYPES.forEach((g) => {
        if (store.gameScores[g] && store.gameScores[g][oldNick]) {
          store.gameScores[g][newNick] = store.gameScores[g][oldNick];
          delete store.gameScores[g][oldNick];
        }
      });

      (store.scoreHistory || []).forEach((h) => {
        if (h && h.nickname === oldNick) h.nickname = newNick;
      });

      Object.values(store.days || {}).forEach((d) => {
        if (d.boards && d.boards[oldNick]) {
          d.boards[newNick] = d.boards[oldNick];
          delete d.boards[oldNick];
        }
        (d.calledWords || []).forEach((c) => {
          if (c && c.by === oldNick) c.by = newNick;
        });
      });

      (store.guestbook || []).forEach((m) => {
        if (!m) return;
        if (m.nickname === oldNick) m.nickname = newNick;
        if (Array.isArray(m.likes)) {
          const replaced = m.likes.map((x) => (x === oldNick ? newNick : x));
          m.likes = [...new Set(replaced)];
        }
      });

      currentNick = newNick;
      save();
      return ok({ ok: true, nickname: newNick, state: buildState(newNick) });
    }
    if (path === "/api/heartbeat") { markUser(nick); return ok({ ok: true, presence: presence() }); }
    if (path === "/api/score") {
      if (!nick) return fail(400, "먼저 닉네임을 입력해 주세요.");
      if (!["sudoku", "crossword", "tetris"].includes(body.game)) return fail(400, "점수를 기록할 게임을 확인해 주세요.");
      if (!(Number(body.score) > 0)) return fail(400, "기록할 점수가 0점보다 커야 합니다.");
      markUser(nick);
      const r = recordScore(nick, body.game, body.score, body.detail);
      return ok({ ok: true, ...r, state: buildState(nick) });
    }
    if (path === "/api/board") {
      if (!nick) return fail(400, "먼저 닉네임을 입력해 주세요.");
      const p = presence();
      if (!p.bingoUnlocked) return fail(403, `빙고 게임은 3명 이상 동시 접속 중일 때만 진행할 수 있습니다. (현재 ${p.onlineCount}명 접속 중)`);
      const { day } = ensureToday();
      if (day.boards[nick] && day.boards[nick].locked) return fail(400, "이미 오늘의 빙고판을 완성하셨습니다.");
      if (!Array.isArray(body.cells) || body.cells.length !== 9) return fail(400, "9칸의 단어를 모두 전달해 주세요.");
      const cells = body.cells.map(cleanWord);
      if (body.lock) {
        const seen = [];
        for (let i = 0; i < 9; i++) {
          const nm = normalizeWord(cells[i]);
          if (!nm) return fail(400, `${i + 1}번째 칸이 비어 있습니다. 9칸을 모두 채워 주세요!`);
          if (seen.includes(nm)) return fail(400, `'${cells[i]}' 단어가 중복되었습니다.`);
          seen.push(nm);
        }
      }
      day.boards[nick] = { cells, locked: !!body.lock, lockedAt: body.lock ? Date.now() : null, callsUsed: 0 };
      save();
      return ok({ ok: true, state: buildState(nick) });
    }
    if (path === "/api/call-word") {
      const word = cleanWord(body.word);
      const nm = normalizeWord(word);
      if (!nm) return fail(400, "외칠 단어를 입력해 주세요.");
      const { day } = ensureToday();
      const b = day.boards[nick];
      if (!b || !b.locked) return fail(400, "먼저 내 빙고판 9칸을 완성해 주세요!");
      if ((b.callsUsed || 0) >= MAX_CALLS_PER_USER) return fail(400, "오늘 외칠 수 있는 단어를 모두 사용하셨습니다.");
      if (day.calledWords.some((c) => c.norm === nm)) return fail(400, `'${word}' 단어는 이미 오늘 불린 단어입니다.`);
      day.calledWords.push({ word, norm: nm, by: nick, at: Date.now() });
      b.callsUsed = (b.callsUsed || 0) + 1;
      save();
      return ok({ ok: true, calledWord: word, state: buildState(nick) });
    }
    if (path === "/api/guestbook") {
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      if (!nick) return fail(400, "닉네임을 먼저 입력해 주세요.");
      if (!message) return fail(400, "친구들에게 전할 인사말을 적어 주세요.");
      const entry = { id: `msg-${Date.now()}`, nickname: nick, message, createdAt: Date.now(), likes: [] };
      store.guestbook.push(entry);
      store.guestbook = store.guestbook.slice(-200);
      save();
      return ok({ ok: true, entry, state: buildState(nick) });
    }
    if (path === "/api/guestbook/like") {
      const t = store.guestbook.find((m) => m.id === body.messageId);
      if (!t) return fail(404, "인사말을 찾을 수 없습니다.");
      t.likes = t.likes || [];
      const i = t.likes.indexOf(nick);
      if (i >= 0) t.likes.splice(i, 1); else t.likes.push(nick);
      save();
      return ok({ ok: true, state: buildState(nick) });
    }
    if (path === "/api/guestbook/edit") {
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      if (!nick || !body.messageId || !message) return fail(400, "수정할 내용을 입력해 주세요.");
      const t = store.guestbook.find((m) => m.id === body.messageId);
      if (!t) return fail(404, "인사말을 찾을 수 없습니다.");
      if (t.nickname !== nick) return fail(403, "본인이 작성한 글만 수정할 수 있습니다.");
      t.message = message;
      t.editedAt = Date.now();
      save();
      return ok({ ok: true, state: buildState(nick) });
    }
    if (path === "/api/guestbook/delete") {
      const idx = store.guestbook.findIndex((m) => m.id === body.messageId);
      if (idx < 0) return fail(404, "인사말을 찾을 수 없습니다.");
      if (store.guestbook[idx].nickname !== nick) return fail(403, "본인이 작성한 글만 삭제할 수 있습니다.");
      store.guestbook.splice(idx, 1);
      save();
      return ok({ ok: true, state: buildState(nick) });
    }
    if (path === "/api/demo/populate") { populateDemo(nick); return ok({ ok: true, state: buildState(nick) }); }
    if (path === "/api/demo/clear") { clearDemo(); return ok({ ok: true, state: buildState(nick) }); }
    if (path === "/api/topic/next") {
      store.keywordManualOffset = (store.keywordManualOffset || 0) + 1;
      save();
      return ok({ ok: true, state: buildState(nick) });
    }
    return fail(404, "지원하지 않는 경로입니다.");
  }

  function apiPathOf(input) {
    const raw = typeof input === "string" ? input : input && input.url;
    if (!raw) return null;
    const u = new URL(raw, location.href);
    const idx = u.pathname.indexOf("/api/");
    return idx >= 0 ? { path: u.pathname.slice(idx), query: u.searchParams } : null;
  }

  function localResponse(input, init) {
    const info = apiPathOf(input);
    let body = {};
    try { body = init && init.body ? JSON.parse(init.body) : {}; } catch (_) {}
    const { status, data } = handle(info.path, (init && init.method) || "GET", body, info.query);
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  }

  function enableLocalMode() {
    localMode = true;
  }

  window.fetch = async (input, init) => {
    const info = apiPathOf(input);
    if (!info) return realFetch(input, init);
    if (localMode) return localResponse(input, init);
    try {
      const res = await realFetch(input, init);
      const type = res.headers.get("content-type") || "";
      if (res.status === 404 && !type.includes("application/json")) throw new Error("no api");
      return res;
    } catch (_) {
      enableLocalMode();
      return localResponse(input, init);
    }
  };

  // 체험 모드에서는 실시간 이벤트 연결 대신 아무 일도 하지 않는 가짜 연결을 사용
  window.EventSource = function PatchedEventSource(url, opts) {
    if (localMode) {
      return { addEventListener() {}, removeEventListener() {}, close() {}, onerror: null };
    }
    return new RealEventSource(url, opts);
  };

  if (localMode) enableLocalMode();
})();
