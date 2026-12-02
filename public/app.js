(() => {
  const STORAGE_NICK_KEY = "friends_bingo_nickname";
  const STORAGE_SOUND_KEY = "friends_bingo_sound";

  const BINGO_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  const GAME_META = {
    sudoku: {
      icon: "🧩",
      name: "SUDOKU",
      helpHtml: `
        <p>가로·세로·굵은 네모 구역에 숫자가 겹치지 않게 채우는 퍼즐입니다.</p>
        <ul>
          <li>가벼운 <strong>6×6</strong>(1~6)과 정통 <strong>9×9</strong>(1~9) 중 고를 수 있습니다.</li>
          <li>빈칸을 누른 뒤 아래 숫자 버튼을 누르세요.</li>
          <li>막힐 때는 <strong>💡 힌트</strong>(3회)를 사용할 수 있습니다.</li>
        </ul>
      `
    },
    crossword: {
      icon: "✏️",
      name: "CrossWord",
      helpHtml: `
        <p>가로·세로 열쇠를 보고 알맞은 우리말 단어를 채우는 퍼즐입니다.</p>
        <ul>
          <li>칸이나 번호 버튼(<strong>→1, ↓2</strong>)을 눌러 문제를 고릅니다.</li>
          <li>아래 <strong>글자 버튼</strong>을 터치하거나 직접 타자로 입력할 수 있습니다.</li>
          <li>맞힌 낱말 수만큼 점수가 기록됩니다.</li>
        </ul>
      `
    },
    tetris: {
      icon: "🧱",
      name: "Tetris",
      helpHtml: `
        <p>내려오는 블록을 맞춰 가로 한 줄을 가득 채우면 줄이 지워집니다.</p>
        <ul>
          <li><strong>◀ ▶</strong> 이동 · <strong>↻</strong> 회전 · <strong>⤓</strong> 바로 내리기</li>
          <li>컴퓨터에서는 방향키와 스페이스바도 사용할 수 있습니다.</li>
          <li>종료되거나 <strong>🏆 점수 기록</strong>을 누르면 순위에 올라갑니다.</li>
        </ul>
      `
    },
    bingo: {
      icon: "🎯",
      name: "Bingo",
      helpHtml: `
        <p>매일 자정 열리는 추억 키워드로 친구들과 함께하는 3×3 빙고입니다.</p>
        <ul>
          <li><strong>3명 이상 동시 접속</strong>이 확인되면 입장할 수 있습니다.</li>
          <li>9칸을 단어로 채우고 <strong>✓ 완성</strong>을 누르면 자동 채점됩니다.</li>
          <li>단어를 2번 외치거나 친구와 같은 단어면 ⭕ 표시! 한 줄을 먼저 완성하거나 가장 많은 칸을 맞히면 우승합니다.</li>
        </ul>
      `
    }
  };

  let myNickname = localStorage.getItem(STORAGE_NICK_KEY) || "";
  let isSoundOn = localStorage.getItem(STORAGE_SOUND_KEY) !== "false";

  let appState = null;
  let currentGameView = null;
  let activeLeaderboardTab = "overall";
  let deferredInstallPrompt = null;
  let suppressPopstate = false;

  // 초기 화면 기준 히스토리 상태 설정 (초기 화면에서 뒤로가기 시에만 앱 종료)
  if (history.replaceState) {
    history.replaceState({ view: "lobby" }, "");
  }

  function pushSubHistory(stateObj) {
    if (history.pushState) {
      history.pushState(stateObj, "");
    }
  }

  function popSubHistoryIfMatches(viewName) {
    if (history.state && history.state.view === viewName) {
      suppressPopstate = true;
      history.back();
      setTimeout(() => { suppressPopstate = false; }, 120);
    }
  }

  function getOpenModals() {
    return [helpModal, settingsModal, allLeaderboardModal, allHelloModal, editHelloModal, friendBoardModal]
      .filter((m) => m && !m.classList.contains("hidden"));
  }

  function closeAllModalsUi() {
    [helpModal, settingsModal, allLeaderboardModal, allHelloModal, editHelloModal, friendBoardModal].forEach((m) => {
      if (m) m.classList.add("hidden");
    });
  }

  function openModalWithHistory(modalEl) {
    if (!modalEl) return;
    if (modalEl.classList.contains("hidden")) {
      modalEl.classList.remove("hidden");
      pushSubHistory({ view: "modal", id: modalEl.id });
    }
  }

  function closeModalWithHistory(modalEl) {
    if (!modalEl || modalEl.classList.contains("hidden")) return;
    modalEl.classList.add("hidden");
    popSubHistoryIfMatches("modal");
  }

  let draftCells = Array(9).fill("");
  let activeSlotIndex = 0;
  let currentRoundKey = null;
  let prevLineCount = 0;
  let prevMatchedCount = 0;
  let sseSource = null;
  let countdownSeconds = 0;

  // DOM
  const loginOverlay = document.getElementById("loginOverlay");
  const loginForm = document.getElementById("loginForm");
  const nicknameInput = document.getElementById("nicknameInput");

  const brandHomeBtn = document.getElementById("brandHomeBtn");
  const installAppBtn = document.getElementById("installAppBtn");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const changeNickBtn = document.getElementById("changeNickBtn");
  const currentUserLabel = document.getElementById("currentUserLabel");
  const settingsBtn = document.getElementById("settingsBtn");

  const presenceStrip = document.getElementById("presenceStrip");
  const onlineCountText = document.getElementById("onlineCountText");
  const onlineUsersList = document.getElementById("onlineUsersList");
  const presenceToggleBtn = document.getElementById("presenceToggleBtn");
  let isPresenceExpanded = false;

  const lobbySection = document.getElementById("lobbySection");
  const activeGameWrapper = document.getElementById("activeGameWrapper");
  const backToLobbyBtn = document.getElementById("backToLobbyBtn");
  const activeGameIcon = document.getElementById("activeGameIcon");
  const activeGameName = document.getElementById("activeGameName");
  const activeGameHelpBtn = document.getElementById("activeGameHelpBtn");

  const bingoChoiceCard = document.getElementById("bingoChoiceCard");
  const bingoLockBadge = document.getElementById("bingoLockBadge");

  const gameViews = {
    sudoku: document.getElementById("gameViewSudoku"),
    crossword: document.getElementById("gameViewCrossword"),
    tetris: document.getElementById("gameViewTetris"),
    bingo: document.getElementById("gameViewBingo")
  };

  // 빙고 DOM
  const keywordCategoryBadge = document.getElementById("keywordCategoryBadge");
  const midnightCountdown = document.getElementById("midnightCountdown");
  const keywordHeading = document.getElementById("keywordHeading");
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
  const myUncalledChips = document.getElementById("myUncalledChips");
  const callWordForm = document.getElementById("callWordForm");
  const callWordInput = document.getElementById("callWordInput");
  const callWordSubmitBtn = document.getElementById("callWordSubmitBtn");
  const calledWordsList = document.getElementById("calledWordsList");
  const sharedWordsSection = document.getElementById("sharedWordsSection");
  const sharedWordsList = document.getElementById("sharedWordsList");
  const bingoTodayFriendsList = document.getElementById("bingoTodayFriendsList");

  // 점수판·방명록·모달 DOM
  const leaderboardContent = document.getElementById("leaderboardContent");
  const lbShowAllBtn = document.getElementById("lbShowAllBtn");
  const allLeaderboardModal = document.getElementById("allLeaderboardModal");
  const allLbTitle = document.getElementById("allLbTitle");
  const allLeaderboardContent = document.getElementById("allLeaderboardContent");
  const closeAllLbBtn = document.getElementById("closeAllLbBtn");

  const guestbookForm = document.getElementById("guestbookForm");
  const guestbookInput = document.getElementById("guestbookInput");
  const guestbookList = document.getElementById("guestbookList");
  const helloShowAllBtn = document.getElementById("helloShowAllBtn");
  const allHelloModal = document.getElementById("allHelloModal");
  const allGuestbookContent = document.getElementById("allGuestbookContent");
  const closeAllHelloBtn = document.getElementById("closeAllHelloBtn");
  const editHelloModal = document.getElementById("editHelloModal");
  const editHelloForm = document.getElementById("editHelloForm");
  const editHelloInput = document.getElementById("editHelloInput");
  const closeEditHelloBtn = document.getElementById("closeEditHelloBtn");
  let editingMessageId = null;
  const toastBanner = document.getElementById("toastBanner");

  const helpModal = document.getElementById("helpModal");
  const helpModalTitle = document.getElementById("helpModalTitle");
  const helpModalBody = document.getElementById("helpModalBody");
  const closeHelpModalBtn = document.getElementById("closeHelpModalBtn");
  const helpModalOkBtn = document.getElementById("helpModalOkBtn");

  const settingsModal = document.getElementById("settingsModal");
  const closeSettingsBtn = document.getElementById("closeSettingsBtn");
  const renameNicknameForm = document.getElementById("renameNicknameForm");
  const renameNicknameInput = document.getElementById("renameNicknameInput");
  const backendModeBadge = document.getElementById("backendModeBadge");
  const copyLinkBtn = document.getElementById("copyLinkBtn");
  const demoPopulateBtn = document.getElementById("demoPopulateBtn");
  const demoClearBtn = document.getElementById("demoClearBtn");
  const nextTopicBtn = document.getElementById("nextTopicBtn");

  const friendBoardModal = document.getElementById("friendBoardModal");
  const friendModalTitle = document.getElementById("friendModalTitle");
  const friendModalStats = document.getElementById("friendModalStats");
  const friendModalGrid = document.getElementById("friendModalGrid");
  const closeFriendModalBtn = document.getElementById("closeFriendModalBtn");

  // PWA Service Worker 등록 & 크롬 앱 설치 버튼
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installAppBtn.classList.remove("hidden");
  });

  installAppBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installAppBtn.classList.add("hidden");
  });

  // 유틸
  function normalizeWord(w) {
    if (!w) return "";
    return w.trim().toLowerCase().replace(/[\s~`!@#$%^&*()_\-+={}[\]|\\:;"'<>,.?/·•]/g, "");
  }

  function escapeHtml(s) {
    return String(s || "")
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
    toastTimer = setTimeout(() => toastBanner.classList.add("hidden"), 2800);
  }

  function playChime(type = "match") {
    if (!isSoundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = type === "bingo" ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.09 + 0.25);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.09);
        osc.stop(ctx.currentTime + i * 0.09 + 0.27);
      });
    } catch (_) {}
  }

  function formatRelativeTime(ts) {
    if (!ts) return "";
    const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (sec < 45) return "방금";
    if (sec < 3600) return `${Math.floor(sec / 60)}분 전`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}시간 전`;
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function formatCountdown(sec) {
    const s = Math.max(0, sec);
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const sc = String(s % 60).padStart(2, "0");
    return `${h}:${m}:${sc}`;
  }

  setInterval(() => {
    if (countdownSeconds > 0) {
      countdownSeconds -= 1;
      midnightCountdown.textContent = formatCountdown(countdownSeconds);
    }
  }, 1000);

  function applySoundUi() {
    soundToggleBtn.textContent = isSoundOn ? "🔊" : "🔇";
  }
  soundToggleBtn.addEventListener("click", () => {
    isSoundOn = !isSoundOn;
    localStorage.setItem(STORAGE_SOUND_KEY, String(isSoundOn));
    applySoundUi();
    if (isSoundOn) playChime("match");
  });

  async function apiPost(url, payload) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "요청 오류");
    return data;
  }

  // 게임 설명 모달
  function openHelpModal(gameKey) {
    const info = GAME_META[gameKey];
    if (!info) return;
    helpModalTitle.textContent = `${info.icon} ${info.name} 설명`;
    helpModalBody.innerHTML = info.helpHtml;
    openModalWithHistory(helpModal);
  }

  document.querySelectorAll(".help-q-btn[data-help]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openHelpModal(btn.dataset.help);
    });
  });

  activeGameHelpBtn.addEventListener("click", () => {
    if (currentGameView) openHelpModal(currentGameView);
  });

  const closeHelp = () => closeModalWithHistory(helpModal);
  closeHelpModalBtn.addEventListener("click", closeHelp);
  helpModalOkBtn.addEventListener("click", closeHelp);
  helpModal.addEventListener("click", (e) => { if (e.target === helpModal) closeHelp(); });

  // 설정 모달 (닉네임 수정 + Firebase 상태 + 체험 도구)
  settingsBtn.addEventListener("click", () => {
    if (renameNicknameInput) {
      renameNicknameInput.value = myNickname;
    }
    const fb = window.SarangbangBackend;
    if (fb) {
      backendModeBadge.textContent = fb.mode === "firebase" ? "🟢 Firebase 연결됨" : "체험 모드";
    }
    openModalWithHistory(settingsModal);
  });
  const closeSettings = () => closeModalWithHistory(settingsModal);
  closeSettingsBtn.addEventListener("click", closeSettings);
  settingsModal.addEventListener("click", (e) => { if (e.target === settingsModal) closeSettings(); });

  renameNicknameForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const newNick = renameNicknameInput.value.trim();
    if (!myNickname) {
      showToast("먼저 입장해 주세요.");
      return;
    }
    if (!newNick) {
      showToast("새 닉네임을 입력해 주세요.");
      return;
    }
    if (newNick === myNickname) {
      showToast("기존 닉네임과 동일합니다.");
      return;
    }
    try {
      const res = await apiPost("/api/rename", { oldNickname: myNickname, newNickname: newNick });
      myNickname = res.nickname;
      localStorage.setItem(STORAGE_NICK_KEY, myNickname);
      currentUserLabel.textContent = myNickname;
      nicknameInput.value = myNickname;
      handleNewState(res.state);
      connectSSE();
      closeSettings();
      showToast(`닉네임이 '${myNickname}'(으)로 변경되었습니다.`);
    } catch (err) {
      showToast(err.message);
    }
  });

  // SoloGames 연결
  window.SoloGames.configure({
    getDateKey: () => (appState && appState.today ? appState.today.dateKey : "2026-12-02"),
    showToast,
    playChime,
    submitScore: async (game, score, detail) => {
      if (!myNickname) return;
      try {
        const res = await apiPost("/api/score", { nickname: myNickname, game, score, detail });
        activeLeaderboardTab = game;
        syncLbTabs();
        handleNewState(res.state);
        showToast(res.isNewRecord ? `🎉 신기록 ${score.toLocaleString()}점!` : `🏆 ${score.toLocaleString()}점 기록됨`);
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // 게임 화면 전환
  function openGame(gameName) {
    if (gameName === "bingo") {
      const unlocked = appState && appState.presence && appState.presence.bingoUnlocked;
      if (!unlocked) {
        const c = (appState && appState.presence && appState.presence.onlineCount) || 0;
        showToast(`🔒 3명 이상 동시 접속 시 열립니다 (${c}/3명)`);
        return;
      }
    }
    window.SoloGames.pauseBackgroundGames();
    const wasInLobby = currentGameView === null;
    currentGameView = gameName;
    const meta = GAME_META[gameName];
    activeGameIcon.textContent = meta.icon;
    activeGameName.textContent = meta.name;

    lobbySection.classList.add("hidden");
    activeGameWrapper.classList.remove("hidden");
    document.body.classList.toggle("playing-tetris", gameName === "tetris");
    Object.keys(gameViews).forEach((k) => gameViews[k].classList.toggle("hidden", k !== gameName));

    if (wasInLobby) {
      pushSubHistory({ view: "game", game: gameName });
    } else if (history.replaceState) {
      history.replaceState({ view: "game", game: gameName }, "");
    }

    if (gameName === "sudoku") window.SoloGames.startSudoku("6x6", false);
    else if (gameName === "crossword") window.SoloGames.startCrossword(false);
    else if (gameName === "tetris") window.SoloGames.mountTetrisShell();

    activeLeaderboardTab = gameName;
    syncLbTabs();
    if (appState) renderLeaderboards(appState);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showLobbyUiOnly() {
    window.SoloGames.pauseBackgroundGames();
    currentGameView = null;
    document.body.classList.remove("playing-tetris");
    activeGameWrapper.classList.add("hidden");
    lobbySection.classList.remove("hidden");
    activeLeaderboardTab = "overall";
    syncLbTabs();
    if (appState) renderLeaderboards(appState);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showLobby() {
    showLobbyUiOnly();
    popSubHistoryIfMatches("game");
  }

  // 휴대폰 뒤로가기(popstate) 처리: 어느 화면이든 초기 화면으로, 초기 화면에서만 앱 종료
  window.addEventListener("popstate", () => {
    if (suppressPopstate) {
      suppressPopstate = false;
      return;
    }

    // 1) 열린 모달이 있으면 닫고 현재 화면/초기 화면 유지
    if (getOpenModals().length > 0) {
      closeAllModalsUi();
      return;
    }

    // 2) Hello 입력창 작성 중이었으면 포커스 해제하고 초기 화면 상단으로 복귀
    if (document.activeElement === guestbookInput) {
      guestbookInput.blur();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // 3) 게임 실행 중이었으면 앱 초기 화면(로비)으로 복귀
    if (currentGameView !== null) {
      showLobbyUiOnly();
      return;
    }
  });

  document.querySelectorAll(".game-quad-cell").forEach((cell) => {
    cell.addEventListener("click", () => openGame(cell.dataset.game));
    cell.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openGame(cell.dataset.game);
      }
    });
  });
  backToLobbyBtn.addEventListener("click", showLobby);
  brandHomeBtn.addEventListener("click", showLobby);

  // Firebase 실시간 상태 이벤트 수신
  window.addEventListener("sarangbang:state", (e) => {
    if (e.detail) handleNewState(e.detail);
  });

  // SSE 연결 (로컬 Node 서버 사용 시)
  function connectSSE() {
    if (sseSource) { sseSource.close(); sseSource = null; }
    if (!myNickname || window.__FIREBASE_ACTIVE__) return;
    sseSource = new EventSource(`/api/events?nickname=${encodeURIComponent(myNickname)}`);
    ["init", "update", "presence", "score", "board", "word-called", "guestbook", "midnight"].forEach((evt) => {
      sseSource.addEventListener(evt, (e) => {
        try { handleNewState(JSON.parse(e.data)); } catch (_) {}
      });
    });
  }

  setInterval(() => {
    if (document.hidden) return;
    if (myNickname && loginOverlay.classList.contains("hidden")) {
      apiPost("/api/heartbeat", { nickname: myNickname }).catch(() => {});
    }
  }, 25000);

  // 백그라운드 전환 시 SSE 연결 일시 중지, 화면 복귀 시 재연결 및 하트비트 갱신
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (sseSource) {
        sseSource.close();
        sseSource = null;
      }
    } else if (myNickname && loginOverlay.classList.contains("hidden")) {
      if (!window.__FIREBASE_ACTIVE__) {
        connectSSE();
      }
      apiPost("/api/heartbeat", { nickname: myNickname }).catch(() => {});
    }
  });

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
        showToast(`🎉 빙고 ${myBoard.lineCount}줄 완성!`);
      } else if (myBoard.matchedCount > prevMatchedCount) {
        playChime("match");
      }
      prevLineCount = myBoard.lineCount;
      prevMatchedCount = myBoard.matchedCount;
    }

    renderPresenceAndBingoGate(state);
    renderBingoView(state.today);
    renderLeaderboards(state);
    renderGuestbook(state.guestbook, state.presence);
    demoClearBtn.classList.toggle("hidden", !state.hasDemoData);
  }

  presenceToggleBtn?.addEventListener("click", () => {
    isPresenceExpanded = !isPresenceExpanded;
    presenceStrip?.classList.toggle("expanded", isPresenceExpanded);
    if (appState) renderPresenceAndBingoGate(appState);
  });

  function renderPresenceAndBingoGate(state) {
    const { onlineCount, bingoMinOnline, bingoUnlocked, members } = state.presence;
    onlineCountText.textContent = onlineCount;
    const list = members || [];

    onlineUsersList.innerHTML = list
      .map((m) => {
        const isMe = m.nickname === myNickname;
        if (m.online) return `<span class="user-pill ${isMe ? "is-me" : ""}">${escapeHtml(m.nickname)}</span>`;
        return `<span class="user-pill offline">${escapeHtml(m.nickname)}</span>`;
      })
      .join("");

    if (presenceToggleBtn) {
      const showToggle = list.length >= 4;
      presenceToggleBtn.classList.toggle("hidden", !showToggle);
      if (!showToggle && isPresenceExpanded) {
        isPresenceExpanded = false;
        presenceStrip?.classList.remove("expanded");
      }
      presenceToggleBtn.setAttribute("aria-expanded", String(isPresenceExpanded));
      presenceToggleBtn.textContent = isPresenceExpanded ? "접기 ▴" : `전체 ${list.length} ▾`;
    }

    bingoChoiceCard.classList.toggle("locked-game-card", !bingoUnlocked);
    if (bingoLockBadge) {
      bingoLockBadge.classList.toggle("hidden", bingoUnlocked);
      bingoLockBadge.textContent = `🔒 ${onlineCount}/${bingoMinOnline}`;
    }
  }

  // 빙고 렌더링
  function renderBingoView(today) {
    keywordCategoryBadge.textContent = today.keyword.category;
    keywordHeading.textContent = today.keyword.title;

    const myBoard = today.myBoard;
    const isLocked = Boolean(myBoard && myBoard.locked);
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
    const inputs = bingoGrid.querySelectorAll(".cell-input");
    if (inputs.length !== 9) {
      bingoGrid.innerHTML = draftCells
        .map((val, idx) => `
          <div class="bingo-cell ${idx === activeSlotIndex ? "active-slot" : ""}" data-slot="${idx}">
            <input type="text" class="cell-input" data-index="${idx}" maxlength="14" value="${escapeHtml(val)}" placeholder="${idx + 1}" />
          </div>
        `)
        .join("");

      bingoGrid.querySelectorAll(".cell-input").forEach((inp) => {
        const idx = Number(inp.dataset.index);
        inp.addEventListener("focus", () => {
          activeSlotIndex = idx;
          bingoGrid.querySelectorAll(".bingo-cell").forEach((c) => c.classList.toggle("active-slot", Number(c.dataset.slot) === idx));
        });
        inp.addEventListener("input", (e) => {
          draftCells[idx] = e.target.value;
          renderBingoChips(appState.today.keyword.suggestions);
        });
      });
    } else {
      inputs.forEach((inp, idx) => {
        if (document.activeElement !== inp) inp.value = draftCells[idx] || "";
      });
    }
    renderBingoChips(suggestions);
  }

  function renderBingoChips(suggestions) {
    const used = new Set(draftCells.map((c) => normalizeWord(c)).filter(Boolean));
    suggestionChips.innerHTML = (suggestions || [])
      .map((w) => {
        const sel = used.has(normalizeWord(w));
        return `<button type="button" class="word-chip ${sel ? "selected" : ""}" data-word="${escapeHtml(w)}">${escapeHtml(w)}</button>`;
      })
      .join("");

    suggestionChips.querySelectorAll(".word-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const word = btn.dataset.word;
        const nm = normalizeWord(word);
        const ex = draftCells.findIndex((c) => normalizeWord(c) === nm);
        if (ex >= 0) {
          draftCells[ex] = "";
          activeSlotIndex = ex;
        } else {
          const target = !normalizeWord(draftCells[activeSlotIndex])
            ? activeSlotIndex
            : draftCells.findIndex((c) => !normalizeWord(c));
          if (target === -1) return;
          draftCells[target] = word;
          const next = draftCells.findIndex((c) => !normalizeWord(c));
          if (next !== -1) activeSlotIndex = next;
        }
        bingoGrid.innerHTML = "";
        renderEditableBingoGrid(suggestions);
      });
    });
  }

  autoFillBtn.addEventListener("click", () => {
    if (!appState) return;
    const pool = [...(appState.today.keyword.suggestions || [])];
    const used = new Set(draftCells.map((c) => normalizeWord(c)).filter(Boolean));
    const avail = pool.filter((w) => !used.has(normalizeWord(w)));
    for (let i = avail.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [avail[i], avail[j]] = [avail[j], avail[i]];
    }
    let p = 0;
    for (let i = 0; i < 9; i++) if (!normalizeWord(draftCells[i]) && p < avail.length) draftCells[i] = avail[p++];
    bingoGrid.innerHTML = "";
    renderEditableBingoGrid(appState.today.keyword.suggestions);
  });

  clearBoardBtn.addEventListener("click", () => {
    draftCells = Array(9).fill("");
    activeSlotIndex = 0;
    bingoGrid.innerHTML = "";
    if (appState) renderEditableBingoGrid(appState.today.keyword.suggestions);
  });

  lockBoardBtn.addEventListener("click", async () => {
    if (!myNickname) return;
    bingoGrid.querySelectorAll(".cell-input").forEach((inp, i) => { draftCells[i] = inp.value.trim(); });
    try {
      lockBoardBtn.disabled = true;
      const res = await apiPost("/api/board", { nickname: myNickname, cells: draftCells, lock: true });
      playChime("match");
      handleNewState(res.state);
    } catch (err) {
      showToast(err.message);
    } finally {
      lockBoardBtn.disabled = false;
    }
  });

  function renderLockedBingoGrid(myBoard, today) {
    myMatchedCount.textContent = `${myBoard.matchedCount}/9`;
    myLineCount.textContent = `${myBoard.lineCount}줄`;
    myDailyScore.textContent = myBoard.score;

    const lineSet = new Set();
    (myBoard.completedLines || []).forEach((li) => BINGO_LINES[li].forEach((ci) => lineSet.add(ci)));

    if (myBoard.lineCount > 0) {
      bingoCelebration.classList.remove("hidden");
      bingoCelebration.textContent = myBoard.isFirstBingoWinner
        ? `🏅 첫 한 줄 완성! (${myBoard.lineCount}줄 · ${myBoard.score}점)`
        : `🎉 ${myBoard.lineCount}줄 빙고! (${myBoard.score}점)`;
    } else {
      bingoCelebration.classList.add("hidden");
    }

    bingoGrid.innerHTML = myBoard.cells
      .map((w, i) => `
        <div class="bingo-cell locked-cell ${myBoard.matchedMask[i] ? "matched-cell" : ""} ${lineSet.has(i) ? "bingo-line-cell" : ""}">
          <span class="cell-word-text">${escapeHtml(w)}</span>
          ${myBoard.matchedMask[i] ? `<span class="cell-match-stamp">⭕</span>` : ""}
        </div>
      `)
      .join("");

    const rem = Math.max(0, today.maxCallsPerUser - (myBoard.callsUsed || 0));
    callsRemainingBadge.textContent = `📢 남은 외치기 ${rem}회`;
    callWordInput.disabled = rem === 0;
    callWordSubmitBtn.disabled = rem === 0;

    const uncalled = myBoard.cells.filter((_, i) => !myBoard.matchedMask[i]);
    myUncalledChips.innerHTML = rem > 0
      ? uncalled.map((w) => `<button type="button" class="word-chip quick-call-chip" data-word="${escapeHtml(w)}">📢 ${escapeHtml(w)}</button>`).join("")
      : "";
    myUncalledChips.querySelectorAll(".quick-call-chip").forEach((b) => {
      b.addEventListener("click", () => submitCallWord(b.dataset.word));
    });

    calledWordsList.innerHTML = (today.calledWords || [])
      .map((c) => `<span class="soft-chip">⭕ ${escapeHtml(c.word)}</span>`)
      .join("");

    if (today.sharedWords && today.sharedWords.length > 0) {
      sharedWordsSection.classList.remove("hidden");
      sharedWordsList.innerHTML = today.sharedWords.map((s) => `<span class="soft-chip">${escapeHtml(s.word)} (${s.count})</span>`).join("");
    } else {
      sharedWordsSection.classList.add("hidden");
    }

    bingoTodayFriendsList.innerHTML = (today.rankings || [])
      .map((r) => {
        const dots = (r.matchedMask || Array(9).fill(false)).map((h) => `<span class="mini-dot ${h ? "hit" : ""}"></span>`).join("");
        return `
          <div class="rank-item">
            <div class="rank-left">
              <span class="rank-medal">${r.rank}</span>
              <div>
                <div class="rank-name">${escapeHtml(r.nickname)}</div>
                <div class="rank-sub">${r.matchedCount}/9 · ${r.lineCount}줄</div>
              </div>
            </div>
            <div class="rank-right">
              <div class="mini-grid" data-friend="${escapeHtml(r.nickname)}">${dots}</div>
              <span class="rank-score-num">${r.score}</span>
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
      const res = await apiPost("/api/call-word", { nickname: myNickname, word: word.trim() });
      callWordInput.value = "";
      handleNewState(res.state);
    } catch (err) {
      showToast(err.message);
    } finally {
      callWordSubmitBtn.disabled = false;
    }
  }
  callWordForm.addEventListener("submit", (e) => { e.preventDefault(); submitCallWord(callWordInput.value); });

  // 최고점수 보드판
  function syncLbTabs() {
    document.querySelectorAll(".lb-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeLeaderboardTab));
  }
  document.querySelectorAll(".lb-tab").forEach((b) => {
    b.addEventListener("click", () => {
      activeLeaderboardTab = b.dataset.tab;
      syncLbTabs();
      if (appState) renderLeaderboards(appState);
    });
  });

  function buildLeaderboardHtml(state, limit = null) {
    const lb = state.leaderboards || { overall: [], byGame: {} };
    if (activeLeaderboardTab === "overall") {
      const allRows = (lb.overall || []).filter((r) => r.combinedScore > 0 || r.totalPlays > 0);
      if (!allRows.length) return `<div class="empty-state">첫 기록을 남겨 보세요</div>`;
      const rows = limit ? allRows.slice(0, limit) : allRows;
      return rows
        .map((r) => {
          const medal = r.rank === 1 ? "👑" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank;
          return `
            <div class="rank-item ${r.rank === 1 ? "rank-1" : ""} ${r.nickname === myNickname ? "is-me-row" : ""}">
              <div class="rank-left">
                <span class="rank-medal">${medal}</span>
                <div>
                  <div class="rank-name">${escapeHtml(r.nickname)}</div>
                  <div class="rank-sub">🧩${r.sudokuBest} · ✏️${r.crosswordBest} · 🧱${r.tetrisBest} · 🎯${r.bingoBest}</div>
                </div>
              </div>
              <span class="rank-score-num">${r.combinedScore.toLocaleString()}</span>
            </div>
          `;
        })
        .join("");
    } else {
      const allRows = (lb.byGame && lb.byGame[activeLeaderboardTab]) || [];
      if (!allRows.length) return `<div class="empty-state">기록 없음</div>`;
      const rows = limit ? allRows.slice(0, limit) : allRows;
      return rows
        .map((r) => {
          const medal = r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank;
          return `
            <div class="rank-item ${r.rank === 1 ? "rank-1" : ""} ${r.nickname === myNickname ? "is-me-row" : ""}">
              <div class="rank-left">
                <span class="rank-medal">${medal}</span>
                <div>
                  <div class="rank-name">${escapeHtml(r.nickname)}</div>
                  <div class="rank-sub">${escapeHtml(r.lastDetail || "")}</div>
                </div>
              </div>
              <span class="rank-score-num">${r.bestScore.toLocaleString()}</span>
            </div>
          `;
        })
        .join("");
    }
  }

  function renderLeaderboards(state) {
    // 첫 화면에는 최고점수자(1위) 1명만 표시
    leaderboardContent.innerHTML = buildLeaderboardHtml(state, 1);
    // 전체 모달이 열려 있으면 실시간 갱신
    if (!allLeaderboardModal.classList.contains("hidden")) {
      allLeaderboardContent.innerHTML = buildLeaderboardHtml(state, null);
    }
  }

  lbShowAllBtn?.addEventListener("click", () => {
    if (!appState) return;
    const tabName = activeLeaderboardTab === "overall" ? "종합" : (GAME_META[activeLeaderboardTab]?.name || "");
    allLbTitle.textContent = `LeaderBoard (${tabName})`;
    allLeaderboardContent.innerHTML = buildLeaderboardHtml(appState, null);
    openModalWithHistory(allLeaderboardModal);
  });
  closeAllLbBtn?.addEventListener("click", () => closeModalWithHistory(allLeaderboardModal));
  allLeaderboardModal?.addEventListener("click", (e) => { if (e.target === allLeaderboardModal) closeModalWithHistory(allLeaderboardModal); });

  // 친구 빙고판 모달
  function openFriendModal(nick) {
    if (!appState) return;
    const t = (appState.today.rankings || []).find((r) => r.nickname === nick);
    if (!t) return;
    friendModalTitle.textContent = `🎯 ${t.nickname}`;
    friendModalStats.textContent = `${t.score}점 · ${t.matchedCount}/9 · ${t.lineCount}줄`;
    friendModalGrid.innerHTML = (t.cells || [])
      .map((w, i) => `
        <div class="bingo-cell locked-cell ${t.matchedMask && t.matchedMask[i] ? "matched-cell" : ""}">
          <span class="cell-word-text">${escapeHtml(w)}</span>
        </div>
      `)
      .join("");
    openModalWithHistory(friendBoardModal);
  }
  closeFriendModalBtn.addEventListener("click", () => closeModalWithHistory(friendBoardModal));
  friendBoardModal.addEventListener("click", (e) => { if (e.target === friendBoardModal) closeModalWithHistory(friendBoardModal); });

  // Hello 입력 중 뒤로가기 시 앱 종료 대신 초기 화면 복귀 처리
  guestbookInput.addEventListener("focus", () => {
    if (!history.state || history.state.view === "lobby") {
      pushSubHistory({ view: "hello-input" });
    }
  });

  guestbookForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = guestbookInput.value.trim();
    if (!message) return;
    try {
      const res = await apiPost("/api/guestbook", { nickname: myNickname, message });
      guestbookInput.value = "";
      guestbookInput.blur();
      popSubHistoryIfMatches("hello-input");
      handleNewState(res.state);
    } catch (err) {
      showToast(err.message);
    }
  });

  function buildGuestbookHtml(entries, presence, limit = null) {
    const on = new Set((presence && presence.onlineNicknames) || []);
    const allList = (entries || []).filter((m) => !m.isSystem);
    if (!allList.length) return `<div class="empty-state">첫 인사를 남겨 보세요</div>`;
    const list = limit ? allList.slice(0, limit) : allList;
    return list
      .map((m) => {
        const likes = Array.isArray(m.likes) ? m.likes : [];
        const liked = likes.includes(myNickname);
        const isMine = myNickname && m.nickname === myNickname;
        return `
          <article class="guestbook-item">
            <div class="gb-top">
              <div class="gb-meta">
                <span class="gb-author">${on.has(m.nickname) ? "🟢" : "⚪"} ${escapeHtml(m.nickname)}</span>
                <span class="gb-time">${formatRelativeTime(m.createdAt)}${m.editedAt ? " (수정됨)" : ""}</span>
              </div>
              <div class="gb-actions-inline">
                ${
                  isMine
                    ? `<button type="button" class="gb-mini-btn edit-gb-btn" data-id="${escapeHtml(m.id)}" title="수정" aria-label="수정">✏️</button>
                       <button type="button" class="gb-mini-btn del-gb-btn" data-id="${escapeHtml(m.id)}" title="삭제" aria-label="삭제">🗑️</button>`
                    : ""
                }
                <button type="button" class="like-btn ${liked ? "liked" : ""}" data-id="${escapeHtml(m.id)}">❤️ ${likes.length || ""}</button>
              </div>
            </div>
            <div class="gb-bottom">
              <p class="gb-message">${escapeHtml(m.message)}</p>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function bindLikeButtons(container) {
    container.querySelectorAll(".like-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        try {
          const res = await apiPost("/api/guestbook/like", { nickname: myNickname, messageId: b.dataset.id });
          handleNewState(res.state);
        } catch (_) {}
      });
    });

    container.querySelectorAll(".edit-gb-btn").forEach((b) => {
      b.addEventListener("click", () => {
        if (!appState) return;
        const target = (appState.guestbook || []).find((m) => m.id === b.dataset.id);
        if (!target) return;
        editingMessageId = target.id;
        editHelloInput.value = target.message;
        openModalWithHistory(editHelloModal);
        setTimeout(() => editHelloInput.focus(), 60);
      });
    });

    container.querySelectorAll(".del-gb-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!window.confirm("이 인사말을 삭제할까요?")) return;
        try {
          const res = await apiPost("/api/guestbook/delete", { nickname: myNickname, messageId: b.dataset.id });
          handleNewState(res.state);
          showToast("인사말이 삭제되었습니다.");
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  editHelloForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = editHelloInput.value.trim();
    if (!editingMessageId || !message) return;
    try {
      const res = await apiPost("/api/guestbook/edit", {
        nickname: myNickname,
        messageId: editingMessageId,
        message
      });
      editingMessageId = null;
      closeModalWithHistory(editHelloModal);
      handleNewState(res.state);
      showToast("인사말이 수정되었습니다.");
    } catch (err) {
      showToast(err.message);
    }
  });
  closeEditHelloBtn?.addEventListener("click", () => closeModalWithHistory(editHelloModal));
  editHelloModal?.addEventListener("click", (e) => { if (e.target === editHelloModal) closeModalWithHistory(editHelloModal); });

  function renderGuestbook(entries, presence) {
    // 첫 화면에는 가장 최근 인사 1건만 표시
    guestbookList.innerHTML = buildGuestbookHtml(entries, presence, 1);
    bindLikeButtons(guestbookList);
    if (!allHelloModal.classList.contains("hidden")) {
      allGuestbookContent.innerHTML = buildGuestbookHtml(entries, presence, null);
      bindLikeButtons(allGuestbookContent);
    }
  }

  helloShowAllBtn?.addEventListener("click", () => {
    if (!appState) return;
    allGuestbookContent.innerHTML = buildGuestbookHtml(appState.guestbook, appState.presence, null);
    bindLikeButtons(allGuestbookContent);
    openModalWithHistory(allHelloModal);
  });
  closeAllHelloBtn?.addEventListener("click", () => closeModalWithHistory(allHelloModal));
  allHelloModal?.addEventListener("click", (e) => { if (e.target === allHelloModal) closeModalWithHistory(allHelloModal); });

  // 로그인 & 기타 설정 버튼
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
    } catch (err) {
      showToast(err.message);
    }
  }

  loginForm.addEventListener("submit", (e) => { e.preventDefault(); performLogin(nicknameInput.value); });
  changeNickBtn.addEventListener("click", () => {
    nicknameInput.value = myNickname;
    loginOverlay.classList.remove("hidden");
    setTimeout(() => nicknameInput.focus(), 50);
  });

  copyLinkBtn.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); showToast("🔗 주소 복사 완료"); }
    catch (_) { showToast(location.href); }
    closeSettings();
  });

  demoPopulateBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/demo/populate", { nickname: myNickname });
      handleNewState(res.state);
      showToast("👥 체험 친구 추가됨 (빙고 열림)");
    } catch (err) { showToast(err.message); }
    closeSettings();
  });

  demoClearBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/demo/clear", { nickname: myNickname });
      if (currentGameView === "bingo" && !res.state.presence.bingoUnlocked) showLobby();
      handleNewState(res.state);
      showToast("🧹 체험 친구 제거됨");
    } catch (err) { showToast(err.message); }
    closeSettings();
  });

  nextTopicBtn.addEventListener("click", async () => {
    try {
      const res = await apiPost("/api/topic/next", { nickname: myNickname });
      handleNewState(res.state);
      showToast("⏭️ 키워드 변경됨");
    } catch (err) { showToast(err.message); }
    closeSettings();
  });

  applySoundUi();
  if (myNickname) {
    // 저장된 닉네임이 있으면 자동 입장해 기존 LeaderBoard·Hello 기록을 즉시 표시
    nicknameInput.value = myNickname;
    performLogin(myNickname);
  } else {
    // 첫 방문자라도 기존 LeaderBoard·Hello 내용을 미리 로드
    fetch("/api/state")
      .then((r) => (r.ok ? r.json() : null))
      .then((st) => { if (st) handleNewState(st); })
      .catch(() => {});
    setTimeout(() => nicknameInput.focus(), 80);
  }
})();
