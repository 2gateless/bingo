(() => {
  const STORAGE_NICK_KEY = "friends_bingo_nickname";
  const STORAGE_FONT_KEY = "friends_bingo_font_xl";
  const STORAGE_SOUND_KEY = "friends_bingo_sound";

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

  let myNickname = localStorage.getItem(STORAGE_NICK_KEY) || "";
  let isFontXl = localStorage.getItem(STORAGE_FONT_KEY) === "true";
  let isSoundOn = localStorage.getItem(STORAGE_SOUND_KEY) !== "false";

  let appState = null;
  let currentGameView = null; // null(로비) | 'sudoku' | 'crossword' | 'tetris' | 'bingo'
  let activeLeaderboardTab = "overall";

  // 빙고 상태
  let draftCells = Array(9).fill("");
  let activeSlotIndex = 0;
  let currentRoundKey = null;
  let prevLineCount = 0;
  let prevMatchedCount = 0;
  let sseSource = null;
  let countdownSeconds = 0;

  // DOM 요소
  const loginOverlay = document.getElementById("loginOverlay");
  const loginForm = document.getElementById("loginForm");
  const nicknameInput = document.getElementById("nicknameInput");
  const recentNickHint = document.getElementById("recentNickHint");

  const backToLobbyTopBtn = document.getElementById("backToLobbyTopBtn");
  const backToLobbyBtn = document.getElementById("backToLobbyBtn");
  const fontToggleBtn = document.getElementById("fontToggleBtn");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const changeNickBtn = document.getElementById("changeNickBtn");
  const currentUserLabel = document.getElementById("currentUserLabel");

  const onlineCountText = document.getElementById("onlineCountText");
  const onlineUsersList = document.getElementById("onlineUsersList");
  const bingoGatePill = document.getElementById("bingoGatePill");

  const lobbySection = document.getElementById("lobbySection");
  const activeGameWrapper = document.getElementById("activeGameWrapper");
  const bingoChoiceCard = document.getElementById("bingoChoiceCard");
  const bingoCardTag = document.getElementById("bingoCardTag");
  const startBingoBtn = document.getElementById("startBingoBtn");
  const quickBingoSwitchBtn = document.getElementById("quickBingoSwitchBtn");

  const cardStatSudoku = document.getElementById("cardStatSudoku");
  const cardStatCrossword = document.getElementById("cardStatCrossword");
  const cardStatTetris = document.getElementById("cardStatTetris");
  const cardStatBingo = document.getElementById("cardStatBingo");

  const gameViews = {
    sudoku: document.getElementById("gameViewSudoku"),
    crossword: document.getElementById("gameViewCrossword"),
    tetris: document.getElementById("gameViewTetris"),
    bingo: document.getElementById("gameViewBingo")
  };

  // 빙고 DOM
  const todayDateLabel = document.getElementById("todayDateLabel");
  const keywordCategoryBadge = document.getElementById("keywordCategoryBadge");
  const midnightCountdown = document.getElementById("midnightCountdown");
  const keywordHeading = document.getElementById("keywordHeading");
  const keywordSubtitle = document.getElementById("keywordSubtitle");
  const boardStateBadge = document.getElementById("boardStateBadge");
  const myScoreSummary = document.getElementById("myScoreSummary");
  const myMatchedCount = document.getElementById("myMatchedCount");
  const myLineCount = document.getElementById("myLineCount");
  const myDailyScore = document.getElementById("myDailyScore");
  const bingoCelebration = document.getElementById("bingoCelebration");
  const bingoGrid = document.getElementById("bingoGrid");
  const boardEditorPanel = document.getElementById("boardEditorPanel");
  const suggestionChips = document.getElementById("suggestionChips");
  const autoFillBtn = document.getElementById("autoFillBtn");
  const clearBoardBtn = document.getElementById("clearBoardBtn");
  const lockBoardBtn = document.getElementById("lockBoardBtn");
  const boardPlayPanel = document.getElementById("boardPlayPanel");
  const callsRemainingBadge = document.getElementById("callsRemainingBadge");
  const myQuickCallRow = document.getElementById("myQuickCallRow");
  const myUncalledChips = document.getElementById("myUncalledChips");
  const callWordForm = document.getElementById("callWordForm");
  const callWordInput = document.getElementById("callWordInput");
  const callWordSubmitBtn = document.getElementById("callWordSubmitBtn");
  const calledWordsList = document.getElementById("calledWordsList");
  const sharedWordsSection = document.getElementById("sharedWordsSection");
  const sharedWordsList = document.getElementById("sharedWordsList");
  const bingoTodayFriendsList = document.getElementById("bingoTodayFriendsList");

  // 점수판 & 방명록 DOM
  const leaderboardContent = document.getElementById("leaderboardContent");
  const recentScoreFeedBox = document.getElementById("recentScoreFeedBox");
  const recentScoreFeedList = document.getElementById("recentScoreFeedList");
  const guestbookForm = document.getElementById("guestbookForm");
  const guestbookInput = document.getElementById("guestbookInput");
  const guestbookList = document.getElementById("guestbookList");

  const copyLinkBtn = document.getElementById("copyLinkBtn");
  const demoPopulateBtn = document.getElementById("demoPopulateBtn");
  const demoClearBtn = document.getElementById("demoClearBtn");
  const nextTopicBtn = document.getElementById("nextTopicBtn");
  const toastBanner = document.getElementById("toastBanner");

  const friendBoardModal = document.getElementById("friendBoardModal");
  const friendModalTitle = document.getElementById("friendModalTitle");
  const friendModalStats = document.getElementById("friendModalStats");
  const friendModalGrid = document.getElementById("friendModalGrid");
  const closeFriendModalBtn = document.getElementById("closeFriendModalBtn");

  function normalizeWord(word) {
    if (!word) return "";
    return word
      .trim()
      .toLowerCase()
      .replace(/[\s~`!@#$%^&*()_\-+={}[\]|\\:;"'<>,.?/·•]/g, "");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    toastBanner.textContent = msg;
    toastBanner.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.classList.add("hidden");
    }, 3500);
  }

  function playChime(type = "match") {
    if (!isSoundOn) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = type === "bingo" ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.13, ctx.currentTime + idx * 0.1 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.1 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.1);
        osc.stop(ctx.currentTime + idx * 0.1 + 0.32);
      });
    } catch (_) {}
  }

  function formatRelativeTime(ts) {
    if (!ts) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return "방금 전";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`;
    const d = new Date(ts);
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  }

  function formatCountdown(sec) {
    const s = Math.max(0, sec);
    const hrs = String(Math.floor(s / 3600)).padStart(2, "0");
    const mins = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const secs = String(s % 60).padStart(2, "0");
    return `${hrs}시간 ${mins}분 ${secs}초`;
  }

  setInterval(() => {
    if (countdownSeconds > 0) {
      countdownSeconds -= 1;
      midnightCountdown.textContent = formatCountdown(countdownSeconds);
    }
  }, 1000);

  function applyPreferences() {
    document.documentElement.classList.toggle("font-xl", isFontXl);
    fontToggleBtn.textContent = isFontXl ? "🔍 기본 큰 글자로" : "🔍 글자 아주 크게";
    soundToggleBtn.textContent = isSoundOn ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
  }

  fontToggleBtn.addEventListener("click", () => {
    isFontXl = !isFontXl;
    localStorage.setItem(STORAGE_FONT_KEY, String(isFontXl));
    applyPreferences();
    showToast(isFontXl ? "글자를 아주 크게 키웠습니다." : "기본 큰 글자 크기로 변경했습니다.");
  });

  soundToggleBtn.addEventListener("click", () => {
    isSoundOn = !isSoundOn;
    localStorage.setItem(STORAGE_SOUND_KEY, String(isSoundOn));
    applyPreferences();
    if (isSoundOn) playChime("match");
  });

  async function apiPost(url, payload) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "요청 처리 중 오류가 발생했습니다.");
    return data;
  }

  // SoloGames(스도쿠·십자말풀이·테트리스) 점수 등록 연결
  window.SoloGames.configure({
    getDateKey: () => (appState && appState.today ? appState.today.dateKey : "2026-12-02"),
    showToast,
    playChime,
    submitScore: async (game, score, detail) => {
      if (!myNickname) return;
      try {
        const res = await apiPost("/api/score", {
          nickname: myNickname,
          game,
          score,
          detail
        });
        activeLeaderboardTab = game;
        syncLeaderboardTabsUi();
        handleNewState(res.state);
        showToast(
          res.isNewRecord
            ? `🎉 신기록 달성! ${score.toLocaleString()}점이 최고점수 보드판에 등록되었습니다!`
            : `🏆 ${score.toLocaleString()}점이 보드판 기록에 반영되었습니다!`
        );
      } catch (err) {
        showToast(`⚠️ ${err.message}`);
      }
    }
  });

  // 게임 선택 및 화면 전환
  function openGame(gameName) {
    if (gameName === "bingo") {
      const unlocked = appState && appState.presence && appState.presence.bingoUnlocked;
      if (!unlocked) {
        const cnt = (appState && appState.presence && appState.presence.onlineCount) || 0;
        showToast(`🔒 추억 빙고는 3명 이상 동시 접속 중일 때 선택할 수 있습니다. (현재 ${cnt}명 접속 중)`);
        return;
      }
    }

    window.SoloGames.pauseBackgroundGames();
    currentGameView = gameName;

    lobbySection.classList.add("hidden");
    activeGameWrapper.classList.remove("hidden");
    backToLobbyTopBtn.classList.remove("hidden");

    Object.keys(gameViews).forEach((key) => {
      gameViews[key].classList.toggle("hidden", key !== gameName);
    });

    document.querySelectorAll(".quick-switch-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.game === gameName);
    });

    // 해당 게임 초기화/시작
    if (gameName === "sudoku") {
      window.SoloGames.startSudoku("6x6", false);
    } else if (gameName === "crossword") {
      window.SoloGames.startCrossword(false);
    } else if (gameName === "tetris") {
      window.SoloGames.mountTetrisShell();
    }

    // 점수판 탭도 현재 선택한 게임으로 맞춰주기
    activeLeaderboardTab = gameName;
    syncLeaderboardTabsUi();
    if (appState) renderLeaderboards(appState);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showLobby() {
    window.SoloGames.pauseBackgroundGames();
    currentGameView = null;
    activeGameWrapper.classList.add("hidden");
    lobbySection.classList.remove("hidden");
    backToLobbyTopBtn.classList.add("hidden");
    activeLeaderboardTab = "overall";
    syncLeaderboardTabsUi();
    if (appState) renderLeaderboards(appState);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll(".start-game-btn").forEach((btn) => {
    btn.addEventListener("click", () => openGame(btn.dataset.game));
  });

  document.querySelectorAll(".quick-switch-btn").forEach((btn) => {
    btn.addEventListener("click", () => openGame(btn.dataset.game));
  });

  backToLobbyBtn.addEventListener("click", showLobby);
  backToLobbyTopBtn.addEventListener("click", showLobby);

  // SSE 연결
  function connectSSE() {
    if (sseSource) {
      sseSource.close();
      sseSource = null;
    }
    if (!myNickname) return;

    sseSource = new EventSource(`/api/events?nickname=${encodeURIComponent(myNickname)}`);
    ["init", "update", "presence", "score", "board", "word-called", "guestbook", "midnight"].forEach((evt) => {
      sseSource.addEventListener(evt, (e) => {
        try {
          const payload = JSON.parse(e.data);
          handleNewState(payload);
        } catch (err) {
          console.error("SSE 파싱 오류:", err);
        }
      });
    });
  }

  setInterval(() => {
    if (myNickname && loginOverlay.classList.contains("hidden")) {
      apiPost("/api/heartbeat", { nickname: myNickname }).catch(() => {});
    }
  }, 25000);

  // 상태 업데이트 처리
  function handleNewState(state) {
    appState = state;
    countdownSeconds = state.today.secondsUntilMidnight;
    midnightCountdown.textContent = formatCountdown(countdownSeconds);

    if (currentRoundKey !== state.today.dayRoundKey) {
      currentRoundKey = state.today.dayRoundKey;
      draftCells = Array(9).fill("");
      activeSlotIndex = 0;
      prevLineCount = 0;
      prevMatchedCount = 0;
    }

    const myBoard = state.today.myBoard;
    if (myBoard && myBoard.locked) {
      if (myBoard.lineCount > prevLineCount) {
        playChime("bingo");
        showToast(`🎉 빙고 ${myBoard.lineCount}줄을 완성하셨습니다!`);
      } else if (myBoard.matchedCount > prevMatchedCount) {
        playChime("match");
      }
      prevLineCount = myBoard.lineCount;
      prevMatchedCount = myBoard.matchedCount;
    }

    renderPresenceAndBingoGate(state);
    renderLobbyStats(state);
    renderBingoView(state.today);
    renderLeaderboards(state);
    renderGuestbook(state.guestbook, state.presence);

    demoClearBtn.classList.toggle("hidden", !state.hasDemoData);
  }

  // 실시간 접속자 및 빙고 3인 이상 잠금 해제 상태 렌더링
  function renderPresenceAndBingoGate(state) {
    const { onlineCount, bingoMinOnline, bingoUnlocked, members } = state.presence;
    onlineCountText.textContent = onlineCount;

    if (!members || members.length === 0) {
      onlineUsersList.innerHTML = `<span class="user-pill offline">첫 번째로 입장해 보세요!</span>`;
    } else {
      onlineUsersList.innerHTML = members
        .map((m) => {
          const isMe = m.nickname === myNickname;
          if (m.online) {
            return `<span class="user-pill ${isMe ? "is-me" : ""}">🟢 ${escapeHtml(m.nickname)}${isMe ? " (나)" : ""}</span>`;
          }
          return `<span class="user-pill offline">⚪ ${escapeHtml(m.nickname)} <small>(다녀감)</small></span>`;
        })
        .join("");
    }

    // 상단 빙고 개방 배지
    if (bingoUnlocked) {
      bingoGatePill.className = "participation-pill unlocked";
      bingoGatePill.textContent = `🟢 ${onlineCount}명 동시 접속 확인! 추억 빙고 입장 가능`;
    } else {
      bingoGatePill.className = "participation-pill";
      bingoGatePill.textContent = `🔒 빙고 개방: 3명 이상 동시 접속 필요 (현재 ${onlineCount}/${bingoMinOnline}명)`;
    }

    // 로비 4번째 카드(빙고) 잠금/활성화 전환
    bingoChoiceCard.classList.toggle("locked-game-card", !bingoUnlocked);
    startBingoBtn.disabled = !bingoUnlocked;
    quickBingoSwitchBtn.disabled = !bingoUnlocked;

    if (bingoUnlocked) {
      bingoCardTag.className = "choice-tag group-open-tag";
      bingoCardTag.textContent = `🟢 ${onlineCount}명 접속 중 · 입장 가능!`;
      startBingoBtn.textContent = "추억 빙고 시작하기 →";
      quickBingoSwitchBtn.textContent = `🎯 빙고 (${onlineCount}명 접속)`;
    } else {
      bingoCardTag.className = "choice-tag group-locked-tag";
      bingoCardTag.textContent = `🔒 3명 이상 동시 접속 시 열림`;
      startBingoBtn.textContent = `🔒 현재 ${onlineCount}/${bingoMinOnline}명 접속 중`;
      quickBingoSwitchBtn.textContent = `🔒 빙고 (${onlineCount}/3명)`;
    }
  }

  // 로비 각 게임 카드에 현재 1위 기록 표시
  function renderLobbyStats(state) {
    const byGame = (state.leaderboards && state.leaderboards.byGame) || {};

    function formatTop(gameKey) {
      const list = byGame[gameKey] || [];
      if (list.length === 0) return "첫 기록의 주인공이 되어 보세요!";
      const top = list[0];
      return `🥇 현재 1위: ${top.nickname} (${top.bestScore.toLocaleString()}점)`;
    }

    cardStatSudoku.textContent = formatTop("sudoku");
    cardStatCrossword.textContent = formatTop("crossword");
    cardStatTetris.textContent = formatTop("tetris");

    if (state.presence.bingoUnlocked) {
      cardStatBingo.textContent = `오늘 키워드: “${state.today.keyword.title}”`;
    } else {
      const need = Math.max(0, state.presence.bingoMinOnline - state.presence.onlineCount);
      cardStatBingo.textContent = `친구 ${need}명이 더 동시 접속하면 열립니다!`;
    }
  }

  // 추억 빙고 화면 렌더링
  function renderBingoView(today) {
    todayDateLabel.textContent = `${Number(today.year)}년 ${Number(today.month)}월 ${Number(today.day)}일`;
    keywordCategoryBadge.textContent = today.keyword.category;
    keywordHeading.textContent = `“${today.keyword.title}”`;
    keywordSubtitle.textContent = today.keyword.subtitle;

    const myBoard = today.myBoard;
    const isLocked = Boolean(myBoard && myBoard.locked);

    boardStateBadge.textContent = isLocked ? "✅ 빙고판 완성됨" : "✏️ 9칸 채우는 중";
    boardStateBadge.className = `status-badge ${isLocked ? "status-locked" : "status-editing"}`;

    boardEditorPanel.classList.toggle("hidden", isLocked);
    boardPlayPanel.classList.toggle("hidden", !isLocked);
    myScoreSummary.classList.toggle("hidden", !isLocked);

    if (!isLocked) {
      bingoCelebration.classList.add("hidden");
      renderEditableBingoGrid(today.keyword.suggestions);
    } else {
      renderLockedBingoGrid(myBoard, today);
    }
  }

  function renderEditableBingoGrid(suggestions) {
    const existingInputs = bingoGrid.querySelectorAll(".cell-input");
    if (existingInputs.length !== 9) {
      bingoGrid.innerHTML = draftCells
        .map(
          (val, idx) => `
          <div class="bingo-cell ${idx === activeSlotIndex ? "active-slot" : ""}" data-slot="${idx}">
            <span class="cell-num-tag">${idx + 1}번 칸</span>
            <input
              type="text"
              class="cell-input"
              data-index="${idx}"
              maxlength="14"
              value="${escapeHtml(val)}"
              placeholder="단어 입력"
            />
          </div>
        `
        )
        .join("");

      bingoGrid.querySelectorAll(".cell-input").forEach((inp) => {
        const idx = Number(inp.dataset.index);
        inp.addEventListener("focus", () => {
          activeSlotIndex = idx;
          bingoGrid.querySelectorAll(".bingo-cell").forEach((c) => {
            c.classList.toggle("active-slot", Number(c.dataset.slot) === activeSlotIndex);
          });
        });
        inp.addEventListener("input", (e) => {
          draftCells[idx] = e.target.value;
          renderBingoSuggestionChips(appState.today.keyword.suggestions);
        });
      });
    } else {
      existingInputs.forEach((inp, idx) => {
        if (document.activeElement !== inp) inp.value = draftCells[idx] || "";
      });
    }
    renderBingoSuggestionChips(suggestions);
  }

  function renderBingoSuggestionChips(suggestions) {
    const usedNorms = new Set(draftCells.map((c) => normalizeWord(c)).filter(Boolean));
    suggestionChips.innerHTML = (suggestions || [])
      .map((word) => {
        const selected = usedNorms.has(normalizeWord(word));
        return `<button type="button" class="word-chip ${selected ? "selected" : ""}" data-word="${escapeHtml(word)}">
          ${selected ? "✓ " : "+ "}${escapeHtml(word)}
        </button>`;
      })
      .join("");

    suggestionChips.querySelectorAll(".word-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const word = btn.dataset.word;
        const norm = normalizeWord(word);
        const existingIdx = draftCells.findIndex((c) => normalizeWord(c) === norm);

        if (existingIdx >= 0) {
          draftCells[existingIdx] = "";
          activeSlotIndex = existingIdx;
        } else {
          let targetIdx = !normalizeWord(draftCells[activeSlotIndex])
            ? activeSlotIndex
            : draftCells.findIndex((c) => !normalizeWord(c));
          if (targetIdx === -1) {
            showToast("9칸이 모두 찼습니다! 완성 버튼을 눌러 주세요.");
            return;
          }
          draftCells[targetIdx] = word;
          const nextEmpty = draftCells.findIndex((c) => !normalizeWord(c));
          if (nextEmpty !== -1) activeSlotIndex = nextEmpty;
        }

        bingoGrid.innerHTML = "";
        renderEditableBingoGrid(suggestions);
      });
    });
  }

  autoFillBtn.addEventListener("click", () => {
    if (!appState) return;
    const suggestions = [...(appState.today.keyword.suggestions || [])];
    const usedNorms = new Set(draftCells.map((c) => normalizeWord(c)).filter(Boolean));
    const available = suggestions.filter((w) => !usedNorms.has(normalizeWord(w)));
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [available[i], available[j]] = [available[j], available[i]];
    }
    let ptr = 0;
    for (let i = 0; i < 9; i++) {
      if (!normalizeWord(draftCells[i]) && ptr < available.length) draftCells[i] = available[ptr++];
    }
    bingoGrid.innerHTML = "";
    renderEditableBingoGrid(appState.today.keyword.suggestions);
    showToast("빈칸을 추천 단어로 채웠습니다!");
  });

  clearBoardBtn.addEventListener("click", () => {
    draftCells = Array(9).fill("");
    activeSlotIndex = 0;
    bingoGrid.innerHTML = "";
    if (appState) renderEditableBingoGrid(appState.today.keyword.suggestions);
  });

  lockBoardBtn.addEventListener("click", async () => {
    if (!myNickname) return;
    bingoGrid.querySelectorAll(".cell-input").forEach((inp, idx) => {
      draftCells[idx] = inp.value.trim();
    });
    try {
      lockBoardBtn.disabled = true;
      const res = await apiPost("/api/board", {
        nickname: myNickname,
        cells: draftCells,
        lock: true
      });
      playChime("match");
      showToast("🎯 빙고판이 완성되었습니다! 이제 단어를 외쳐 보세요!");
      handleNewState(res.state);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    } finally {
      lockBoardBtn.disabled = false;
    }
  });

  function renderLockedBingoGrid(myBoard, today) {
    myMatchedCount.textContent = `${myBoard.matchedCount} / 9칸`;
    myLineCount.textContent = `${myBoard.lineCount}줄`;
    myDailyScore.textContent = `${myBoard.score}점`;

    const lineCellSet = new Set();
    (myBoard.completedLines || []).forEach((lineIdx) => {
      BINGO_LINES[lineIdx].forEach((cIdx) => lineCellSet.add(cIdx));
    });

    if (myBoard.lineCount > 0) {
      bingoCelebration.classList.remove("hidden");
      bingoCelebration.innerHTML = myBoard.isFirstBingoWinner
        ? `🏅 오늘 가장 먼저 첫 한 줄을 완성하셨습니다! (현재 ${myBoard.lineCount}줄 빙고 · ${myBoard.score}점)`
        : `🎉 현재 <strong>${myBoard.lineCount}줄 빙고</strong>를 완성하셨습니다! (${myBoard.score}점)`;
    } else {
      bingoCelebration.classList.add("hidden");
    }

    bingoGrid.innerHTML = myBoard.cells
      .map((word, idx) => {
        const matched = myBoard.matchedMask[idx];
        const inLine = lineCellSet.has(idx);
        return `
          <div class="bingo-cell locked-cell ${matched ? "matched-cell" : ""} ${inLine ? "bingo-line-cell" : ""}">
            <span class="cell-num-tag">${idx + 1}</span>
            <span class="cell-word-text">${escapeHtml(word)}</span>
            <span class="cell-match-stamp">${matched ? "⭕ 정답!" : "대기 중"}</span>
          </div>
        `;
      })
      .join("");

    const remaining = Math.max(0, today.maxCallsPerUser - (myBoard.callsUsed || 0));
    callsRemainingBadge.textContent = `남은 기회: ${remaining}회`;
    callWordInput.disabled = remaining === 0;
    callWordSubmitBtn.disabled = remaining === 0;

    const uncalledMyWords = myBoard.cells.filter((_, idx) => !myBoard.matchedMask[idx]);
    if (remaining > 0 && uncalledMyWords.length > 0) {
      myQuickCallRow.classList.remove("hidden");
      myUncalledChips.innerHTML = uncalledMyWords
        .map((w) => `<button type="button" class="word-chip quick-call-chip" data-word="${escapeHtml(w)}">📢 ${escapeHtml(w)}</button>`)
        .join("");
      myUncalledChips.querySelectorAll(".quick-call-chip").forEach((btn) => {
        btn.addEventListener("click", () => submitCallWord(btn.dataset.word));
      });
    } else {
      myQuickCallRow.classList.add("hidden");
    }

    calledWordsList.innerHTML = (today.calledWords || [])
      .map((item) => `<span class="called-pill">⭕ ${escapeHtml(item.word)} <small>· ${escapeHtml(item.by)}</small></span>`)
      .join("");

    if (today.sharedWords && today.sharedWords.length > 0) {
      sharedWordsSection.classList.remove("hidden");
      sharedWordsList.innerHTML = today.sharedWords
        .map((sw) => `<span class="called-pill">🤝 ${escapeHtml(sw.word)} <small>(${sw.count}명 일치)</small></span>`)
        .join("");
    } else {
      sharedWordsSection.classList.add("hidden");
    }

    // 오늘 빙고 참여 친구 목록
    bingoTodayFriendsList.innerHTML = (today.rankings || [])
      .map((r) => {
        const miniDots = (r.matchedMask || Array(9).fill(false))
          .map((hit) => `<span class="mini-dot ${hit ? "hit" : ""}"></span>`)
          .join("");
        return `
          <div class="rank-item">
            <div class="rank-left">
              <div class="rank-medal">${r.rank}</div>
              <div>
                <div class="rank-name-row">${escapeHtml(r.nickname)}</div>
                <div class="rank-meta">맞힌 칸 ${r.matchedCount}/9 · ${r.lineCount}줄 완성</div>
              </div>
            </div>
            <div class="rank-right">
              <div class="mini-grid" data-friend="${escapeHtml(r.nickname)}" title="눌러서 빙고판 보기">${miniDots}</div>
              <div class="rank-score-num">${r.score}점</div>
            </div>
          </div>
        `;
      })
      .join("");

    bingoTodayFriendsList.querySelectorAll(".mini-grid").forEach((el) => {
      el.addEventListener("click", () => openFriendModal(el.dataset.friend));
    });
  }

  async function submitCallWord(word) {
    if (!word || !word.trim()) return;
    try {
      callWordSubmitBtn.disabled = true;
      const res = await apiPost("/api/call-word", {
        nickname: myNickname,
        word: word.trim()
      });
      callWordInput.value = "";
      showToast(`📢 '${res.calledWord}' 단어를 외쳤습니다!`);
      handleNewState(res.state);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    } finally {
      callWordSubmitBtn.disabled = false;
    }
  }

  callWordForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitCallWord(callWordInput.value);
  });

  // 통합 최고점수 보드판 렌더링
  function syncLeaderboardTabsUi() {
    document.querySelectorAll(".lb-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeLeaderboardTab);
    });
  }

  document.querySelectorAll(".lb-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeLeaderboardTab = btn.dataset.tab;
      syncLeaderboardTabsUi();
      if (appState) renderLeaderboards(appState);
    });
  });

  function renderLeaderboards(state) {
    const lb = state.leaderboards || { overall: [], byGame: {}, recentFeed: [] };

    if (activeLeaderboardTab === "overall") {
      const rows = (lb.overall || []).filter((r) => r.combinedScore > 0 || r.totalPlays > 0);
      if (rows.length === 0) {
        leaderboardContent.innerHTML = `<div class="empty-state">아직 등록된 점수가 없습니다.<br/>위에서 원하는 게임을 골라 첫 기록을 남겨 보세요!</div>`;
      } else {
        leaderboardContent.innerHTML = rows
          .map((r) => {
            const isMe = r.nickname === myNickname;
            const medal = r.rank === 1 ? "👑" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `${r.rank}`;
            return `
              <div class="rank-item ${r.rank === 1 ? "rank-1" : ""} ${isMe ? "is-me-row" : ""}">
                <div class="rank-left">
                  <div class="rank-medal">${medal}</div>
                  <div>
                    <div class="rank-name-row">${escapeHtml(r.nickname)}${isMe ? " (나)" : ""}</div>
                    <div class="rank-meta">
                      스도쿠 <strong>${r.sudokuBest}</strong> · 십자말 <strong>${r.crosswordBest}</strong> · 테트리스 <strong>${r.tetrisBest}</strong> · 빙고 <strong>${r.bingoBest}</strong>
                    </div>
                  </div>
                </div>
                <div class="rank-right">
                  <div class="rank-score-num">${r.combinedScore.toLocaleString()}점</div>
                </div>
              </div>
            `;
          })
          .join("");
      }
    } else {
      const rows = (lb.byGame && lb.byGame[activeLeaderboardTab]) || [];
      if (rows.length === 0) {
        leaderboardContent.innerHTML = `<div class="empty-state">이 게임에는 아직 등록된 점수가 없습니다.<br/>지금 도전해서 1등에 이름을 올려 보세요!</div>`;
      } else {
        leaderboardContent.innerHTML = rows
          .map((r) => {
            const isMe = r.nickname === myNickname;
            const medal = r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `${r.rank}`;
            return `
              <div class="rank-item ${r.rank === 1 ? "rank-1" : ""} ${isMe ? "is-me-row" : ""}">
                <div class="rank-left">
                  <div class="rank-medal">${medal}</div>
                  <div>
                    <div class="rank-name-row">${escapeHtml(r.nickname)}${isMe ? " (나)" : ""}</div>
                    <div class="rank-meta">
                      ${escapeHtml(r.lastDetail || "기록 달성")} · 도전 ${r.playCount}회 · ${formatRelativeTime(r.updatedAt)}
                    </div>
                  </div>
                </div>
                <div class="rank-right">
                  <div class="rank-score-num">${r.bestScore.toLocaleString()}점</div>
                </div>
              </div>
            `;
          })
          .join("");
      }
    }

    // 최근 점수 등록 피드
    const feed = lb.recentFeed || [];
    if (feed.length > 0) {
      recentScoreFeedBox.classList.remove("hidden");
      recentScoreFeedList.innerHTML = feed
        .slice(0, 6)
        .map(
          (f) => `<span class="feed-chip">
            🎯 <strong>${escapeHtml(f.nickname)}</strong>님 · ${escapeHtml(f.gameLabel)} <strong>${f.score.toLocaleString()}점</strong> (${formatRelativeTime(f.createdAt)})
          </span>`
        )
        .join("");
    } else {
      recentScoreFeedBox.classList.add("hidden");
    }
  }

  // 친구 빙고판 모달
  function openFriendModal(friendNick) {
    if (!appState) return;
    const target = (appState.today.rankings || []).find((r) => r.nickname === friendNick);
    if (!target) return;

    friendModalTitle.textContent = `🎯 ${target.nickname}님의 오늘 빙고판`;
    const canSee = appState.today.canSeeAnswers || target.nickname === myNickname;
    friendModalStats.textContent = canSee
      ? `점수 ${target.score}점 · 맞힌 칸 ${target.matchedCount}/9칸 · 완성 ${target.lineCount}줄`
      : "🔒 내 빙고판을 먼저 완성하면 친구가 적은 단어도 볼 수 있습니다.";

    friendModalGrid.innerHTML = (target.cells || [])
      .map((w, idx) => {
        const hit = target.matchedMask && target.matchedMask[idx];
        return `
          <div class="bingo-cell locked-cell ${hit ? "matched-cell" : ""}">
            <span class="cell-word-text">${escapeHtml(w)}</span>
            <span class="cell-match-stamp">${hit ? "⭕ 맞힘" : ""}</span>
          </div>
        `;
      })
      .join("");
    friendBoardModal.classList.remove("hidden");
  }

  closeFriendModalBtn.addEventListener("click", () => friendBoardModal.classList.add("hidden"));
  friendBoardModal.addEventListener("click", (e) => {
    if (e.target === friendBoardModal) friendBoardModal.classList.add("hidden");
  });

  // 인사 방명록
  document.querySelectorAll(".greeting-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      guestbookInput.value = chip.dataset.text;
      guestbookInput.focus();
    });
  });

  guestbookForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = guestbookInput.value.trim();
    if (!message) {
      showToast("친구들에게 전할 인사말을 입력해 주세요.");
      return;
    }
    try {
      const res = await apiPost("/api/guestbook", { nickname: myNickname, message });
      guestbookInput.value = "";
      showToast("💌 따뜻한 안부 인사를 남겼습니다!");
      handleNewState(res.state);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  });

  function renderGuestbook(entries, presence) {
    const onlineSet = new Set((presence && presence.onlineNicknames) || []);
    if (!entries || entries.length === 0) {
      guestbookList.innerHTML = `<div class="empty-state">첫 안부 인사를 남겨 보세요!</div>`;
      return;
    }

    guestbookList.innerHTML = entries
      .map((item) => {
        const isOnline = onlineSet.has(item.nickname);
        const likes = Array.isArray(item.likes) ? item.likes : [];
        const iLiked = likes.includes(myNickname);

        return `
          <article class="guestbook-item ${item.isSystem ? "system-msg" : ""}">
            <div class="gb-top">
              <span class="gb-author">${item.isSystem ? "🍵" : isOnline ? "🟢" : "⚪"} ${escapeHtml(item.nickname)}</span>
              <span class="gb-time">${formatRelativeTime(item.createdAt)}</span>
            </div>
            <p class="gb-message">${escapeHtml(item.message)}</p>
            ${
              item.isSystem
                ? ""
                : `<div class="gb-actions">
                    <button type="button" class="like-btn ${iLiked ? "liked" : ""}" data-id="${escapeHtml(item.id)}">
                      ❤️ 반가워요 ${likes.length > 0 ? `(${likes.length})` : ""}
                    </button>
                  </div>`
            }
          </article>
        `;
      })
      .join("");

    guestbookList.querySelectorAll(".like-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await apiPost("/api/guestbook/like", {
            nickname: myNickname,
            messageId: btn.dataset.id
          });
          handleNewState(res.state);
        } catch (_) {}
      });
    });
  }

  // 로그인 및 하단 편의 기능
  async function performLogin(nick) {
    const cleaned = nick.trim();
    if (!cleaned) return;
    try {
      const res = await apiPost("/api/login", { nickname: cleaned });
      myNickname = res.nickname;
      localStorage.setItem(STORAGE_NICK_KEY, myNickname);
      currentUserLabel.textContent = myNickname;
      loginOverlay.classList.add("hidden");
      handleNewState(res.state);
      connectSSE();
      showToast(`반갑습니다, ${myNickname}님! 원하시는 게임을 선택해 보세요.`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    performLogin(nicknameInput.value);
  });

  changeNickBtn.addEventListener("click", () => {
    nicknameInput.value = myNickname;
    loginOverlay.classList.remove("hidden");
    setTimeout(() => nicknameInput.focus(), 50);
  });

  copyLinkBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast("🔗 모임방 주소가 복사되었습니다! 카톡방에 붙여넣기 하세요.");
    } catch (_) {
      showToast(`주소창의 주소(${window.location.href})를 복사해 공유해 주세요.`);
    }
  });

  demoPopulateBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/demo/populate", { nickname: myNickname });
      handleNewState(res.state);
      showToast("👥 친구들의 게임 점수와 3인 동시 접속(빙고 개방) 예시가 채워졌습니다!");
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  });

  demoClearBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/demo/clear", { nickname: myNickname });
      if (currentGameView === "bingo" && !res.state.presence.bingoUnlocked) {
        showLobby();
      }
      handleNewState(res.state);
      showToast("🧹 체험용 데이터를 모두 지웠습니다.");
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  });

  nextTopicBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/topic/next", { nickname: myNickname });
      handleNewState(res.state);
      showToast("⏭️ 빙고 키워드를 다음 주제로 변경했습니다!");
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  });

  applyPreferences();
  if (myNickname) {
    nicknameInput.value = myNickname;
    recentNickHint.classList.remove("hidden");
    recentNickHint.textContent = `이전에 '${myNickname}' 이름으로 입장하셨습니다. 바로 입장하거나 변경하실 수 있습니다.`;
  }
  setTimeout(() => nicknameInput.focus(), 100);
})();
