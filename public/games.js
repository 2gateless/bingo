// 스도쿠 · 십자말풀이 · 테트리스 초미니멀 게임 엔진

window.SoloGames = (() => {
  let callbacks = {
    submitScore: async () => {},
    showToast: () => {},
    playChime: () => {},
    getDateKey: () => "2026-12-02"
  };

  function configure(opts) {
    callbacks = { ...callbacks, ...opts };
  }

  function formatMinSec(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  // =========================================================================
  // 1. 스도쿠 (미니멀 UI)
  // =========================================================================
  const sudokuState = {
    mode: "6x6",
    puzzleSeq: 0,
    data: null,
    userGrid: [],
    givenMask: [],
    selectedRow: 0,
    selectedCol: 0,
    mistakes: 0,
    hintsUsed: 0,
    maxHints: 3,
    elapsedSec: 0,
    timerId: null,
    completed: false,
    scoreSubmitted: false
  };

  function startSudoku(mode = sudokuState.mode, nextPuzzle = false) {
    stopSudokuTimer();
    sudokuState.mode = mode;
    if (nextPuzzle) sudokuState.puzzleSeq += 1;

    const seed = `${callbacks.getDateKey()}-s${sudokuState.puzzleSeq}`;
    const data = window.PuzzleBank.generateSudoku(mode, seed);
    sudokuState.data = data;
    sudokuState.userGrid = data.puzzle.map((r) => [...r]);
    sudokuState.givenMask = data.puzzle.map((r) => r.map((v) => v !== 0));
    sudokuState.mistakes = 0;
    sudokuState.hintsUsed = 0;
    sudokuState.elapsedSec = 0;
    sudokuState.completed = false;
    sudokuState.scoreSubmitted = false;

    outer: for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        if (data.puzzle[r][c] === 0) {
          sudokuState.selectedRow = r;
          sudokuState.selectedCol = c;
          break outer;
        }
      }
    }

    renderSudoku();
    sudokuState.timerId = setInterval(() => {
      if (!sudokuState.completed) {
        sudokuState.elapsedSec += 1;
        const el = document.getElementById("sudokuTimerText");
        if (el) el.textContent = formatMinSec(sudokuState.elapsedSec);
      }
    }, 1000);
  }

  function stopSudokuTimer() {
    if (sudokuState.timerId) {
      clearInterval(sudokuState.timerId);
      sudokuState.timerId = null;
    }
  }

  function computeSudokuScore(isFullClear) {
    const { data, userGrid, givenMask, mistakes, hintsUsed, elapsedSec } = sudokuState;
    if (!data) return 0;
    let correct = 0;
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        if (!givenMask[r][c] && userGrid[r][c] === data.solution[r][c]) correct += 1;
      }
    }
    const perCell = data.mode === "6x6" ? 30 : 22;
    let score = correct * perCell;
    if (isFullClear) {
      score += (data.mode === "6x6" ? 300 : 450) + Math.max(0, (data.mode === "6x6" ? 300 : 600) - Math.floor(elapsedSec / 2));
    }
    return Math.round(Math.max(correct * 15, score - mistakes * 25 - hintsUsed * 40));
  }

  function renderSudoku() {
    const root = document.getElementById("sudokuMount");
    if (!root || !sudokuState.data) return;
    const { data, userGrid, givenMask, selectedRow, selectedCol, mistakes, hintsUsed, maxHints, elapsedSec, completed } = sudokuState;
    const selectedVal = userGrid[selectedRow]?.[selectedCol] || 0;
    const currentScore = computeSudokuScore(completed);

    const cellsHtml = [];
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        const val = userGrid[r][c];
        const isGiven = givenMask[r][c];
        const isSel = r === selectedRow && c === selectedCol;
        const sameLine = r === selectedRow || c === selectedCol;
        const sameDigit = val !== 0 && val === selectedVal && !isSel;
        const isWrong = !isGiven && val !== 0 && val !== data.solution[r][c];
        const br = (c + 1) % data.boxCols === 0 && c < data.size - 1 ? "box-border-r" : "";
        const bb = (r + 1) % data.boxRows === 0 && r < data.size - 1 ? "box-border-b" : "";

        cellsHtml.push(`
          <button type="button" class="sdk-cell ${isGiven ? "given" : ""} ${isSel ? "selected" : ""} ${sameLine ? "related" : ""} ${sameDigit ? "same-num" : ""} ${isWrong ? "wrong" : ""} ${br} ${bb}" data-r="${r}" data-c="${c}">
            ${val !== 0 ? val : ""}
          </button>
        `);
      }
    }

    const numsHtml = Array.from({ length: data.size }, (_, i) => i + 1)
      .map((n) => `<button type="button" class="btn btn-soft sdk-num-btn" data-num="${n}">${n}</button>`)
      .join("");

    root.innerHTML = `
      <div class="mini-toolbar">
        <div class="seg-group">
          <button type="button" class="seg-btn ${data.mode === "6x6" ? "active" : ""}" id="sdkMode6Btn">6×6</button>
          <button type="button" class="seg-btn ${data.mode === "9x9" ? "active" : ""}" id="sdkMode9Btn">9×9</button>
        </div>
        <div class="compact-stats-row" style="margin:0;">
          <span>⏱ <strong id="sudokuTimerText">${formatMinSec(elapsedSec)}</strong></span>
          <span>❌ <strong>${mistakes}</strong></span>
          <span>🏆 <strong>${currentScore}</strong></span>
        </div>
        <button type="button" class="icon-btn" id="sdkNewBtn" title="새 문제">🔄</button>
      </div>

      ${completed ? `<div class="celebrate-pill">🎉 완성! ${currentScore}점 기록됨</div>` : ""}

      <div class="sdk-board sdk-size-${data.size}">${cellsHtml.join("")}</div>

      <div class="sdk-numpad">
        ${numsHtml}
        <button type="button" class="btn btn-soft sdk-num-btn" id="sdkEraseBtn" title="지우기">⌫</button>
        <button type="button" class="btn btn-soft" id="sdkHintBtn" ${hintsUsed >= maxHints || completed ? "disabled" : ""}>
          💡 ${maxHints - hintsUsed}
        </button>
      </div>

      <button type="button" class="btn btn-primary full-width" id="sdkSavePartialBtn" ${currentScore <= 0 || sudokuState.scoreSubmitted ? "disabled" : ""}>
        ${sudokuState.scoreSubmitted ? "✓ 점수 기록 완료" : `🏆 ${currentScore}점 기록`}
      </button>
    `;

    root.querySelectorAll(".sdk-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        sudokuState.selectedRow = Number(cell.dataset.r);
        sudokuState.selectedCol = Number(cell.dataset.c);
        renderSudoku();
      });
    });
    root.querySelectorAll(".sdk-num-btn[data-num]").forEach((btn) => {
      btn.addEventListener("click", () => inputSudokuNumber(Number(btn.dataset.num)));
    });
    document.getElementById("sdkEraseBtn")?.addEventListener("click", () => inputSudokuNumber(0));
    document.getElementById("sdkHintBtn")?.addEventListener("click", useSudokuHint);
    document.getElementById("sdkMode6Btn")?.addEventListener("click", () => startSudoku("6x6", false));
    document.getElementById("sdkMode9Btn")?.addEventListener("click", () => startSudoku("9x9", false));
    document.getElementById("sdkNewBtn")?.addEventListener("click", () => startSudoku(sudokuState.mode, true));
    document.getElementById("sdkSavePartialBtn")?.addEventListener("click", async () => {
      const sc = computeSudokuScore(sudokuState.completed);
      if (sc <= 0) return;
      sudokuState.scoreSubmitted = true;
      renderSudoku();
      await callbacks.submitScore("sudoku", sc, `${data.mode} 스도쿠`);
    });
  }

  function inputSudokuNumber(num) {
    if (!sudokuState.data || sudokuState.completed) return;
    const { selectedRow: r, selectedCol: c, givenMask, data, userGrid } = sudokuState;
    if (givenMask[r][c]) return;
    userGrid[r][c] = num;
    sudokuState.scoreSubmitted = false;

    if (num !== 0) {
      if (num !== data.solution[r][c]) {
        sudokuState.mistakes += 1;
      } else {
        callbacks.playChime("match");
        checkSudokuComplete();
      }
    }
    renderSudoku();
  }

  function useSudokuHint() {
    if (!sudokuState.data || sudokuState.completed || sudokuState.hintsUsed >= sudokuState.maxHints) return;
    const { selectedRow: r, selectedCol: c, givenMask, userGrid, data } = sudokuState;
    let tr = r, tc = c;
    if (givenMask[tr][tc] || userGrid[tr][tc] === data.solution[tr][tc]) {
      outer: for (let i = 0; i < data.size; i++) {
        for (let j = 0; j < data.size; j++) {
          if (!givenMask[i][j] && userGrid[i][j] !== data.solution[i][j]) {
            tr = i; tc = j; break outer;
          }
        }
      }
    }
    userGrid[tr][tc] = data.solution[tr][tc];
    sudokuState.selectedRow = tr;
    sudokuState.selectedCol = tc;
    sudokuState.hintsUsed += 1;
    sudokuState.scoreSubmitted = false;
    callbacks.playChime("match");
    checkSudokuComplete();
    renderSudoku();
  }

  async function checkSudokuComplete() {
    const { data, userGrid } = sudokuState;
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        if (userGrid[r][c] !== data.solution[r][c]) return;
      }
    }
    sudokuState.completed = true;
    sudokuState.scoreSubmitted = true;
    stopSudokuTimer();
    callbacks.playChime("bingo");
    const finalScore = computeSudokuScore(true);
    renderSudoku();
    await callbacks.submitScore("sudoku", finalScore, `${data.mode} 완주`);
  }

  // =========================================================================
  // 2. 십자말풀이 (미니멀 UI)
  // =========================================================================
  const cwState = {
    offset: 0,
    puzzle: null,
    gridMap: [],
    selectedWordIdx: 0,
    selectedCellIdx: 0,
    hintsUsed: 0,
    maxHints: 4,
    completed: false,
    scoreSubmitted: false,
    syllablePool: []
  };

  function startCrossword(nextSet = false) {
    if (nextSet) cwState.offset += 1;
    const picked = window.PuzzleBank.getCrosswordByDate(callbacks.getDateKey(), cwState.offset);
    const pz = picked.puzzle;
    cwState.puzzle = pz;
    cwState.selectedWordIdx = 0;
    cwState.selectedCellIdx = 0;
    cwState.hintsUsed = 0;
    cwState.completed = false;
    cwState.scoreSubmitted = false;

    const grid = Array.from({ length: pz.size }, () => Array(pz.size).fill(null));
    const syl = new Set();
    pz.words.forEach((w, wIdx) => {
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "across" ? w.row : w.row + i;
        const c = w.dir === "across" ? w.col + i : w.col;
        if (!grid[r][c]) grid[r][c] = { r, c, answerChar: w.answer[i], userChar: "", startNums: [], wordRefs: [] };
        if (i === 0 && !grid[r][c].startNums.includes(w.num)) grid[r][c].startNums.push(w.num);
        grid[r][c].wordRefs.push({ wIdx, charIdx: i });
        syl.add(w.answer[i]);
      }
    });
    (pz.distractors || []).forEach((ch) => syl.add(ch));
    cwState.gridMap = grid;
    cwState.syllablePool = Array.from(syl).sort((a, b) => a.localeCompare(b, "ko"));
    renderCrossword();
  }

  function isWordSolved(w) {
    for (let i = 0; i < w.answer.length; i++) {
      const r = w.dir === "across" ? w.row : w.row + i;
      const c = w.dir === "across" ? w.col + i : w.col;
      if (cwState.gridMap[r][c].userChar !== w.answer[i]) return false;
    }
    return true;
  }

  function getSolvedStats() {
    if (!cwState.puzzle) return { solvedWords: 0, totalWords: 0, correctCells: 0 };
    let solvedWords = 0, correctCells = 0;
    const seen = new Set();
    for (const w of cwState.puzzle.words) {
      if (isWordSolved(w)) solvedWords += 1;
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "across" ? w.row : w.row + i;
        const c = w.dir === "across" ? w.col + i : w.col;
        const k = `${r},${c}`;
        if (!seen.has(k) && cwState.gridMap[r][c].userChar === cwState.gridMap[r][c].answerChar) {
          seen.add(k);
          correctCells += 1;
        }
      }
    }
    return { solvedWords, totalWords: cwState.puzzle.words.length, correctCells };
  }

  function computeCrosswordScore() {
    const { solvedWords, totalWords, correctCells } = getSolvedStats();
    if (correctCells === 0) return 0;
    const fullBonus = solvedWords === totalWords ? 300 : 0;
    return Math.max(correctCells * 15, solvedWords * 100 + correctCells * 15 + fullBonus - cwState.hintsUsed * 30);
  }

  function renderCrossword() {
    const root = document.getElementById("crosswordMount");
    if (!root || !cwState.puzzle) return;
    const pz = cwState.puzzle;
    const activeWord = pz.words[cwState.selectedWordIdx] || pz.words[0];
    const activeCoords = new Set();
    let focusCoord = null;
    for (let i = 0; i < activeWord.answer.length; i++) {
      const r = activeWord.dir === "across" ? activeWord.row : activeWord.row + i;
      const c = activeWord.dir === "across" ? activeWord.col + i : activeWord.col;
      activeCoords.add(`${r},${c}`);
      if (i === cwState.selectedCellIdx) focusCoord = `${r},${c}`;
    }

    const { solvedWords, totalWords } = getSolvedStats();
    const currentScore = computeCrosswordScore();

    const gridHtml = [];
    for (let r = 0; r < pz.size; r++) {
      for (let c = 0; c < pz.size; c++) {
        const cell = cwState.gridMap[r][c];
        if (!cell) { gridHtml.push(`<div class="cw-cell cw-black"></div>`); continue; }
        const key = `${r},${c}`;
        const ok = cell.userChar && cell.userChar === cell.answerChar;
        const wrong = cell.userChar && cell.userChar !== cell.answerChar;
        gridHtml.push(`
          <button type="button" class="cw-cell cw-white ${activeCoords.has(key) ? "in-word" : ""} ${focusCoord === key ? "cw-focus" : ""} ${ok ? "cw-correct" : ""} ${wrong ? "cw-wrong" : ""}" data-r="${r}" data-c="${c}">
            ${cell.startNums.length ? `<span class="cw-num">${cell.startNums[0]}</span>` : ""}
            <span class="cw-char">${cell.userChar || ""}</span>
          </button>
        `);
      }
    }

    const wordPills = pz.words
      .map((w, idx) => {
        const solved = isWordSolved(w);
        const dirIco = w.dir === "across" ? "→" : "↓";
        return `<button type="button" class="cw-clue-pill ${idx === cwState.selectedWordIdx ? "active" : ""} ${solved ? "solved" : ""}" data-widx="${idx}">${dirIco}${w.num}</button>`;
      })
      .join("");

    root.innerHTML = `
      <div class="mini-toolbar">
        <div class="compact-stats-row" style="margin:0;">
          <span>⭕ <strong>${solvedWords}/${totalWords}</strong></span>
          <span>🏆 <strong>${currentScore}</strong></span>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-soft" style="min-height:40px;padding:6px 12px;" id="cwHintBtn" ${cwState.hintsUsed >= cwState.maxHints || cwState.completed ? "disabled" : ""}>💡 ${cwState.maxHints - cwState.hintsUsed}</button>
          <button type="button" class="icon-btn" id="cwNextSetBtn" title="다른 문제">🔄</button>
        </div>
      </div>

      ${cwState.completed ? `<div class="celebrate-pill">🎉 전체 완성! ${currentScore}점 기록됨</div>` : ""}

      <div class="cw-clue-bar">
        <div class="cw-clue-top">
          <span class="mini-tag">${activeWord.dir === "across" ? "→ 가로" : "↓ 세로"} ${activeWord.num} (${activeWord.answer.length}자)</span>
        </div>
        <p class="cw-clue-text">${activeWord.clue}</p>
        <div class="cw-clue-pills">${wordPills}</div>
      </div>

      <div class="cw-board" style="grid-template-columns: repeat(${pz.size}, 1fr);">${gridHtml.join("")}</div>

      <div class="chip-wrap" style="justify-content:center;margin-bottom:10px;">
        ${cwState.syllablePool.map((ch) => `<button type="button" class="word-chip cw-syl-btn" data-ch="${ch}">${ch}</button>`).join("")}
        <button type="button" class="word-chip" id="cwBackBtn">⌫</button>
      </div>

      <form id="cwWordInputForm" class="inline-form" style="margin-bottom:12px;">
        <input id="cwDirectInput" type="text" maxlength="${activeWord.answer.length}" placeholder="직접 입력 (${activeWord.answer.length}자)" autocomplete="off" />
        <button type="submit" class="btn btn-soft">입력</button>
      </form>

      <button type="button" class="btn btn-primary full-width" id="cwSaveScoreBtn" ${currentScore <= 0 || cwState.scoreSubmitted ? "disabled" : ""}>
        ${cwState.scoreSubmitted ? "✓ 점수 기록 완료" : `🏆 ${currentScore}점 기록`}
      </button>
    `;

    root.querySelectorAll(".cw-white").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cell = cwState.gridMap[Number(btn.dataset.r)][Number(btn.dataset.c)];
        if (!cell || !cell.wordRefs.length) return;
        const ref = cell.wordRefs.find((x) => x.wIdx === cwState.selectedWordIdx) || cell.wordRefs[0];
        cwState.selectedWordIdx = ref.wIdx;
        cwState.selectedCellIdx = ref.charIdx;
        renderCrossword();
      });
    });

    root.querySelectorAll(".cw-clue-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        cwState.selectedWordIdx = Number(btn.dataset.widx);
        cwState.selectedCellIdx = 0;
        renderCrossword();
      });
    });

    root.querySelectorAll(".cw-syl-btn").forEach((btn) => {
      btn.addEventListener("click", () => putSingleCharInCrossword(btn.dataset.ch));
    });

    document.getElementById("cwWordInputForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = document.getElementById("cwDirectInput").value.trim();
      if (val) applyWordToCrossword(val);
    });

    document.getElementById("cwBackBtn")?.addEventListener("click", () => {
      const w = pz.words[cwState.selectedWordIdx];
      const i = cwState.selectedCellIdx;
      const r = w.dir === "across" ? w.row : w.row + i;
      const c = w.dir === "across" ? w.col + i : w.col;
      if (cwState.gridMap[r][c].userChar) cwState.gridMap[r][c].userChar = "";
      else if (i > 0) {
        cwState.selectedCellIdx -= 1;
        const r2 = w.dir === "across" ? w.row : w.row + cwState.selectedCellIdx;
        const c2 = w.dir === "across" ? w.col + cwState.selectedCellIdx : w.col;
        cwState.gridMap[r2][c2].userChar = "";
      }
      cwState.scoreSubmitted = false;
      renderCrossword();
    });

    document.getElementById("cwHintBtn")?.addEventListener("click", () => {
      if (cwState.hintsUsed >= cwState.maxHints || cwState.completed) return;
      const w = pz.words[cwState.selectedWordIdx];
      for (let i = 0; i < w.answer.length; i++) {
        const idx = (cwState.selectedCellIdx + i) % w.answer.length;
        const r = w.dir === "across" ? w.row : w.row + idx;
        const c = w.dir === "across" ? w.col + idx : w.col;
        if (cwState.gridMap[r][c].userChar !== cwState.gridMap[r][c].answerChar) {
          cwState.gridMap[r][c].userChar = cwState.gridMap[r][c].answerChar;
          cwState.hintsUsed += 1;
          cwState.scoreSubmitted = false;
          callbacks.playChime("match");
          checkCrosswordCompletion();
          renderCrossword();
          return;
        }
      }
    });

    document.getElementById("cwNextSetBtn")?.addEventListener("click", () => startCrossword(true));
    document.getElementById("cwSaveScoreBtn")?.addEventListener("click", async () => {
      const sc = computeCrosswordScore();
      if (sc <= 0) return;
      const st = getSolvedStats();
      cwState.scoreSubmitted = true;
      renderCrossword();
      await callbacks.submitScore("crossword", sc, `${st.solvedWords}/${st.totalWords}낱말`);
    });
  }

  function applyWordToCrossword(str) {
    const w = cwState.puzzle.words[cwState.selectedWordIdx];
    const chars = Array.from(str.replace(/\s+/g, "")).slice(0, w.answer.length);
    chars.forEach((ch, i) => {
      const r = w.dir === "across" ? w.row : w.row + i;
      const c = w.dir === "across" ? w.col + i : w.col;
      cwState.gridMap[r][c].userChar = ch;
    });
    cwState.scoreSubmitted = false;
    if (chars.join("") === w.answer) {
      callbacks.playChime("match");
      moveToNextUnsolvedWord();
    }
    checkCrosswordCompletion();
    renderCrossword();
  }

  function putSingleCharInCrossword(ch) {
    const w = cwState.puzzle.words[cwState.selectedWordIdx];
    const i = cwState.selectedCellIdx;
    const r = w.dir === "across" ? w.row : w.row + i;
    const c = w.dir === "across" ? w.col + i : w.col;
    cwState.gridMap[r][c].userChar = ch;
    cwState.scoreSubmitted = false;

    if (i < w.answer.length - 1) cwState.selectedCellIdx = i + 1;
    else if (isWordSolved(w)) {
      callbacks.playChime("match");
      moveToNextUnsolvedWord();
    }
    checkCrosswordCompletion();
    renderCrossword();
  }

  function moveToNextUnsolvedWord() {
    const words = cwState.puzzle.words;
    for (let step = 1; step <= words.length; step++) {
      const idx = (cwState.selectedWordIdx + step) % words.length;
      if (!isWordSolved(words[idx])) {
        cwState.selectedWordIdx = idx;
        cwState.selectedCellIdx = 0;
        return;
      }
    }
  }

  async function checkCrosswordCompletion() {
    if (cwState.completed) return;
    const { solvedWords, totalWords } = getSolvedStats();
    if (totalWords > 0 && solvedWords === totalWords) {
      cwState.completed = true;
      cwState.scoreSubmitted = true;
      callbacks.playChime("bingo");
      const finalScore = computeCrosswordScore();
      renderCrossword();
      await callbacks.submitScore("crossword", finalScore, "전체 완성");
    }
  }

  // =========================================================================
  // 3. 테트리스 (초미니멀)
  // =========================================================================
  const COLS = 10, ROWS = 18;
  const SHAPES = [
    { color: "#0284c7", matrix: [[1, 1, 1, 1]] },
    { color: "#eab308", matrix: [[1, 1], [1, 1]] },
    { color: "#7c3aed", matrix: [[0, 1, 0], [1, 1, 1]] },
    { color: "#16a34a", matrix: [[0, 1, 1], [1, 1, 0]] },
    { color: "#dc2626", matrix: [[1, 1, 0], [0, 1, 1]] },
    { color: "#2563eb", matrix: [[1, 0, 0], [1, 1, 1]] },
    { color: "#ea580c", matrix: [[0, 0, 1], [1, 1, 1]] }
  ];

  const tetris = {
    board: [], current: null, next: null,
    score: 0, lines: 0, level: 1,
    running: false, paused: false, gameOver: false, scoreSubmitted: false, loopId: null
  };

  function randomPiece() {
    const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return { color: s.color, matrix: s.matrix.map((r) => [...r]), row: 0, col: Math.floor((COLS - s.matrix[0].length) / 2) };
  }

  function mountTetrisShell() {
    const root = document.getElementById("tetrisMount");
    if (!root) return;
    root.innerHTML = `
      <div class="tetris-wrap">
        <div class="tetris-top-row">
          <div class="compact-stats-row" style="margin:0;">
            <span>🏆 <strong id="tetScoreText">0</strong></span>
            <span>➖ <strong id="tetLinesText">0</strong></span>
          </div>
          <canvas id="tetrisNextCanvas" width="76" height="44" style="background:#f6f6f2;border-radius:8px;"></canvas>
          <div style="display:flex;gap:6px;">
            <button type="button" class="icon-btn" id="tetPauseBtn" title="일시정지">⏸</button>
            <button type="button" class="icon-btn" id="tetStartBtn" title="새 게임">🔄</button>
          </div>
        </div>

        <div id="tetStatusBanner" class="celebrate-pill hidden" style="width:100%;max-width:340px;"></div>

        <div class="tetris-canvas-box">
          <canvas id="tetrisCanvas" width="270" height="486"></canvas>
        </div>

        <div class="tetris-pad">
          <button type="button" class="btn btn-soft tet-key" id="tetLeftBtn" aria-label="왼쪽">◀</button>
          <button type="button" class="btn btn-soft tet-key" id="tetRotateBtn" aria-label="회전">↻</button>
          <button type="button" class="btn btn-soft tet-key" id="tetRightBtn" aria-label="오른쪽">▶</button>
          <button type="button" class="btn btn-primary tet-key" id="tetDropBtn" aria-label="바로 내리기">⤓</button>
        </div>

        <button type="button" class="btn btn-primary full-width" style="max-width:340px;" id="tetSaveScoreBtn" disabled>
          🏆 점수 기록
        </button>
      </div>
    `;

    document.getElementById("tetStartBtn")?.addEventListener("click", startNewTetrisGame);
    document.getElementById("tetPauseBtn")?.addEventListener("click", toggleTetrisPause);
    document.getElementById("tetLeftBtn")?.addEventListener("click", () => moveTetris(0, -1));
    document.getElementById("tetRightBtn")?.addEventListener("click", () => moveTetris(0, 1));
    document.getElementById("tetRotateBtn")?.addEventListener("click", rotateTetris);
    document.getElementById("tetDropBtn")?.addEventListener("click", hardDropTetris);
    document.getElementById("tetSaveScoreBtn")?.addEventListener("click", async () => {
      if (tetris.score <= 0 || tetris.scoreSubmitted) return;
      tetris.scoreSubmitted = true;
      updateTetrisHud();
      await callbacks.submitScore("tetris", tetris.score, `${tetris.lines}줄`);
    });

    startNewTetrisGame();
  }

  function startNewTetrisGame() {
    stopTetrisLoop();
    tetris.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    tetris.current = randomPiece();
    tetris.next = randomPiece();
    tetris.score = 0; tetris.lines = 0; tetris.level = 1;
    tetris.running = true; tetris.paused = false; tetris.gameOver = false; tetris.scoreSubmitted = false;
    document.getElementById("tetStatusBanner")?.classList.add("hidden");
    const pb = document.getElementById("tetPauseBtn");
    if (pb) pb.textContent = "⏸";
    updateTetrisHud();
    drawTetris();
    scheduleTetrisTick();
  }

  function stopTetrisLoop() {
    if (tetris.loopId) { clearInterval(tetris.loopId); tetris.loopId = null; }
  }

  function scheduleTetrisTick() {
    stopTetrisLoop();
    if (!tetris.running || tetris.paused || tetris.gameOver) return;
    // 난이도 소폭 완화: 1단계 960ms부터 서서히 가속 (최소 320ms)
    const interval = Math.max(320, 960 - (tetris.level - 1) * 60);
    tetris.loopId = setInterval(() => stepTetrisDown(false), interval);
  }

  function toggleTetrisPause() {
    if (tetris.gameOver || !tetris.running) return;
    tetris.paused = !tetris.paused;
    const pb = document.getElementById("tetPauseBtn");
    if (pb) pb.textContent = tetris.paused ? "▶" : "⏸";
    if (tetris.paused) stopTetrisLoop();
    else scheduleTetrisTick();
    drawTetris();
  }

  function collides(matrix, rowOffset, colOffset) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nr = rowOffset + r, nc = colOffset + c;
        if (nc < 0 || nc >= COLS || nr >= ROWS) return true;
        if (nr >= 0 && tetris.board[nr][nc]) return true;
      }
    }
    return false;
  }

  function moveTetris(dr, dc) {
    if (!tetris.running || tetris.paused || tetris.gameOver || !tetris.current) return false;
    const p = tetris.current;
    if (!collides(p.matrix, p.row + dr, p.col + dc)) {
      p.row += dr; p.col += dc; drawTetris(); return true;
    }
    return false;
  }

  function rotateTetris() {
    if (!tetris.running || tetris.paused || tetris.gameOver || !tetris.current) return;
    const p = tetris.current;
    const rot = p.matrix[0].map((_, i) => p.matrix.map((row) => row[i]).reverse());
    for (const shift of [0, -1, 1, -2, 2]) {
      if (!collides(rot, p.row, p.col + shift)) {
        p.matrix = rot; p.col += shift; drawTetris(); return;
      }
    }
  }

  function hardDropTetris() {
    if (!tetris.running || tetris.paused || tetris.gameOver || !tetris.current) return;
    let d = 0;
    while (moveTetris(1, 0)) d += 1;
    tetris.score += d * 2;
    lockCurrentPiece();
  }

  function stepTetrisDown(manual) {
    if (!tetris.running || tetris.paused || tetris.gameOver) return;
    if (moveTetris(1, 0)) {
      if (manual) { tetris.score += 1; updateTetrisHud(); }
      return;
    }
    lockCurrentPiece();
  }

  async function lockCurrentPiece() {
    const p = tetris.current;
    for (let r = 0; r < p.matrix.length; r++) {
      for (let c = 0; c < p.matrix[r].length; c++) {
        if (p.matrix[r][c] && p.row + r >= 0 && p.row + r < ROWS) {
          tetris.board[p.row + r][p.col + c] = p.color;
        }
      }
    }
    tetris.score += 15;
    tetris.scoreSubmitted = false;

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (tetris.board[r].every((c) => c !== null)) {
        tetris.board.splice(r, 1);
        tetris.board.unshift(Array(COLS).fill(null));
        cleared += 1;
        r += 1;
      }
    }
    if (cleared > 0) {
      tetris.score += ([0, 150, 350, 600, 1000][cleared] || cleared * 250) * tetris.level;
      tetris.lines += cleared;
      const lv = Math.floor(tetris.lines / 6) + 1;
      if (lv !== tetris.level) { tetris.level = lv; scheduleTetrisTick(); }
      callbacks.playChime(cleared >= 2 ? "bingo" : "match");
    }

    tetris.current = tetris.next;
    tetris.next = randomPiece();
    if (collides(tetris.current.matrix, tetris.current.row, tetris.current.col)) {
      tetris.gameOver = true;
      tetris.running = false;
      stopTetrisLoop();
      drawTetris();
      updateTetrisHud();
      const b = document.getElementById("tetStatusBanner");
      if (b) { b.classList.remove("hidden"); b.textContent = `종료 · ${tetris.score}점 기록됨`; }
      if (tetris.score > 0) {
        tetris.scoreSubmitted = true;
        updateTetrisHud();
        await callbacks.submitScore("tetris", tetris.score, `${tetris.lines}줄`);
      }
      return;
    }
    updateTetrisHud();
    drawTetris();
  }

  function updateTetrisHud() {
    const s = document.getElementById("tetScoreText");
    const l = document.getElementById("tetLinesText");
    const btn = document.getElementById("tetSaveScoreBtn");
    if (s) s.textContent = tetris.score;
    if (l) l.textContent = tetris.lines;
    if (btn) {
      btn.disabled = tetris.score <= 0 || tetris.scoreSubmitted;
      btn.textContent = tetris.scoreSubmitted ? "✓ 점수 기록 완료" : `🏆 ${tetris.score}점 기록`;
    }
  }

  function drawBlock(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  function drawTetris() {
    const canvas = document.getElementById("tetrisCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const cw = canvas.width / COLS, ch = canvas.height / ROWS;
    ctx.fillStyle = "#faf9f5";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#eceae2";
    ctx.lineWidth = 1;
    for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(0, r * ch); ctx.lineTo(canvas.width, r * ch); ctx.stroke(); }
    for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, canvas.height); ctx.stroke(); }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (tetris.board[r][c]) drawBlock(ctx, c * cw, r * ch, cw, ch, tetris.board[r][c]);
      }
    }

    if (tetris.current && !tetris.gameOver) {
      const p = tetris.current;
      let gr = p.row;
      while (!collides(p.matrix, gr + 1, p.col)) gr += 1;
      for (let r = 0; r < p.matrix.length; r++) {
        for (let c = 0; c < p.matrix[r].length; c++) {
          if (!p.matrix[r][c]) continue;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect((p.col + c) * cw + 3, (gr + r) * ch + 3, cw - 6, ch - 6);
          drawBlock(ctx, (p.col + c) * cw, (p.row + r) * ch, cw, ch, p.color);
        }
      }
    }

    if (tetris.paused) {
      ctx.fillStyle = "rgba(25,28,26,0.65)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("일시정지", canvas.width / 2, canvas.height / 2);
    }

    const nc = document.getElementById("tetrisNextCanvas");
    if (nc && tetris.next) {
      const nctx = nc.getContext("2d");
      nctx.clearRect(0, 0, nc.width, nc.height);
      const m = tetris.next.matrix, bs = 16;
      const ox = (nc.width - m[0].length * bs) / 2;
      const oy = (nc.height - m.length * bs) / 2;
      for (let r = 0; r < m.length; r++) {
        for (let c = 0; c < m[r].length; c++) {
          if (m[r][c]) drawBlock(nctx, ox + c * bs, oy + r * bs, bs, bs, tetris.next.color);
        }
      }
    }
  }

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const tetView = document.getElementById("gameViewTetris");
    if (tetView && !tetView.classList.contains("hidden") && tetris.running && !tetris.paused) {
      if (e.key === "ArrowLeft") { e.preventDefault(); moveTetris(0, -1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); moveTetris(0, 1); }
      else if (e.key === "ArrowDown") { e.preventDefault(); stepTetrisDown(true); }
      else if (e.key === "ArrowUp") { e.preventDefault(); rotateTetris(); }
      else if (e.key === " ") { e.preventDefault(); hardDropTetris(); }
      return;
    }
    const sdkView = document.getElementById("gameViewSudoku");
    if (sdkView && !sdkView.classList.contains("hidden") && sudokuState.data && !sudokuState.completed) {
      const n = Number(e.key);
      if (n >= 1 && n <= sudokuState.data.size) { e.preventDefault(); inputSudokuNumber(n); }
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") { e.preventDefault(); inputSudokuNumber(0); }
    }
  });

  function pauseBackgroundGames() {
    stopSudokuTimer();
    if (tetris.running && !tetris.paused) {
      tetris.paused = true;
      stopTetrisLoop();
    }
  }

  return { configure, startSudoku, startCrossword, mountTetrisShell, pauseBackgroundGames };
})();
