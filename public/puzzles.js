// 스도쿠 생성기(오늘의 시드 지원) 및 한국어 가로세로 십자말풀이 퍼즐 데이터

window.PuzzleBank = (() => {
  // 시드 기반 난수 생성기 (매일 7명의 친구가 같은 '오늘의 문제'로 공정하게 경쟁 가능)
  function createSeededRng(seedStr) {
    let h = 2166136261 >>> 0;
    const str = String(seedStr || "default");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return function nextRandom() {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleWithRng(arr, rng) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 1) 스도쿠 생성 (6x6: 2x3 박스 / 9x9: 3x3 박스)
  function generateSudoku(mode = "6x6", seedStr = "today") {
    const rng = createSeededRng(`${mode}-${seedStr}`);
    const is6 = mode === "6x6";
    const size = is6 ? 6 : 9;
    const boxRows = is6 ? 2 : 3;
    const boxCols = 3;

    // 기본 정답 패턴 생성 후 숫자·행·열 밴드 셔플
    const digits = shuffleWithRng(
      Array.from({ length: size }, (_, i) => i + 1),
      rng
    );

    const baseGrid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      const shift = (r % boxRows) * boxCols + Math.floor(r / boxRows);
      for (let c = 0; c < size; c++) {
        row.push(digits[(c + shift) % size]);
      }
      baseGrid.push(row);
    }

    // 같은 밴드 내 행 섞기
    const rowOrder = [];
    const numRowBands = size / boxRows;
    const bandOrderR = shuffleWithRng(Array.from({ length: numRowBands }, (_, i) => i), rng);
    for (const b of bandOrderR) {
      const inner = shuffleWithRng(Array.from({ length: boxRows }, (_, i) => b * boxRows + i), rng);
      rowOrder.push(...inner);
    }

    // 같은 스택 내 열 섞기
    const colOrder = [];
    const numColStacks = size / boxCols;
    const stackOrderC = shuffleWithRng(Array.from({ length: numColStacks }, (_, i) => i), rng);
    for (const s of stackOrderC) {
      const inner = shuffleWithRng(Array.from({ length: boxCols }, (_, i) => s * boxCols + i), rng);
      colOrder.push(...inner);
    }

    const solution = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => baseGrid[rowOrder[r]][colOrder[c]])
    );

    // 빈칸 뚫기 (70대 어르신들이 기분 좋게 풀 수 있는 적절한 빈칸 수)
    // 6x6(36칸): 빈칸 16개 / 9x9(81칸): 빈칸 36개
    const blanksTarget = is6 ? 16 : 36;
    const allCoords = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        allCoords.push([r, c]);
      }
    }
    const shuffledCoords = shuffleWithRng(allCoords, rng);
    const puzzle = solution.map((row) => [...row]);

    for (let i = 0; i < blanksTarget; i++) {
      const [r, c] = shuffledCoords[i];
      puzzle[r][c] = 0;
    }

    return {
      mode,
      size,
      boxRows,
      boxCols,
      puzzle,
      solution,
      blanksTarget
    };
  }

  // 2) 한국어 가로세로 십자말풀이 퍼즐 세트 (7x7 교차 검증 완료)
  const CROSSWORD_SETS = [
    {
      id: "cw-1",
      title: "제1회 · 금수강산과 정겨운 우리 문화",
      size: 7,
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "금강산도", clue: "‘〇〇〇〇 식후경!’ 아무리 좋은 구경도 배가 불러야 흥이 난다는 속담" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "금수강산", clue: "비단에 수를 놓은 듯이 아름다운 우리나라의 산천을 이르는 말" },
        { num: 2, dir: "down",   row: 0, col: 3, answer: "도라지",   clue: "민요 타령으로도 유명하며 기관지와 목 건강에 좋은 산나물 뿌리" },
        { num: 3, dir: "across", row: 2, col: 3, answer: "지리산",   clue: "노고단과 천왕봉으로 유명한 남한 내륙의 대표적인 명산" },
        { num: 4, dir: "down",   row: 2, col: 5, answer: "산수유",   clue: "초봄에 노란 꽃망울을 터뜨리고 가을엔 빨간 열매가 열리는 나무" },
        { num: 5, dir: "across", row: 3, col: 0, answer: "산울림",   clue: "‘아니 벌써’, ‘청춘’을 부른 삼형제 그룹 이름이자 산에 울리는 메아리" },
        { num: 6, dir: "down",   row: 3, col: 1, answer: "울릉도",   clue: "독도와 가까우며 오징어와 호박엿으로 유명한 동해의 섬" },
        { num: 7, dir: "across", row: 4, col: 4, answer: "우유병",   clue: "어릴 적 집 앞 배달로 받아 마시던 고소한 하얀 음료가 담긴 병" },
        { num: 8, dir: "down",   row: 4, col: 6, answer: "병아리",   clue: "삐약삐약 울며 노란 솜털이 보송보송한 닭의 새끼" },
        { num: 9, dir: "across", row: 5, col: 1, answer: "도토리",   clue: "다람쥐가 좋아하고 묵을 쑤어 양념장에 무쳐 먹으면 별미인 열매" },
        { num: 10, dir: "across", row: 6, col: 4, answer: "보따리",  clue: "물건이나 책을 보자기에 싸서 꾸려 놓은 짐 꾸러미" }
      ]
    },
    {
      id: "cw-2",
      title: "제2회 · 어린 시절 추억과 고향 풍경",
      size: 7,
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "달고나", clue: "국자에 설탕과 소다를 녹여 별·우산 모양을 찍어 먹던 추억의 간식" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "달맞이", clue: "정월 대보름날 저녁 높은 곳에 올라 보름달을 보며 소원을 비는 풍속" },
        { num: 2, dir: "down",   row: 0, col: 2, answer: "나팔꽃", clue: "여름 아침 일찍 나팔 모양으로 활짝 피어 담장을 타고 오르는 꽃" },
        { num: 3, dir: "across", row: 2, col: 2, answer: "꽃다발", clue: "졸업식이나 축하할 자리에 정성껏 묶어 건네는 아름다운 꽃묶음" },
        { num: 4, dir: "down",   row: 2, col: 4, answer: "발자국", clue: "하얀 눈길이나 모래사장 위를 걸어가면 뒤에 남는 발의 흔적" },
        { num: 5, dir: "across", row: 3, col: 4, answer: "자전거", clue: "두 바퀴로 페달을 밟아 달리는 건강하고 친환경적인 탈것" },
        { num: 6, dir: "down",   row: 3, col: 6, answer: "거북선", clue: "충무공 이순신 장군이 왜적을 물리칠 때 활약한 자랑스러운 철갑선" },
        { num: 7, dir: "across", row: 4, col: 2, answer: "된장국", clue: "구수한 장을 풀어 두부·시래기·냉이를 넣고 끓인 어머니의 국" },
        { num: 7, dir: "down",   row: 4, col: 2, answer: "된서리", clue: "늦가을 아침에 아주 짙고 차갑게 내리는 서리" },
        { num: 8, dir: "across", row: 6, col: 0, answer: "잠자리", clue: "가을 하늘을 맴도는 고추〇〇〇! 어릴 적 채를 들고 잡으러 뛰던 곤충" }
      ]
    },
    {
      id: "cw-3",
      title: "제3회 · 오랜 벗과 반가운 모임",
      size: 7,
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "동고동락", clue: "괴로움도 함께하고 즐거움도 함께 나눈다는 오랜 벗들의 사자성어" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "동백꽃",   clue: "노래 ‘〇〇아가씨’로 친숙하며 추운 겨울에도 붉게 피어나는 꽃" },
        { num: 2, dir: "down",   row: 0, col: 2, answer: "동창회",   clue: "같은 학교를 졸업한 반가운 학창 시절 친구들이 모이는 자리" },
        { num: 3, dir: "across", row: 2, col: 2, answer: "회갑연",   clue: "예순한 살 환갑을 맞이하여 가족과 친지들이 모여 축하하던 잔치" },
        { num: 4, dir: "down",   row: 2, col: 4, answer: "연날리기", clue: "설날이나 정월에 얼레에 실을 감아 하늘 높이 연을 띄우던 전통 놀이" },
        { num: 5, dir: "across", row: 4, col: 2, answer: "미나리",   clue: "향긋한 향이 일품이며 매운탕이나 무침에 빠지지 않는 봄철 채소" },
        { num: 5, dir: "down",   row: 4, col: 2, answer: "미술관",   clue: "멋진 그림이나 서예·조각 작품들을 감상할 수 있도록 전시한 곳" },
        { num: 6, dir: "across", row: 5, col: 4, answer: "기차역",   clue: "완행열차와 무궁화호를 타려고 플랫폼에서 설레며 기다리던 장소" },
        { num: 7, dir: "across", row: 6, col: 0, answer: "사진관",   clue: "온 가족이 단정히 차려입고 가족사진이나 기념사진을 찍으러 가던 곳" }
      ]
    }
  ];

  function getCrosswordByDate(dateKey, offset = 0) {
    let sum = 0;
    const str = String(dateKey || "2026-12-02");
    for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i);
    const idx = ((sum + offset) % CROSSWORD_SETS.length + CROSSWORD_SETS.length) % CROSSWORD_SETS.length;
    return {
      index: idx,
      totalSets: CROSSWORD_SETS.length,
      puzzle: CROSSWORD_SETS[idx]
    };
  }

  return {
    generateSudoku,
    CROSSWORD_SETS,
    getCrosswordByDate
  };
})();
