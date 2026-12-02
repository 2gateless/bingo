// 스도쿠 · 십자말풀이 · 테트리스 시니어 친화 게임 플레이 엔진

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

  // =========================================================================
  // 1. 스도쿠 (6x6 산뜻한 모드 & 9x9 정통 모드)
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

    // 첫 빈칸을 자동 선택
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
        const timerEl = document.getElementById("sudokuTimerText");
        if (timerEl) timerEl.textContent = formatMinSec(sudokuState.elapsedSec);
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
    let correctFilled = 0;
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        if (!givenMask[r][c] && userGrid[r][c] === data.solution[r][c]) {
          correctFilled += 1;
        }
      }
    }
    const perCell = data.mode === "6x6" ? 30 : 22;
    let score = correctFilled * perCell;
    if (isFullClear) {
      const clearBonus = data.mode === "6x6" ? 300 : 450;
      const speedBonus = Math.max(0, (data.mode === "6x6" ? 300 : 600) - Math.floor(elapsedSec / 2));
      score += clearBonus + speedBonus;
    }
    score = Math.max(correctFilled * 15, score - mistakes * 25 - hintsUsed * 40);
    return Math.round(score);
  }

  function renderSudoku() {
    const root = document.getElementById("sudokuMount");
    if (!root || !sudokuState.data) return;
    const { data, userGrid, givenMask, selectedRow, selectedCol, mistakes, hintsUsed, maxHints, elapsedSec, completed } = sudokuState;
    const selectedVal = userGrid[selectedRow]?.[selectedCol] || 0;

    const cellsHtml = [];
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        const val = userGrid[r][c];
        const isGiven = givenMask[r][c];
        const isSel = r === selectedRow && c === selectedCol;
        const sameLine = r === selectedRow || c === selectedCol;
        const sameDigit = val !== 0 && val === selectedVal && !isSel;
        const isWrong = !isGiven && val !== 0 && val !== data.solution[r][c];

        const borderRight = (c + 1) % data.boxCols === 0 && c < data.size - 1 ? "box-border-r" : "";
        const borderBottom = (r + 1) % data.boxRows === 0 && r < data.size - 1 ? "box-border-b" : "";

        cellsHtml.push(`
          <button
            type="button"
            class="sdk-cell ${isGiven ? "given" : "editable"} ${isSel ? "selected" : ""} ${sameLine ? "related" : ""} ${sameDigit ? "same-num" : ""} ${isWrong ? "wrong" : ""} ${borderRight} ${borderBottom}"
            data-r="${r}"
            data-c="${c}"
          >
            ${val !== 0 ? val : ""}
          </button>
        `);
      }
    }

    const numButtonsHtml = Array.from({ length: data.size }, (_, i) => i + 1)
      .map((n) => `<button type="button" class="btn btn-outline sdk-num-btn" data-num="${n}">${n}</button>`)
      .join("");

    const currentScore = computeSudokuScore(completed);

    root.innerHTML = `
      <div class="solo-toolbar">
        <div class="mode-switch-group">
          <button type="button" class="btn btn-sm ${data.mode === "6x6" ? "btn-primary" : "btn-outline"}" id="sdkMode6Btn">
            6×6 산뜻한 스도쿠 (추천)
          </button>
          <button type="button" class="btn btn-sm ${data.mode === "9x9" ? "btn-primary" : "btn-outline"}" id="sdkMode9Btn">
            9×9 정통 스도쿠
          </button>
          <button type="button" class="btn btn-sm btn-secondary" id="sdkNewBtn">
            🔄 새 문제 풀기
          </button>
        </div>
        <div class="solo-stats-pills">
          <span class="stat-pill">⏱ 시간: <strong id="sudokuTimerText">${formatMinSec(elapsedSec)}</strong></span>
          <span class="stat-pill">❌ 실수: <strong>${mistakes}회</strong></span>
          <span class="stat-pill">🏅 예상 점수: <strong>${currentScore}점</strong></span>
        </div>
      </div>

      ${
        completed
          ? `<div class="bingo-celebration">🎉 축하합니다! 스도쿠를 완벽하게 완성하셨습니다! (최종 <strong>${currentScore}점</strong> 자동 기록 완료)</div>`
          : `<p class="solo-guide">💡 빈칸을 누른 뒤 아래 <strong>숫자 버튼</strong>을 누르세요. 가로·세로·굵은 네모 칸 안에 1부터 ${data.size}까지 숫자가 겹치지 않게 들어가면 됩니다!</p>`
      }

      <div class="sdk-board sdk-size-${data.size}">
        ${cellsHtml.join("")}
      </div>

      <div class="sdk-numpad">
        ${numButtonsHtml}
        <button type="button" class="btn btn-outline sdk-erase-btn" id="sdkEraseBtn">지우기</button>
        <button type="button" class="btn btn-secondary" id="sdkHintBtn" ${hintsUsed >= maxHints || completed ? "disabled" : ""}>
          💡 힌트 (${maxHints - hintsUsed}회)
        </button>
      </div>

      <div class="solo-bottom-save">
        <button type="button" class="btn btn-accent btn-lg" id="sdkSavePartialBtn" ${currentScore <= 0 || sudokuState.scoreSubmitted ? "disabled" : ""}>
          ${sudokuState.scoreSubmitted ? "✅ 최고점수 보드판에 점수 기록됨" : `🏆 현재 점수(${currentScore}점) 보드판에 남기기`}
        </button>
      </div>
    `;

    root.querySelectorAll(".sdk-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        sudokuState.selectedRow = Number(cell.dataset.r);
        sudokuState.selectedCol = Number(cell.dataset.c);
        renderSudoku();
      });
    });

    root.querySelectorAll(".sdk-num-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        inputSudokuNumber(Number(btn.dataset.num));
      });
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
      await callbacks.submitScore("sudoku", sc, `${data.mode} 스도쿠 (${sudokuState.completed ? "완주!" : "도전 점수"})`);
    });
  }

  function inputSudokuNumber(num) {
    if (!sudokuState.data || sudokuState.completed) return;
    const { selectedRow: r, selectedCol: c, givenMask, data, userGrid } = sudokuState;
    if (givenMask[r][c]) {
      callbacks.showToast("처음부터 적혀 있는 숫자는 바꿀 수 없습니다.");
      return;
    }
    userGrid[r][c] = num;
    sudokuState.scoreSubmitted = false;

    if (num !== 0) {
      if (num !== data.solution[r][c]) {
        sudokuState.mistakes += 1;
        callbacks.showToast(`⚠️ ${num}은(는) 이 칸의 정답이 아닙니다. 다시 살펴보세요!`);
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
    let tr = r;
    let tc = c;
    if (givenMask[tr][tc] || userGrid[tr][tc] === data.solution[tr][tc]) {
      outer: for (let i = 0; i < data.size; i++) {
        for (let j = 0; j < data.size; j++) {
          if (!givenMask[i][j] && userGrid[i][j] !== data.solution[i][j]) {
            tr = i;
            tc = j;
            break outer;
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
    await callbacks.submitScore("sudoku", finalScore, `${data.mode} 스도쿠 완주! (${formatMinSec(sudokuState.elapsedSec)})`);
  }

  // =========================================================================
  // 2. 십자말풀이 (가로세로 추억·상식 퍼즐 + 음절 터치 도우미)
  // =========================================================================
  const cwState = {
    offset: 0,
    puzzle: null,
    gridMap: [],       // [r][c] = { answerChar, userChar, nums: [], words: [] } or null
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
    const syllablesSet = new Set();

    pz.words.forEach((w, wIdx) => {
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "across" ? w.row : w.row + i;
        const c = w.dir === "across" ? w.col + i : w.col;
        if (!grid[r][c]) {
          grid[r][c] = {
            r,
            c,
            answerChar: w.answer[i],
            userChar: "",
            startNums: [],
            wordRefs: []
          };
        }
        if (i === 0 && !grid[r][c].startNums.includes(w.num)) {
          grid[r][c].startNums.push(w.num);
        }
        grid[r][c].wordRefs.push({ wIdx, charIdx: i });
        syllablesSet.add(w.answer[i]);
      }
    });

    cwState.gridMap = grid;
    cwState.syllablePool = Array.from(syllablesSet).sort((a, b) => a.localeCompare(b, "ko"));
    renderCrossword();
  }

  function getSolvedWordCount() {
    if (!cwState.puzzle) return { solvedWords: 0, totalWords: 0, correctCells: 0 };
    let solvedWords = 0;
    let correctCells = 0;
    const seenCells = new Set();

    for (const w of cwState.puzzle.words) {
      let ok = true;
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "across" ? w.row : w.row + i;
        const c = w.dir === "across" ? w.col + i : w.col;
        const cell = cwState.gridMap[r][c];
        const key = `${r},${c}`;
        if (cell.userChar === cell.answerChar) {
          if (!seenCells.has(key)) {
            seenCells.add(key);
            correctCells += 1;
          }
        } else {
          ok = false;
        }
      }
      if (ok) solvedWords += 1;
    }
    return { solvedWords, totalWords: cwState.puzzle.words.length, correctCells };
  }

  function computeCrosswordScore() {
    const { solvedWords, totalWords, correctCells } = getSolvedWordCount();
    if (correctCells === 0) return 0;
    const fullBonus = solvedWords === totalWords ? 300 : 0;
    const raw = solvedWords * 100 + correctCells * 15 + fullBonus - cwState.hintsUsed * 30;
    return Math.max(correctCells * 15, raw);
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

    const { solvedWords, totalWords } = getSolvedWordCount();
    const currentScore = computeCrosswordScore();

    const gridHtml = [];
    for (let r = 0; r < pz.size; r++) {
      for (let c = 0; c < pz.size; c++) {
        const cell = cwState.gridMap[r][c];
        if (!cell) {
          gridHtml.push(`<div class="cw-cell cw-black"></div>`);
          continue;
        }
        const key = `${r},${c}`;
        const inWord = activeCoords.has(key);
        const isFocus = focusCoord === key;
        const isCorrect = cell.userChar && cell.userChar === cell.answerChar;
        const isWrong = cell.userChar && cell.userChar !== cell.answerChar;

        gridHtml.push(`
          <button
            type="button"
            class="cw-cell cw-white ${inWord ? "in-word" : ""} ${isFocus ? "cw-focus" : ""} ${isCorrect ? "cw-correct" : ""} ${isWrong ? "cw-wrong" : ""}"
            data-r="${r}"
            data-c="${c}"
          >
            ${cell.startNums.length > 0 ? `<span class="cw-num">${cell.startNums[0]}</span>` : ""}
            <span class="cw-char">${cell.userChar || ""}</span>
          </button>
        `);
      }
    }

    const currentAnswerDraft = [];
    for (let i = 0; i < activeWord.answer.length; i++) {
      const r = activeWord.dir === "across" ? activeWord.row : activeWord.row + i;
      const c = activeWord.dir === "across" ? activeWord.col + i : activeWord.col;
      currentAnswerDraft.push(cwState.gridMap[r][c].userChar);
    }

    const acrossWords = pz.words.map((w, idx) => ({ ...w, idx })).filter((w) => w.dir === "across");
    const downWords = pz.words.map((w, idx) => ({ ...w, idx })).filter((w) => w.dir === "down");

    root.innerHTML = `
      <div class="solo-toolbar">
        <div class="mode-switch-group">
          <strong class="cw-set-title">📖 ${pz.title}</strong>
          <button type="button" class="btn btn-sm btn-secondary" id="cwNextSetBtn">
            🔄 다른 십자말풀이 열기
          </button>
        </div>
        <div class="solo-stats-pills">
          <span class="stat-pill">⭕ 맞힌 낱말: <strong>${solvedWords} / ${totalWords}개</strong></span>
          <span class="stat-pill">🏅 현재 점수: <strong>${currentScore}점</strong></span>
        </div>
      </div>

      ${
        cwState.completed
          ? `<div class="bingo-celebration">🎉 장원급제! 가로세로 모든 낱말을 다 맞히셨습니다! (<strong>${currentScore}점</strong> 보드판 기록 완료)</div>`
          : ""
      }

      <!-- 현재 선택된 문제 크게 보기 & 바로 입력창 -->
      <div class="cw-active-clue-box">
        <div class="cw-clue-header">
          <span class="category-pill">${activeWord.dir === "across" ? "가로" : "세로"} ${activeWord.num}번 문제 (${activeWord.answer.length}글자)</span>
          <button type="button" class="btn btn-sm btn-outline" id="cwHintBtn" ${cwState.hintsUsed >= cwState.maxHints || cwState.completed ? "disabled" : ""}>
            💡 한 글자 힌트 (${cwState.maxHints - cwState.hintsUsed}회)
          </button>
        </div>
        <p class="cw-clue-text">${activeWord.clue}</p>

        <form id="cwWordInputForm" class="cw-word-form">
          <input
            id="cwDirectInput"
            type="text"
            maxlength="${activeWord.answer.length}"
            placeholder="${activeWord.answer.length}글자 정답을 적거나 아래 글자 버튼을 누르세요"
            value="${currentAnswerDraft.join("")}"
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary">정답 넣기</button>
        </form>

        <div class="cw-syllables-wrap">
          <span class="quick-call-label">👇 타자 치기 번거로우실 땐 글자 버튼을 터치하세요:</span>
          <div class="suggestion-chips">
            ${cwState.syllablePool
              .map((ch) => `<button type="button" class="word-chip cw-syl-btn" data-ch="${ch}">${ch}</button>`)
              .join("")}
            <button type="button" class="word-chip" id="cwBackBtn">⌫ 한 글자 지우기</button>
          </div>
        </div>
      </div>

      <div class="cw-layout">
        <div class="cw-board" style="grid-template-columns: repeat(${pz.size}, 1fr);">
          ${gridHtml.join("")}
        </div>

        <div class="cw-clues-columns">
          <div class="cw-clue-list-box">
            <h4>➡️ 가로 열쇠</h4>
            ${acrossWords
              .map(
                (w) => `<button type="button" class="cw-clue-item ${w.idx === cwState.selectedWordIdx ? "active" : ""}" data-widx="${w.idx}">
                  <strong>${w.num}.</strong> ${w.clue} <em>(${w.answer.length}자)</em>
                </button>`
              )
              .join("")}
          </div>
          <div class="cw-clue-list-box">
            <h4>⬇️ 세로 열쇠</h4>
            ${downWords
              .map(
                (w) => `<button type="button" class="cw-clue-item ${w.idx === cwState.selectedWordIdx ? "active" : ""}" data-widx="${w.idx}">
                  <strong>${w.num}.</strong> ${w.clue} <em>(${w.answer.length}자)</em>
                </button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="solo-bottom-save">
        <button type="button" class="btn btn-accent btn-lg" id="cwSaveScoreBtn" ${currentScore <= 0 || cwState.scoreSubmitted ? "disabled" : ""}>
          ${cwState.scoreSubmitted ? "✅ 최고점수 보드판에 점수 기록됨" : `🏆 현재 점수(${currentScore}점) 보드판에 남기기`}
        </button>
      </div>
    `;

    root.querySelectorAll(".cw-white").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);
        const cell = cwState.gridMap[r][c];
        if (!cell || cell.wordRefs.length === 0) return;
        // 이미 선택된 단어에 속하면 그 칸으로 이동, 아니면 첫 번째 연결 단어 선택
        const sameWordRef = cell.wordRefs.find((ref) => ref.wIdx === cwState.selectedWordIdx);
        const chosen = sameWordRef || cell.wordRefs[0];
        cwState.selectedWordIdx = chosen.wIdx;
        cwState.selectedCellIdx = chosen.charIdx;
        renderCrossword();
      });
    });

    root.querySelectorAll(".cw-clue-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        cwState.selectedWordIdx = Number(btn.dataset.widx);
        cwState.selectedCellIdx = 0;
        renderCrossword();
      });
    });

    document.getElementById("cwWordInputForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = document.getElementById("cwDirectInput").value.trim();
      if (!val) return;
      applyWordToCrossword(val);
    });

    root.querySelectorAll(".cw-syl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = btn.dataset.ch;
        putSingleCharInCrossword(ch);
      });
    });

    document.getElementById("cwBackBtn")?.addEventListener("click", () => {
      const w = pz.words[cwState.selectedWordIdx];
      const idx = cwState.selectedCellIdx;
      const r = w.dir === "across" ? w.row : w.row + idx;
      const c = w.dir === "across" ? w.col + idx : w.col;
      if (cwState.gridMap[r][c].userChar) {
        cwState.gridMap[r][c].userChar = "";
      } else if (idx > 0) {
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
      callbacks.showToast("이 문제는 이미 정답을 모두 채우셨습니다!");
    });

    document.getElementById("cwNextSetBtn")?.addEventListener("click", () => startCrossword(true));
    document.getElementById("cwSaveScoreBtn")?.addEventListener("click", async () => {
      const sc = computeCrosswordScore();
      if (sc <= 0) return;
      const { solvedWords, totalWords } = getSolvedWordCount();
      cwState.scoreSubmitted = true;
      renderCrossword();
      await callbacks.submitScore("crossword", sc, `십자말풀이 ${solvedWords}/${totalWords}낱말 정답`);
    });
  }

  function applyWordToCrossword(str) {
    const pz = cwState.puzzle;
    const w = pz.words[cwState.selectedWordIdx];
    const chars = Array.from(str.replace(/\s+/g, "")).slice(0, w.answer.length);
    chars.forEach((ch, i) => {
      const r = w.dir === "across" ? w.row : w.row + i;
      const c = w.dir === "across" ? w.col + i : w.col;
      cwState.gridMap[r][c].userChar = ch;
    });
    cwState.scoreSubmitted = false;

    if (chars.join("") === w.answer) {
      callbacks.playChime("match");
      callbacks.showToast(`⭕ 정답입니다! ‘${w.answer}’!`);
      // 자동으로 다음 미해결 문제로 이동
      moveToNextUnsolvedWord();
    } else {
      callbacks.showToast("붉은색으로 표시된 글자를 다시 확인해 보세요.");
    }
    checkCrosswordCompletion();
    renderCrossword();
  }

  function putSingleCharInCrossword(ch) {
    const pz = cwState.puzzle;
    const w = pz.words[cwState.selectedWordIdx];
    const idx = cwState.selectedCellIdx;
    const r = w.dir === "across" ? w.row : w.row + idx;
    const c = w.dir === "across" ? w.col + idx : w.col;
    cwState.gridMap[r][c].userChar = ch;
    cwState.scoreSubmitted = false;

    if (idx < w.answer.length - 1) {
      cwState.selectedCellIdx = idx + 1;
    } else {
      // 단어 끝까지 채웠으면 정답 여부 체크
      let built = "";
      for (let i = 0; i < w.answer.length; i++) {
        const rr = w.dir === "across" ? w.row : w.row + i;
        const cc = w.dir === "across" ? w.col + i : w.col;
        built += cwState.gridMap[rr][cc].userChar;
      }
      if (built === w.answer) {
        callbacks.playChime("match");
        callbacks.showToast(`⭕ 정답입니다! ‘${w.answer}’!`);
        moveToNextUnsolvedWord();
      }
    }
    checkCrosswordCompletion();
    renderCrossword();
  }

  function moveToNextUnsolvedWord() {
    const pz = cwState.puzzle;
    for (let step = 1; step <= pz.words.length; step++) {
      const nextIdx = (cwState.selectedWordIdx + step) % pz.words.length;
      const cand = pz.words[nextIdx];
      let solved = true;
      for (let i = 0; i < cand.answer.length; i++) {
        const r = cand.dir === "across" ? cand.row : cand.row + i;
        const c = cand.dir === "across" ? cand.col + i : cand.col;
        if (cwState.gridMap[r][c].userChar !== cand.answer[i]) {
          solved = false;
          break;
        }
      }
      if (!solved) {
        cwState.selectedWordIdx = nextIdx;
        cwState.selectedCellIdx = 0;
        return;
      }
    }
  }

  async function checkCrosswordCompletion() {
    if (cwState.completed) return;
    const { solvedWords, totalWords } = getSolvedWordCount();
    if (totalWords > 0 && solvedWords === totalWords) {
      cwState.completed = true;
      cwState.scoreSubmitted = true;
      callbacks.playChime("bingo");
      const finalScore = computeCrosswordScore();
      renderCrossword();
      await callbacks.submitScore("crossword", finalScore, `${cwState.puzzle.title.split("·")[0].trim()} 전체 완성!`);
    }
  }

  // =========================================================================
  // 3. 테트리스 (여유로운 속도 · 큰 조작 버튼 + 키보드 동시 지원)
  // =========================================================================
  const COLS = 10;
  const ROWS = 18;
  const SHAPES = [
    { color: "#0284c7", matrix: [[1, 1, 1, 1]] },                   // I
    { color: "#d97706", matrix: [[1, 1], [1, 1]] },                 // O
    { color: "#7c3aed", matrix: [[0, 1, 0], [1, 1, 1]] },           // T
    { color: "#16a34a", matrix: [[0, 1, 1], [1, 1, 0]] },           // S
    { color: "#dc2626", matrix: [[1, 1, 0], [0, 1, 1]] },           // Z
    { color: "#2563eb", matrix: [[1, 0, 0], [1, 1, 1]] },           // J
    { color: "#ea580c", matrix: [[0, 0, 1], [1, 1, 1]] }            // L
  ];

  const tetris = {
    board: [],
    current: null,
    next: null,
    score: 0,
    lines: 0,
    level: 1,
    running: false,
    paused: false,
    gameOver: false,
    scoreSubmitted: false,
    loopId: null
  };

  function randomPiece() {
    const item = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    return {
      color: item.color,
      matrix: item.matrix.map((r) => [...r]),
      row: 0,
      col: Math.floor((COLS - item.matrix[0].length) / 2)
    };
  }

  function mountTetrisShell() {
    const root = document.getElementById("tetrisMount");
    if (!root) return;
    root.innerHTML = `
      <div class="solo-toolbar">
        <div class="mode-switch-group">
          <button type="button" class="btn btn-primary btn-sm" id="tetStartBtn">▶️ 새 게임 시작</button>
          <button type="button" class="btn btn-outline btn-sm" id="tetPauseBtn">⏸ 일시정지</button>
        </div>
        <div class="solo-stats-pills">
          <span class="stat-pill">🧱 지운 줄: <strong id="tetLinesText">0줄</strong></span>
          <span class="stat-pill">⚡ 단계: <strong id="tetLevelText">1단계</strong></span>
          <span class="stat-pill">🏅 점수: <strong id="tetScoreText">0점</strong></span>
        </div>
      </div>

      <div id="tetStatusBanner" class="bingo-celebration hidden"></div>

      <div class="tetris-stage">
        <div class="tetris-canvas-box">
          <canvas id="tetrisCanvas" width="300" height="540"></canvas>
        </div>

        <div class="tetris-side-panel">
          <div class="next-piece-card">
            <span class="stat-label">다음 블록</span>
            <canvas id="tetrisNextCanvas" width="120" height="90"></canvas>
          </div>

          <div class="tetris-touch-pad">
            <p class="pad-label">👇 마우스 클릭이나 손가락 터치, 또는 키보드 방향키로 조작하세요</p>
            <div class="pad-row-3">
              <button type="button" class="btn btn-outline tet-ctrl-btn" id="tetLeftBtn">◀ 왼쪽</button>
              <button type="button" class="btn btn-secondary tet-ctrl-btn" id="tetRotateBtn">🔄 회전</button>
              <button type="button" class="btn btn-outline tet-ctrl-btn" id="tetRightBtn">▶ 오른쪽</button>
            </div>
            <div class="pad-row-2">
              <button type="button" class="btn btn-outline tet-ctrl-btn" id="tetDownBtn">▼ 한칸 내리기</button>
              <button type="button" class="btn btn-primary tet-ctrl-btn" id="tetDropBtn">⏬ 바로 내리기</button>
            </div>
          </div>

          <button type="button" class="btn btn-accent full-width" id="tetSaveScoreBtn" disabled>
            🏆 현재 점수 보드판에 남기기
          </button>
        </div>
      </div>
    `;

    document.getElementById("tetStartBtn")?.addEventListener("click", startNewTetrisGame);
    document.getElementById("tetPauseBtn")?.addEventListener("click", toggleTetrisPause);
    document.getElementById("tetLeftBtn")?.addEventListener("click", () => moveTetris(0, -1));
    document.getElementById("tetRightBtn")?.addEventListener("click", () => moveTetris(0, 1));
    document.getElementById("tetRotateBtn")?.addEventListener("click", rotateTetris);
    document.getElementById("tetDownBtn")?.addEventListener("click", () => stepTetrisDown(true));
    document.getElementById("tetDropBtn")?.addEventListener("click", hardDropTetris);
    document.getElementById("tetSaveScoreBtn")?.addEventListener("click", async () => {
      if (tetris.score <= 0 || tetris.scoreSubmitted) return;
      tetris.scoreSubmitted = true;
      updateTetrisHud();
      await callbacks.submitScore("tetris", tetris.score, `테트리스 ${tetris.lines}줄 제거 (${tetris.level}단계)`);
    });

    startNewTetrisGame();
  }

  function startNewTetrisGame() {
    stopTetrisLoop();
    tetris.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    tetris.current = randomPiece();
    tetris.next = randomPiece();
    tetris.score = 0;
    tetris.lines = 0;
    tetris.level = 1;
    tetris.running = true;
    tetris.paused = false;
    tetris.gameOver = false;
    tetris.scoreSubmitted = false;

    const banner = document.getElementById("tetStatusBanner");
    if (banner) banner.classList.add("hidden");

    updateTetrisHud();
    drawTetris();
    scheduleTetrisTick();
  }

  function stopTetrisLoop() {
    if (tetris.loopId) {
      clearInterval(tetris.loopId);
      tetris.loopId = null;
    }
  }

  function scheduleTetrisTick() {
    stopTetrisLoop();
    if (!tetris.running || tetris.paused || tetris.gameOver) return;
    // 70대 어르신 친화 속도: 1단계 880ms부터 서서히 빨라짐
    const interval = Math.max(260, 880 - (tetris.level - 1) * 75);
    tetris.loopId = setInterval(() => {
      stepTetrisDown(false);
    }, interval);
  }

  function toggleTetrisPause() {
    if (tetris.gameOver || !tetris.running) return;
    tetris.paused = !tetris.paused;
    const pauseBtn = document.getElementById("tetPauseBtn");
    if (pauseBtn) pauseBtn.textContent = tetris.paused ? "▶️ 계속하기" : "⏸ 일시정지";
    if (tetris.paused) stopTetrisLoop();
    else scheduleTetrisTick();
    drawTetris();
  }

  function collides(matrix, rowOffset, colOffset) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nr = rowOffset + r;
        const nc = colOffset + c;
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
      p.row += dr;
      p.col += dc;
      drawTetris();
      return true;
    }
    return false;
  }

  function rotateTetris() {
    if (!tetris.running || tetris.paused || tetris.gameOver || !tetris.current) return;
    const p = tetris.current;
    const rotated = p.matrix[0].map((_, idx) => p.matrix.map((row) => row[idx]).reverse());
    // 벽 근처에서도 자연스럽게 회전되도록 좌우 보정(월킥)
    for (const shift of [0, -1, 1, -2, 2]) {
      if (!collides(rotated, p.row, p.col + shift)) {
        p.matrix = rotated;
        p.col += shift;
        drawTetris();
        return;
      }
    }
  }

  function hardDropTetris() {
    if (!tetris.running || tetris.paused || tetris.gameOver || !tetris.current) return;
    let dropped = 0;
    while (moveTetris(1, 0)) {
      dropped += 1;
    }
    tetris.score += dropped * 2;
    lockCurrentPiece();
  }

  function stepTetrisDown(manual) {
    if (!tetris.running || tetris.paused || tetris.gameOver) return;
    if (moveTetris(1, 0)) {
      if (manual) {
        tetris.score += 1;
        updateTetrisHud();
      }
      return;
    }
    lockCurrentPiece();
  }

  async function lockCurrentPiece() {
    const p = tetris.current;
    for (let r = 0; r < p.matrix.length; r++) {
      for (let c = 0; c < p.matrix[r].length; c++) {
        if (!p.matrix[r][c]) continue;
        const br = p.row + r;
        const bc = p.col + c;
        if (br >= 0 && br < ROWS && bc >= 0 && bc < COLS) {
          tetris.board[br][bc] = p.color;
        }
      }
    }

    tetris.score += 15;
    tetris.scoreSubmitted = false;

    // 완성된 가로줄 제거
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (tetris.board[r].every((cell) => cell !== null)) {
        tetris.board.splice(r, 1);
        tetris.board.unshift(Array(COLS).fill(null));
        cleared += 1;
        r += 1;
      }
    }

    if (cleared > 0) {
      const lineScores = [0, 150, 350, 600, 1000];
      tetris.score += (lineScores[cleared] || cleared * 250) * tetris.level;
      tetris.lines += cleared;
      const newLevel = Math.floor(tetris.lines / 5) + 1;
      if (newLevel !== tetris.level) {
        tetris.level = newLevel;
        scheduleTetrisTick();
      }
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

      const banner = document.getElementById("tetStatusBanner");
      if (banner) {
        banner.classList.remove("hidden");
        banner.innerHTML = `🎮 게임 종료! 최종 <strong>${tetris.score}점</strong> (${tetris.lines}줄 제거)이 최고점수 보드판에 자동 기록되었습니다!`;
      }

      if (tetris.score > 0) {
        tetris.scoreSubmitted = true;
        updateTetrisHud();
        await callbacks.submitScore("tetris", tetris.score, `테트리스 ${tetris.lines}줄 제거 완주`);
      }
      return;
    }

    updateTetrisHud();
    drawTetris();
  }

  function updateTetrisHud() {
    const scoreEl = document.getElementById("tetScoreText");
    const linesEl = document.getElementById("tetLinesText");
    const levelEl = document.getElementById("tetLevelText");
    const saveBtn = document.getElementById("tetSaveScoreBtn");

    if (scoreEl) scoreEl.textContent = `${tetris.score}점`;
    if (linesEl) linesEl.textContent = `${tetris.lines}줄`;
    if (levelEl) levelEl.textContent = `${tetris.level}단계`;
    if (saveBtn) {
      saveBtn.disabled = tetris.score <= 0 || tetris.scoreSubmitted;
      saveBtn.textContent = tetris.scoreSubmitted
        ? "✅ 보드판 기록 완료"
        : `🏆 현재 점수(${tetris.score}점) 보드판에 남기기`;
    }
  }

  function drawTetris() {
    const canvas = document.getElementById("tetrisCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const cellW = canvas.width / COLS;
    const cellH = canvas.height / ROWS;

    ctx.fillStyle = "#fcfaf4";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 격자 안내선
    ctx.strokeStyle = "#e7e0cf";
    ctx.lineWidth = 1;
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellH);
      ctx.lineTo(canvas.width, r * cellH);
      ctx.stroke();
    }
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cellW, 0);
      ctx.lineTo(c * cellW, canvas.height);
      ctx.stroke();
    }

    // 쌓인 블록 그리기
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (tetris.board[r][c]) {
          drawBlockCell(ctx, c * cellW, r * cellH, cellW, cellH, tetris.board[r][c]);
        }
      }
    }

    // 내려오는 블록 + 바닥 예상 위치(고스트) 표시
    if (tetris.current && !tetris.gameOver) {
      const p = tetris.current;
      let ghostRow = p.row;
      while (!collides(p.matrix, ghostRow + 1, p.col)) {
        ghostRow += 1;
      }

      // 예상 착지 위치 반투명 표시 (어르신 시인성 대폭 향상!)
      for (let r = 0; r < p.matrix.length; r++) {
        for (let c = 0; c < p.matrix[r].length; c++) {
          if (!p.matrix[r][c]) continue;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.strokeRect((p.col + c) * cellW + 3, (ghostRow + r) * cellH + 3, cellW - 6, cellH - 6);
        }
      }

      for (let r = 0; r < p.matrix.length; r++) {
        for (let c = 0; c < p.matrix[r].length; c++) {
          if (!p.matrix[r][c]) continue;
          drawBlockCell(ctx, (p.col + c) * cellW, (p.row + r) * cellH, cellW, cellH, p.color);
        }
      }
    }

    if (tetris.paused) {
      ctx.fillStyle = "rgba(27, 36, 30, 0.72)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⏸ 일시정지 중", canvas.width / 2, canvas.height / 2);
    }

    // 다음 블록 미리보기
    const nextCanvas = document.getElementById("tetrisNextCanvas");
    if (nextCanvas && tetris.next) {
      const nctx = nextCanvas.getContext("2d");
      nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
      const m = tetris.next.matrix;
      const bs = 24;
      const offsetX = (nextCanvas.width - m[0].length * bs) / 2;
      const offsetY = (nextCanvas.height - m.length * bs) / 2;
      for (let r = 0; r < m.length; r++) {
        for (let c = 0; c < m[r].length; c++) {
          if (m[r][c]) {
            drawBlockCell(nctx, offsetX + c * bs, offsetY + r * bs, bs, bs, tetris.next.color);
          }
        }
      }
    }
  }

  function drawBlockCell(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  }

  // 키보드 단축키 연결 (테트리스 또는 스도쿠 화면이 열려 있을 때만 동작)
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
      if (n >= 1 && n <= sudokuState.data.size) {
        e.preventDefault();
        inputSudokuNumber(n);
      } else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") {
        e.preventDefault();
        inputSudokuNumber(0);
      }
    }
  });

  function formatMinSec(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}분 ${s}초`;
  }

  function pauseBackgroundGames() {
    stopSudokuTimer();
    if (tetris.running && !tetris.paused) {
      tetris.paused = true;
      stopTetrisLoop();
    }
  }

  return {
    configure,
    startSudoku,
    startCrossword,
    mountTetrisShell,
    pauseBackgroundGames
  };
})();
