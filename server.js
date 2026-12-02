const http = require("http");
const fs = require("fs");
const path = require("path");
const { DAILY_KEYWORDS, getKstDateParts } = require("./public/keywords");

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "bingo-store.json");
const PUBLIC_DIR = path.join(__dirname, "public");

// 게임 순서: 스도쿠 -> 십자말풀이 -> 테트리스 -> 빙고
const GAME_TYPES = ["sudoku", "crossword", "tetris", "bingo"];
const GAME_LABELS = {
  sudoku: "스도쿠",
  crossword: "십자말풀이",
  tetris: "테트리스",
  bingo: "추억 빙고"
};

const BINGO_MIN_ONLINE = 3; // 3명 이상 동시 접속 시에만 빙고 선택 가능
const BINGO_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

const MAX_CALLS_PER_USER = 2;
const ONLINE_TIMEOUT_MS = 40000;

function normalizeWord(word) {
  if (!word || typeof word !== "string") return "";
  return word
    .trim()
    .toLowerCase()
    .replace(/[\s~`!@#$%^&*()_\-+={}[\]|\\:;"'<>,.?/·•]/g, "");
}

function cleanDisplayWord(word) {
  if (!word || typeof word !== "string") return "";
  return word.trim().replace(/\s+/g, " ").slice(0, 14);
}

function cleanNickname(name) {
  if (!name || typeof name !== "string") return "";
  return name.trim().replace(/\s+/g, " ").slice(0, 10);
}

function pickStarterWords(keywordObj, dateKey) {
  const list = keywordObj.suggestions || [];
  if (list.length < 2) return list.slice(0, 2);
  let hash = 0;
  const seedStr = `${dateKey}-${keywordObj.id}`;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const firstIdx = hash % list.length;
  const secondIdx = (firstIdx + 5 + (hash % 7)) % list.length;
  const safeSecondIdx = secondIdx === firstIdx ? (firstIdx + 1) % list.length : secondIdx;
  return [list[firstIdx], list[safeSecondIdx]];
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createEmptyGameStats() {
  return {
    bestScore: 0,
    totalScore: 0,
    playCount: 0,
    lastScore: 0,
    lastDetail: "",
    updatedAt: null
  };
}

function createInitialStore() {
  return {
    users: {},
    // scores[gameType][nickname] = { bestScore, totalScore, playCount, lastScore, lastDetail, updatedAt, isDemo }
    gameScores: {
      sudoku: {},
      crossword: {},
      tetris: {},
      bingo: {}
    },
    scoreHistory: [], // 최근 점수 등록 소식 [{ id, nickname, game, gameLabel, score, detail, createdAt, isDemo }]
    days: {},
    guestbook: [
      {
        id: "welcome-1",
        nickname: "사랑방 안내",
        message: "반갑습니다 벗님들! 시간 날 때마다 편하게 접속해서 스도쿠·십자말풀이·테트리스를 즐기고 점수를 남겨 보세요. 3명 이상 동시에 모이면 추억 빙고도 열립니다!",
        createdAt: Date.now(),
        likes: [],
        isSystem: true
      }
    ],
    keywordManualOffset: 0
  };
}

function loadStore() {
  ensureDataDir();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw);
      const base = createInitialStore();
      return {
        ...base,
        ...parsed,
        gameScores: {
          ...base.gameScores,
          ...(parsed.gameScores || {})
        }
      };
    }
  } catch (err) {
    console.error("데이터 파일 읽기 오류, 기본값으로 시작합니다:", err.message);
  }
  return createInitialStore();
}

let store = loadStore();

function saveStore() {
  try {
    ensureDataDir();
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), "utf8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error("데이터 저장 오류:", err.message);
  }
}

function getCurrentGameMeta() {
  const kst = getKstDateParts(new Date());
  const offset = store.keywordManualOffset || 0;
  const idx = ((kst.keywordIndex + offset) % DAILY_KEYWORDS.length + DAILY_KEYWORDS.length) % DAILY_KEYWORDS.length;
  const keyword = DAILY_KEYWORDS[idx];
  const dayRoundKey = offset === 0 ? kst.dateKey : `${kst.dateKey}-r${offset}`;
  return {
    ...kst,
    dayRoundKey,
    keyword
  };
}

function ensureTodayState() {
  const meta = getCurrentGameMeta();
  if (!store.days[meta.dayRoundKey]) {
    const starters = pickStarterWords(meta.keyword, meta.dayRoundKey);
    store.days[meta.dayRoundKey] = {
      dateKey: meta.dateKey,
      dayRoundKey: meta.dayRoundKey,
      keywordId: meta.keyword.id,
      keywordTitle: meta.keyword.title,
      starterWords: starters,
      calledWords: starters.map((w) => ({
        word: w,
        norm: normalizeWord(w),
        by: "오늘의 마중물",
        at: Date.now(),
        isStarter: true
      })),
      boards: {}
    };
    saveStore();
  }
  return { meta, dayState: store.days[meta.dayRoundKey] };
}

// 빙고 일일 점수 평가 및 gameScores.bingo 반영
function evaluateDayState(dayState) {
  const boards = dayState.boards || {};
  const lockedNicknames = Object.keys(boards).filter((n) => boards[n] && boards[n].locked);

  const wordCounts = {};
  const wordSampleDisplay = {};
  for (const nick of lockedNicknames) {
    const b = boards[nick];
    const seenInBoard = new Set();
    for (const cell of b.cells) {
      const norm = normalizeWord(cell);
      if (!norm || seenInBoard.has(norm)) continue;
      seenInBoard.add(norm);
      wordCounts[norm] = (wordCounts[norm] || 0) + 1;
      if (!wordSampleDisplay[norm]) wordSampleDisplay[norm] = cell;
    }
  }

  const sharedNorms = new Set(
    Object.keys(wordCounts).filter((norm) => wordCounts[norm] >= 2)
  );
  const calledNorms = new Set(
    (dayState.calledWords || []).map((c) => c.norm).filter(Boolean)
  );
  const activeNorms = new Set([...calledNorms, ...sharedNorms]);

  let changed = false;
  const now = Date.now();
  const tempEval = {};

  for (const nick of Object.keys(boards)) {
    const b = boards[nick];
    if (!b || !Array.isArray(b.cells)) continue;

    if (!b.locked) {
      tempEval[nick] = {
        nickname: nick,
        locked: false,
        cells: b.cells,
        matchedMask: Array(9).fill(false),
        matchedCount: 0,
        completedLines: [],
        lineCount: 0,
        firstBingoAt: null
      };
      continue;
    }

    const matchedMask = b.cells.map((cell) => {
      const norm = normalizeWord(cell);
      return Boolean(norm && activeNorms.has(norm));
    });
    const matchedCount = matchedMask.filter(Boolean).length;
    const completedLines = [];
    BINGO_LINES.forEach((line, lineIdx) => {
      if (line.every((cellIdx) => matchedMask[cellIdx])) {
        completedLines.push(lineIdx);
      }
    });

    if (completedLines.length > 0 && !b.firstBingoAt) {
      b.firstBingoAt = now;
      changed = true;
    }

    tempEval[nick] = {
      nickname: nick,
      locked: true,
      lockedAt: b.lockedAt || now,
      callsUsed: b.callsUsed || 0,
      cells: b.cells,
      matchedMask,
      matchedCount,
      completedLines,
      lineCount: completedLines.length,
      firstBingoAt: b.firstBingoAt || null
    };
  }

  let earliestBingoNick = null;
  let earliestBingoTime = Infinity;
  let maxMatchedCount = 0;

  for (const nick of lockedNicknames) {
    const ev = tempEval[nick];
    if (!ev) continue;
    if (ev.firstBingoAt && ev.firstBingoAt < earliestBingoTime) {
      earliestBingoTime = ev.firstBingoAt;
      earliestBingoNick = nick;
    }
    if (ev.matchedCount > maxMatchedCount) {
      maxMatchedCount = ev.matchedCount;
    }
  }

  const rankings = [];
  for (const nick of Object.keys(tempEval)) {
    const ev = tempEval[nick];
    const isFirstBingoWinner = Boolean(earliestBingoNick && nick === earliestBingoNick);
    const isMostCellsLeader = Boolean(ev.locked && maxMatchedCount > 0 && ev.matchedCount === maxMatchedCount);

    // 다른 게임(스도쿠·십자말풀이·테트리스)과 균형 맞춘 빙고 점수 환산 (칸당 50점, 줄당 100점, 첫빙고 150점)
    const cellPoints = ev.matchedCount * 50;
    const linePoints = ev.lineCount * 100;
    const firstBingoBonus = isFirstBingoWinner ? 150 : 0;
    const totalDailyScore = ev.locked ? cellPoints + linePoints + firstBingoBonus : 0;

    ev.isFirstBingoWinner = isFirstBingoWinner;
    ev.isMostCellsLeader = isMostCellsLeader;
    ev.scoreBreakdown = {
      cellPoints,
      linePoints,
      firstBingoBonus,
      total: totalDailyScore
    };
    ev.score = totalDailyScore;

    if (ev.locked) {
      if (!store.gameScores.bingo[nick]) {
        store.gameScores.bingo[nick] = {
          ...createEmptyGameStats(),
          isDemo: Boolean(boards[nick].isDemo)
        };
      }
      const bs = store.gameScores.bingo[nick];
      if (totalDailyScore > bs.bestScore) {
        bs.bestScore = totalDailyScore;
        changed = true;
      }
      bs.lastScore = totalDailyScore;
      bs.lastDetail = `${ev.matchedCount}칸 적중 · ${ev.lineCount}줄 빙고`;
      bs.playCount = Math.max(1, bs.playCount || 1);
      bs.updatedAt = bs.updatedAt || now;
    }

    rankings.push(ev);
  }

  rankings.sort((a, b) => {
    if (a.locked !== b.locked) return a.locked ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
    if (a.firstBingoAt && b.firstBingoAt) return a.firstBingoAt - b.firstBingoAt;
    if (a.firstBingoAt) return -1;
    if (b.firstBingoAt) return 1;
    return (a.lockedAt || 0) - (b.lockedAt || 0);
  });

  rankings.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  if (changed) {
    saveStore();
  }

  const sharedWordsList = Array.from(sharedNorms).map((norm) => ({
    word: wordSampleDisplay[norm] || norm,
    norm,
    count: wordCounts[norm]
  }));

  return {
    rankings,
    byNickname: tempEval,
    sharedWordsList,
    earliestBingoNick,
    maxMatchedCount,
    lockedCount: lockedNicknames.length
  };
}

// 개별 게임 점수 기록 (스도쿠, 십자말풀이, 테트리스)
function recordGameScore({ nickname, game, score, detail, isDemo = false }) {
  if (!GAME_TYPES.includes(game)) {
    throw new Error("올바르지 않은 게임 종류입니다.");
  }
  const numericScore = Math.max(0, Math.min(999999, Math.round(Number(score) || 0)));
  const safeDetail = typeof detail === "string" ? detail.trim().slice(0, 60) : "";
  const now = Date.now();

  if (!store.gameScores[game]) {
    store.gameScores[game] = {};
  }
  if (!store.gameScores[game][nickname]) {
    store.gameScores[game][nickname] = {
      ...createEmptyGameStats(),
      isDemo
    };
  }

  const entry = store.gameScores[game][nickname];
  const isNewRecord = numericScore > (entry.bestScore || 0);
  if (isNewRecord) {
    entry.bestScore = numericScore;
  }
  entry.totalScore = (entry.totalScore || 0) + numericScore;
  entry.playCount = (entry.playCount || 0) + 1;
  entry.lastScore = numericScore;
  entry.lastDetail = safeDetail;
  entry.updatedAt = now;
  if (!isDemo) entry.isDemo = false;

  store.scoreHistory = store.scoreHistory || [];
  store.scoreHistory.push({
    id: `sc-${now}-${Math.random().toString(36).slice(2, 6)}`,
    nickname,
    game,
    gameLabel: GAME_LABELS[game],
    score: numericScore,
    isNewRecord,
    detail: safeDetail,
    createdAt: now,
    isDemo
  });
  if (store.scoreHistory.length > 80) {
    store.scoreHistory = store.scoreHistory.slice(-80);
  }

  saveStore();
  return { isNewRecord, bestScore: entry.bestScore, numericScore };
}

// 게임별 최고점수 보드판 + 4종 합산 종합 최고점수 보드판 계산
function computeLeaderboards() {
  const allNicknames = new Set(Object.keys(store.users));
  for (const g of GAME_TYPES) {
    for (const nick of Object.keys(store.gameScores[g] || {})) {
      allNicknames.add(nick);
    }
  }

  // 1) 게임별 순위
  const byGame = {};
  for (const g of GAME_TYPES) {
    const map = store.gameScores[g] || {};
    const rows = Object.keys(map)
      .filter((nick) => (map[nick].bestScore || 0) > 0 || (map[nick].playCount || 0) > 0)
      .map((nick) => ({
        nickname: nick,
        bestScore: map[nick].bestScore || 0,
        lastScore: map[nick].lastScore || 0,
        playCount: map[nick].playCount || 0,
        lastDetail: map[nick].lastDetail || "",
        updatedAt: map[nick].updatedAt || 0
      }))
      .sort((a, b) => {
        if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
        if (b.playCount !== a.playCount) return b.playCount - a.playCount;
        return (a.updatedAt || 0) - (b.updatedAt || 0);
      });

    rows.forEach((r, idx) => {
      r.rank = idx + 1;
    });
    byGame[g] = rows;
  }

  // 2) 종합 순위 (4개 게임 각각의 최고점수 합산!)
  const overall = Array.from(allNicknames)
    .map((nick) => {
      const sudokuBest = (store.gameScores.sudoku[nick] && store.gameScores.sudoku[nick].bestScore) || 0;
      const crosswordBest = (store.gameScores.crossword[nick] && store.gameScores.crossword[nick].bestScore) || 0;
      const tetrisBest = (store.gameScores.tetris[nick] && store.gameScores.tetris[nick].bestScore) || 0;
      const bingoBest = (store.gameScores.bingo[nick] && store.gameScores.bingo[nick].bestScore) || 0;

      const totalPlays = GAME_TYPES.reduce(
        (acc, g) => acc + ((store.gameScores[g][nick] && store.gameScores[g][nick].playCount) || 0),
        0
      );

      const combinedBest = sudokuBest + crosswordBest + tetrisBest + bingoBest;
      return {
        nickname: nick,
        combinedScore: combinedBest,
        sudokuBest,
        crosswordBest,
        tetrisBest,
        bingoBest,
        totalPlays
      };
    })
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
      return a.nickname.localeCompare(b.nickname, "ko");
    });

  overall.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  return {
    overall,
    byGame,
    recentFeed: (store.scoreHistory || []).slice(-15).reverse()
  };
}

// 실시간 온라인 접속자 관리
const sseClients = new Map();
const heartbeats = new Map();

function markUserOnline(nickname) {
  if (!nickname) return;
  const now = Date.now();
  heartbeats.set(nickname, now);
  if (!store.users[nickname]) {
    store.users[nickname] = {
      nickname,
      joinedAt: now,
      lastSeenAt: now,
      isDemo: false
    };
    saveStore();
  } else {
    store.users[nickname].lastSeenAt = now;
  }
}

function getOnlineUsersSummary() {
  const now = Date.now();
  const activeSet = new Set();

  for (const client of sseClients.values()) {
    if (client.nickname) activeSet.add(client.nickname);
  }
  for (const [nick, ts] of heartbeats.entries()) {
    if (now - ts <= ONLINE_TIMEOUT_MS) activeSet.add(nick);
  }
  for (const nick of Object.keys(store.users)) {
    const u = store.users[nick];
    if (u && u.isDemo && u.demoOnline) activeSet.add(nick);
  }

  const onlineList = Array.from(activeSet);
  const allMembers = Object.values(store.users)
    .map((u) => ({
      nickname: u.nickname,
      online: activeSet.has(u.nickname),
      lastSeenAt: heartbeats.get(u.nickname) || u.lastSeenAt || u.joinedAt,
      isDemo: Boolean(u.isDemo)
    }))
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    });

  return {
    onlineCount: onlineList.length,
    bingoMinOnline: BINGO_MIN_ONLINE,
    bingoUnlocked: onlineList.length >= BINGO_MIN_ONLINE,
    onlineNicknames: onlineList,
    members: allMembers
  };
}

function buildStatePayload(viewerNickname) {
  const { meta, dayState } = ensureTodayState();
  const evalRes = evaluateDayState(dayState);
  const viewerBoard = viewerNickname ? evalRes.byNickname[viewerNickname] : null;
  const canSeeAnswers = Boolean(viewerBoard && viewerBoard.locked);
  const presence = getOnlineUsersSummary();

  const publicRankings = evalRes.rankings.map((r) => ({
    rank: r.rank,
    nickname: r.nickname,
    locked: r.locked,
    matchedMask: r.matchedMask,
    matchedCount: r.matchedCount,
    completedLines: r.completedLines,
    lineCount: r.lineCount,
    score: r.score,
    scoreBreakdown: r.scoreBreakdown,
    isFirstBingoWinner: r.isFirstBingoWinner,
    isMostCellsLeader: r.isMostCellsLeader,
    firstBingoAt: r.firstBingoAt,
    callsUsed: r.callsUsed || 0,
    cells: canSeeAnswers || r.nickname === viewerNickname ? r.cells : r.cells.map(() => "?")
  }));

  const hasDemoData = Object.values(store.users).some((u) => u && u.isDemo);

  return {
    serverTime: Date.now(),
    presence,
    leaderboards: computeLeaderboards(),
    today: {
      dateKey: meta.dateKey,
      dayRoundKey: meta.dayRoundKey,
      year: meta.year,
      month: meta.month,
      day: meta.day,
      secondsUntilMidnight: meta.secondsUntilMidnight,
      keyword: meta.keyword,
      maxPlayersTarget: 7,
      participantCount: Object.keys(dayState.boards).length,
      lockedCount: evalRes.lockedCount,
      maxCallsPerUser: MAX_CALLS_PER_USER,
      canSeeAnswers,
      calledWords: canSeeAnswers
        ? dayState.calledWords
        : dayState.calledWords.map((c) => ({
            word: "🔒 빙고판 완성 후 공개",
            by: c.by,
            at: c.at,
            hidden: true
          })),
      calledWordsTotalCount: dayState.calledWords.length,
      sharedWords: canSeeAnswers ? evalRes.sharedWordsList : [],
      sharedWordsCount: evalRes.sharedWordsList.length,
      earliestBingoNick: evalRes.earliestBingoNick,
      rankings: publicRankings,
      myBoard: viewerBoard || null
    },
    guestbook: (store.guestbook || []).slice(-60).reverse(),
    hasDemoData
  };
}

function broadcastUpdate(eventType = "update") {
  for (const [clientId, client] of sseClients.entries()) {
    try {
      const payload = buildStatePayload(client.nickname);
      client.res.write(`event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch (_) {
      sseClients.delete(clientId);
    }
  }
}

let lastObservedDateKey = getCurrentGameMeta().dateKey;
setInterval(() => {
  const currentMeta = getCurrentGameMeta();
  if (currentMeta.dateKey !== lastObservedDateKey) {
    lastObservedDateKey = currentMeta.dateKey;
    store.keywordManualOffset = 0;
    ensureTodayState();
    broadcastUpdate("midnight");
    return;
  }
  if (sseClients.size > 0) {
    broadcastUpdate("presence");
  }
}, 15000);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString("utf8");
      if (body.length > 100000) reject(new Error("요청 크기가 너무 큽니다."));
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (_) {
        reject(new Error("올바르지 않은 JSON 형식입니다."));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

// 체험용 예시 친구 점수 + 동시접속 3인 이상 시뮬레이션
function populateDemoFriends(requesterNick) {
  const { meta, dayState } = ensureTodayState();
  const suggestions = meta.keyword.suggestions;
  const now = Date.now();

  const demoFriends = [
    {
      nickname: "김철수",
      online: true,
      sudoku: { score: 920, detail: "6×6 스도쿠 완주 (무실수)" },
      crossword: { score: 780, detail: "가로세로 6낱말 정답" },
      tetris: { score: 1150, detail: "9줄 제거 달성" },
      pickIndices: [0, 1, 2, 4, 6, 8, 9, 11, 13],
      callWord: suggestions[0],
      greeting: "오늘 비 오는데 무릎은 괜찮나? 스도쿠 한 판 하니 머리가 맑아지네~"
    },
    {
      nickname: "박영수",
      online: true,
      sudoku: { score: 1080, detail: "9×9 쉬움 완주" },
      crossword: { score: 940, detail: "가로세로 전체 완성!" },
      tetris: { score: 860, detail: "6줄 제거" },
      pickIndices: [1, 3, 5, 0, 7, 9, 10, 12, 14],
      callWord: suggestions[3],
      greeting: "점심은 뭐 먹었어? 나는 집사람이랑 칼국수 한 그릇 하고 십자말풀이 풀고 가네 허허."
    },
    {
      nickname: "이정호",
      online: false,
      sudoku: { score: 760, detail: "6×6 스도쿠 완주" },
      crossword: { score: 660, detail: "가로세로 5낱말 정답" },
      tetris: { score: 1420, detail: "12줄 제거 달성!" },
      pickIndices: [2, 4, 6, 8, 10, 12, 14, 15, 16],
      callWord: suggestions[6],
      greeting: "테트리스 오랜만에 하니까 손가락 운동 제대로 되구먼! 다들 건강 잘 챙기시게."
    }
  ];

  demoFriends.forEach((f, idx) => {
    if (f.nickname === requesterNick) return;
    store.users[f.nickname] = {
      nickname: f.nickname,
      joinedAt: now - (idx + 1) * 3600000,
      lastSeenAt: f.online ? now : now - 7200000,
      isDemo: true,
      demoOnline: f.online
    };

    // 각 게임 점수 세팅
    ["sudoku", "crossword", "tetris"].forEach((g) => {
      if (f[g] && (!store.gameScores[g][f.nickname] || store.gameScores[g][f.nickname].isDemo)) {
        store.gameScores[g][f.nickname] = {
          bestScore: f[g].score,
          totalScore: f[g].score,
          playCount: 1,
          lastScore: f[g].score,
          lastDetail: f[g].detail,
          updatedAt: now - (idx + 1) * 900000,
          isDemo: true
        };
      }
    });

    const cells = f.pickIndices.map((sIdx) => suggestions[sIdx % suggestions.length]);
    dayState.boards[f.nickname] = {
      cells,
      locked: true,
      lockedAt: now - (5 - idx) * 600000,
      firstBingoAt: null,
      callsUsed: f.callWord ? 1 : 0,
      isDemo: true
    };

    if (f.callWord) {
      const norm = normalizeWord(f.callWord);
      if (!dayState.calledWords.some((c) => c.norm === norm)) {
        dayState.calledWords.push({
          word: f.callWord,
          norm,
          by: f.nickname,
          at: now - (4 - idx) * 300000,
          isDemo: true
        });
      }
    }

    const msgId = `demo-msg-${f.nickname}`;
    if (!store.guestbook.some((g) => g.id === msgId)) {
      store.guestbook.push({
        id: msgId,
        nickname: f.nickname,
        message: f.greeting,
        createdAt: now - (4 - idx) * 500000,
        likes: idx % 2 === 0 ? ["박영수"] : ["김철수"],
        isDemo: true
      });
    }
  });

  evaluateDayState(dayState);
  saveStore();
}

function clearDemoFriends() {
  for (const nick of Object.keys(store.users)) {
    if (store.users[nick] && store.users[nick].isDemo) {
      delete store.users[nick];
      heartbeats.delete(nick);
    }
  }
  for (const g of GAME_TYPES) {
    for (const nick of Object.keys(store.gameScores[g] || {})) {
      if (store.gameScores[g][nick] && store.gameScores[g][nick].isDemo) {
        delete store.gameScores[g][nick];
      }
    }
  }
  store.scoreHistory = (store.scoreHistory || []).filter((h) => !h.isDemo);
  for (const dayKey of Object.keys(store.days)) {
    const d = store.days[dayKey];
    if (d.boards) {
      for (const nick of Object.keys(d.boards)) {
        if (d.boards[nick] && d.boards[nick].isDemo) delete d.boards[nick];
      }
    }
    if (Array.isArray(d.calledWords)) {
      d.calledWords = d.calledWords.filter((c) => !c.isDemo);
    }
  }
  store.guestbook = (store.guestbook || []).filter((g) => !g.isDemo);
  saveStore();
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("페이지를 찾을 수 없습니다.");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;

  try {
    // 1. SSE 실시간 스트림
    if (req.method === "GET" && pathname === "/api/events") {
      const nickname = cleanNickname(urlObj.searchParams.get("nickname") || "");
      if (nickname) markUserOnline(nickname);

      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });

      const clientId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sseClients.set(clientId, { res, nickname, connectedAt: Date.now() });

      const initialPayload = buildStatePayload(nickname);
      res.write(`event: init\ndata: ${JSON.stringify(initialPayload)}\n\n`);
      broadcastUpdate("presence");

      req.on("close", () => {
        sseClients.delete(clientId);
        if (nickname) {
          const stillConnected = Array.from(sseClients.values()).some((c) => c.nickname === nickname);
          if (!stillConnected) heartbeats.delete(nickname);
        }
        broadcastUpdate("presence");
      });
      return;
    }

    // 2. 상태 조회
    if (req.method === "GET" && pathname === "/api/state") {
      const nickname = cleanNickname(urlObj.searchParams.get("nickname") || "");
      if (nickname) markUserOnline(nickname);
      return sendJson(res, 200, buildStatePayload(nickname));
    }

    // 3. 로그인 & 하트비트
    if (req.method === "POST" && pathname === "/api/login") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      if (!nickname) {
        return sendJson(res, 400, { error: "닉네임(성함 또는 별명)을 입력해 주세요." });
      }
      markUserOnline(nickname);
      ensureTodayState();
      saveStore();
      broadcastUpdate("presence");
      return sendJson(res, 200, {
        ok: true,
        nickname,
        state: buildStatePayload(nickname)
      });
    }

    // 3-1. 닉네임 수정 (리더보드·인사말·빙고 기록 일괄 변경)
    if (req.method === "POST" && pathname === "/api/rename") {
      const body = await readJsonBody(req);
      const oldNick = cleanNickname(body.oldNickname || body.nickname);
      const newNick = cleanNickname(body.newNickname);
      if (!oldNick) return sendJson(res, 400, { error: "먼저 닉네임을 입력해 주세요." });
      if (!newNick) return sendJson(res, 400, { error: "새 닉네임을 입력해 주세요." });
      if (oldNick === newNick) return sendJson(res, 400, { error: "기존 닉네임과 동일합니다." });

      const hasDup = Boolean(store.users[newNick]) || GAME_TYPES.some((g) => Boolean(store.gameScores[g] && store.gameScores[g][newNick]));
      if (hasDup) {
        return sendJson(res, 409, { error: "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해 주세요." });
      }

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

      heartbeats.delete(oldNick);
      heartbeats.set(newNick, now);
      sseClients.forEach((client) => {
        if (client.nickname === oldNick) client.nickname = newNick;
      });

      saveStore();
      broadcastUpdate("rename");
      return sendJson(res, 200, {
        ok: true,
        nickname: newNick,
        state: buildStatePayload(newNick)
      });
    }

    if (req.method === "POST" && pathname === "/api/heartbeat") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      if (nickname) markUserOnline(nickname);
      return sendJson(res, 200, { ok: true, presence: getOnlineUsersSummary() });
    }

    // 4. 스도쿠 / 십자말풀이 / 테트리스 점수 제출 API
    if (req.method === "POST" && pathname === "/api/score") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const game = body.game;
      const score = Number(body.score);
      const detail = body.detail || "";

      if (!nickname) {
        return sendJson(res, 400, { error: "먼저 닉네임을 입력해 주세요." });
      }
      if (!["sudoku", "crossword", "tetris"].includes(game)) {
        return sendJson(res, 400, { error: "점수를 기록할 게임을 확인해 주세요." });
      }
      if (!Number.isFinite(score) || score <= 0) {
        return sendJson(res, 400, { error: "기록할 점수가 0점보다 커야 합니다." });
      }

      markUserOnline(nickname);
      const result = recordGameScore({ nickname, game, score, detail });
      broadcastUpdate("score");

      return sendJson(res, 200, {
        ok: true,
        ...result,
        state: buildStatePayload(nickname)
      });
    }

    // 5. 빙고 보드 완성 (3명 이상 동시 접속 조건 검증 포함)
    if (req.method === "POST" && pathname === "/api/board") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      if (!nickname) {
        return sendJson(res, 400, { error: "먼저 닉네임을 입력해 주세요." });
      }
      markUserOnline(nickname);

      const presence = getOnlineUsersSummary();
      if (!presence.bingoUnlocked) {
        return sendJson(res, 403, {
          error: `빙고 게임은 3명 이상 동시 접속 중일 때만 진행할 수 있습니다. (현재 ${presence.onlineCount}명 접속 중)`
        });
      }

      const { dayState } = ensureTodayState();
      const existing = dayState.boards[nickname];
      if (existing && existing.locked) {
        return sendJson(res, 400, { error: "이미 오늘의 빙고판을 완성하셨습니다." });
      }
      if (!Array.isArray(body.cells) || body.cells.length !== 9) {
        return sendJson(res, 400, { error: "9칸의 단어를 모두 전달해 주세요." });
      }

      const cleanedCells = body.cells.map((c) => cleanDisplayWord(c));
      const lockNow = Boolean(body.lock);

      if (lockNow) {
        const norms = [];
        for (let i = 0; i < 9; i++) {
          const norm = normalizeWord(cleanedCells[i]);
          if (!norm) {
            return sendJson(res, 400, { error: `${i + 1}번째 칸이 비어 있습니다. 9칸을 모두 채워 주세요!` });
          }
          if (norms.includes(norm)) {
            return sendJson(res, 400, { error: `'${cleanedCells[i]}' 단어가 중복되었습니다. 서로 다른 단어로 채워 주세요!` });
          }
          norms.push(norm);
        }
      }

      dayState.boards[nickname] = {
        cells: cleanedCells,
        locked: lockNow,
        lockedAt: lockNow ? Date.now() : null,
        firstBingoAt: null,
        callsUsed: 0
      };

      evaluateDayState(dayState);
      saveStore();
      broadcastUpdate("board");

      return sendJson(res, 200, {
        ok: true,
        state: buildStatePayload(nickname)
      });
    }

    // 6. 빙고 단어 외치기
    if (req.method === "POST" && pathname === "/api/call-word") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const word = cleanDisplayWord(body.word);
      const norm = normalizeWord(word);

      if (!nickname) return sendJson(res, 400, { error: "닉네임 정보가 없습니다." });
      if (!norm) return sendJson(res, 400, { error: "외칠 단어를 입력해 주세요." });

      markUserOnline(nickname);
      const { dayState } = ensureTodayState();
      const myBoard = dayState.boards[nickname];

      if (!myBoard || !myBoard.locked) {
        return sendJson(res, 400, { error: "먼저 내 빙고판 9칸을 완성해 주세요!" });
      }
      if ((myBoard.callsUsed || 0) >= MAX_CALLS_PER_USER) {
        return sendJson(res, 400, { error: `오늘 외칠 수 있는 단어(${MAX_CALLS_PER_USER}개)를 모두 사용하셨습니다.` });
      }
      if (dayState.calledWords.some((c) => c.norm === norm)) {
        return sendJson(res, 400, { error: `'${word}' 단어는 이미 오늘 불린 단어입니다.` });
      }

      dayState.calledWords.push({
        word,
        norm,
        by: nickname,
        at: Date.now()
      });
      myBoard.callsUsed = (myBoard.callsUsed || 0) + 1;

      evaluateDayState(dayState);
      saveStore();
      broadcastUpdate("word-called");

      return sendJson(res, 200, {
        ok: true,
        calledWord: word,
        state: buildStatePayload(nickname)
      });
    }

    // 7. 인사 방명록 작성 및 공감
    if (req.method === "POST" && pathname === "/api/guestbook") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";

      if (!nickname) return sendJson(res, 400, { error: "닉네임을 먼저 입력해 주세요." });
      if (!message) return sendJson(res, 400, { error: "친구들에게 전할 인사말을 적어 주세요." });

      markUserOnline(nickname);
      const entry = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        nickname,
        message,
        createdAt: Date.now(),
        likes: []
      };

      store.guestbook.push(entry);
      if (store.guestbook.length > 200) store.guestbook = store.guestbook.slice(-200);

      saveStore();
      broadcastUpdate("guestbook");

      return sendJson(res, 200, {
        ok: true,
        entry,
        state: buildStatePayload(nickname)
      });
    }

    if (req.method === "POST" && pathname === "/api/guestbook/like") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const messageId = body.messageId;
      if (!nickname || !messageId) return sendJson(res, 400, { error: "잘못된 요청입니다." });

      const target = (store.guestbook || []).find((m) => m.id === messageId);
      if (!target) return sendJson(res, 404, { error: "인사말을 찾을 수 없습니다." });

      target.likes = Array.isArray(target.likes) ? target.likes : [];
      const idx = target.likes.indexOf(nickname);
      if (idx >= 0) target.likes.splice(idx, 1);
      else target.likes.push(nickname);

      saveStore();
      broadcastUpdate("guestbook");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    if (req.method === "POST" && pathname === "/api/guestbook/edit") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      if (!nickname || !body.messageId || !message) return sendJson(res, 400, { error: "수정할 내용을 입력해 주세요." });
      const target = (store.guestbook || []).find((m) => m.id === body.messageId);
      if (!target) return sendJson(res, 404, { error: "인사말을 찾을 수 없습니다." });
      if (target.nickname !== nickname) return sendJson(res, 403, { error: "본인이 작성한 글만 수정할 수 있습니다." });
      target.message = message;
      target.editedAt = Date.now();
      saveStore();
      broadcastUpdate("guestbook");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    if (req.method === "POST" && pathname === "/api/guestbook/delete") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname);
      const idx = (store.guestbook || []).findIndex((m) => m.id === body.messageId);
      if (idx < 0) return sendJson(res, 404, { error: "인사말을 찾을 수 없습니다." });
      if (store.guestbook[idx].nickname !== nickname) return sendJson(res, 403, { error: "본인이 작성한 글만 삭제할 수 있습니다." });
      store.guestbook.splice(idx, 1);
      saveStore();
      broadcastUpdate("guestbook");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    // 8. 체험용 예시 친구(점수 + 동시접속 3명 조건 체험)
    if (req.method === "POST" && pathname === "/api/demo/populate") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname || "");
      populateDemoFriends(nickname);
      broadcastUpdate("update");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    if (req.method === "POST" && pathname === "/api/demo/clear") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname || "");
      clearDemoFriends();
      broadcastUpdate("update");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    if (req.method === "POST" && pathname === "/api/topic/next") {
      const body = await readJsonBody(req);
      const nickname = cleanNickname(body.nickname || "");
      store.keywordManualOffset = (store.keywordManualOffset || 0) + 1;
      ensureTodayState();
      saveStore();
      broadcastUpdate("midnight");
      return sendJson(res, 200, { ok: true, state: buildStatePayload(nickname) });
    }

    if (req.method === "GET") {
      return serveStaticFile(pathname, res);
    }

    sendJson(res, 404, { error: "지원하지 않는 경로입니다." });
  } catch (err) {
    console.error("API 처리 오류:", err);
    sendJson(res, 500, { error: err.message || "서버 오류가 발생했습니다." });
  }
});

server.listen(PORT, () => {
  const meta = getCurrentGameMeta();
  console.log("====================================================");
  console.log(`🎉 [오랜 벗 7인의 4종 게임 사랑방] 서버가 시작되었습니다!`);
  console.log(`👉 접속 주소: http://localhost:${PORT}`);
  console.log(`📅 오늘 날짜(KST): ${meta.dateKey}`);
  console.log(`🎮 게임 순서: 스도쿠 · 십자말풀이 · 테트리스 · 빙고(3인 이상 접속 시)`);
  console.log("====================================================");
});
