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

  // 2) 연륜과 교양을 살린 한국어 가로세로 십자말풀이 5세트 (7x7 교차 검증 완료)
  const CROSSWORD_SETS = [
    {
      id: "cw-1",
      title: "제1회 · 고사성어와 역사의 숨결",
      size: 7,
      distractors: ["풍", "월", "국", "화", "도", "명", "학", "천"],
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "와신상담", clue: "오왕 부차와 월왕 구천의 고사에서 유래하여, 목표를 이루기 위해 온갖 고난을 참고 견딤" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "와룡선생", clue: "삼국지에서 유비가 삼고초려로 모셔 온 제갈량의 별호" },
        { num: 2, dir: "down",   row: 0, col: 3, answer: "담수어",   clue: "바다가 아닌 강이나 호수 등 민물에 서식하는 물고기" },
        { num: 3, dir: "across", row: 2, col: 3, answer: "어부지리", clue: "도요새와 조개가 다투는 사이 제삼자가 뜻밖의 이득을 챙김" },
        { num: 4, dir: "down",   row: 2, col: 5, answer: "지록위마", clue: "진나라 조고가 사슴을 말이라 우긴 데서, 윗사람을 농락하고 시비를 뒤바꿈" },
        { num: 5, dir: "across", row: 3, col: 0, answer: "생거진천", clue: "살아서는 충북 진천이 살기 좋고 죽어서는 용인이 좋다는 옛말의 앞 네 글자" },
        { num: 6, dir: "down",   row: 3, col: 1, answer: "거안사위", clue: "편안할 때일수록 다가올 위태로움을 미리 생각하고 대비함(춘추좌씨전)" },
        { num: 7, dir: "across", row: 4, col: 4, answer: "경위서",   clue: "어떤 일의 전말이나 잘못된 까닭을 자세히 적어 올리는 문서" },
        { num: 8, dir: "across", row: 5, col: 1, answer: "사군자",   clue: "매화·난초·국화·대나무 등 선비의 고결한 절개를 상징하는 네 식물" },
        { num: 9, dir: "across", row: 5, col: 5, answer: "마패",     clue: "암행어사가 역말을 징발하고 신분을 증명할 때 꺼내 보이던 구리 패" },
        { num: 10, dir: "across", row: 6, col: 0, answer: "분위기",  clue: "어느 자리나 장면이 저절로 풍기는 특유의 느낌이나 기분" }
      ]
    },
    {
      id: "cw-2",
      title: "제2회 · 한국사와 문화유산",
      size: 7,
      distractors: ["신", "라", "고", "려", "세", "종", "충", "성"],
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "훈민정음",   clue: "1443년 세종대왕이 창제하고 1446년에 반포한 우리 글자의 본래 이름" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "훈요십조",   clue: "고려 태조가 후대 왕들에게 국가 통치의 지침으로 남긴 열 가지 유훈" },
        { num: 2, dir: "down",   row: 0, col: 2, answer: "정약용",     clue: "‘목민심서’를 저술하고 수원 화성 축성에 거중기를 고안한 실학자" },
        { num: 3, dir: "across", row: 2, col: 2, answer: "용비어천가", clue: "조선 건국의 정당성을 노래하며 한글로 지은 최초의 악장" },
        { num: 4, dir: "down",   row: 2, col: 5, answer: "천마총",     clue: "경주 대릉원에서 하늘을 나는 말 그림이 출토되어 이름 붙은 신라 고분" },
        { num: 5, dir: "across", row: 3, col: 0, answer: "조광조",     clue: "중종 때 현량과 실시 등 개혁을 펼치다 기묘사화로 화를 입은 사림파 학자" },
        { num: 6, dir: "down",   row: 3, col: 1, answer: "광화문",     clue: "조선의 법궁인 경복궁의 정문" },
        { num: 7, dir: "across", row: 3, col: 5, answer: "마한",       clue: "삼한 중 경기·충청·전라 지역에 자리 잡아 54개 소국을 이룬 고대 연맹체" },
        { num: 8, dir: "across", row: 5, col: 1, answer: "문무대왕",   clue: "삼국 통일을 완수하고 동해의 수중릉에 묻힌 신라의 왕" },
        { num: 9, dir: "down",   row: 5, col: 4, answer: "왕건",       clue: "후삼국을 통일하고 고려를 세운 태조의 이름" },
        { num: 10, dir: "across", row: 6, col: 4, answer: "건국절",    clue: "나라를 세운 것을 기념하는 날" }
      ]
    },
    {
      id: "cw-3",
      title: "제3회 · 문학과 깊은 우정",
      size: 7,
      distractors: ["시", "인", "향", "수", "춘", "몽", "필", "묵"],
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "진달래꽃", clue: "‘나 보기가 역겨워 가실 때에는…’으로 시작하는 김소월의 대표 시" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "진퇴양난", clue: "나아갈 수도 물러설 수도 없는 막다른 궁지에 빠진 처지" },
        { num: 2, dir: "down",   row: 0, col: 3, answer: "꽃샘추위", clue: "이른 봄 꽃이 필 무렵 시샘하듯 갑자기 찾아오는 반짝 추위" },
        { num: 3, dir: "across", row: 2, col: 3, answer: "추사체",   clue: "조선 후기 김정희가 창안한 독창적이고 강렬한 서예 필체" },
        { num: 4, dir: "down",   row: 2, col: 5, answer: "체호프",   clue: "‘갈매기’, ‘벚꽃 동산’을 쓴 러시아의 단편소설 거장" },
        { num: 5, dir: "across", row: 3, col: 0, answer: "난초",     clue: "그윽한 향기와 기품으로 예로부터 선비들이 사랑한 사군자 중 하나" },
        { num: 6, dir: "down",   row: 3, col: 1, answer: "초가삼간", clue: "방과 부엌을 합쳐 겨우 세 칸 남짓 되는 소박한 옛집" },
        { num: 7, dir: "across", row: 5, col: 1, answer: "삼고초려", clue: "훌륭한 인재를 모시기 위해 정성을 다해 세 번 찾아간 데서 유래한 성어" },
        { num: 8, dir: "across", row: 6, col: 1, answer: "간담상조", clue: "간과 쓸개를 내보일 만큼 속마음을 터놓고 사귀는 깊은 우정" }
      ]
    },
    {
      id: "cw-4",
      title: "제4회 · 순우리말과 삶의 지혜",
      size: 7,
      distractors: ["윤", "슬", "가", "람", "도", "원", "풍", "류"],
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "시나브로", clue: "모르는 사이에 조금씩 조금씩이라는 뜻의 아름다운 순우리말" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "시절인연", clue: "모든 만남과 일에는 저마다 알맞은 때가 있다는 불교 유래의 말" },
        { num: 2, dir: "down",   row: 0, col: 3, answer: "로렐라이", clue: "라인강 절벽 위에서 노래로 뱃사람을 홀렸다는 독일 전설의 언덕" },
        { num: 3, dir: "across", row: 2, col: 0, answer: "인왕산",   clue: "겸재 정선의 진경산수화 ‘〇〇제색도’의 배경이 된 서울의 명산" },
        { num: 4, dir: "across", row: 3, col: 0, answer: "연리지",   clue: "뿌리가 다른 두 나무의 가지가 엉켜 하나로 자라 깊은 정을 상징하는 나무" },
        { num: 5, dir: "down",   row: 3, col: 2, answer: "지천명",   clue: "공자가 쉰 살에 하늘의 뜻을 알았다고 한 데서, 나이 50세를 이르는 말" },
        { num: 6, dir: "across", row: 3, col: 3, answer: "이심전심", clue: "말로 드러내지 않아도 마음과 마음이 서로 통함" },
        { num: 7, dir: "down",   row: 3, col: 6, answer: "심청전",   clue: "눈먼 아버지를 위해 인당수에 몸을 던진 효녀를 그린 고전소설" },
        { num: 8, dir: "across", row: 5, col: 2, answer: "명경지수", clue: "맑은 거울과 고요한 물처럼 아무 사심 없이 깨끗한 마음 상태" },
        { num: 9, dir: "down",   row: 5, col: 5, answer: "수필",     clue: "형식에 얽매이지 않고 삶의 단상을 잔잔히 풀어내는 문학 갈래" }
      ]
    },
    {
      id: "cw-5",
      title: "제5회 · 동서양 교양과 인생의 멋",
      size: 7,
      distractors: ["산", "수", "춘", "추", "문", "무", "인", "의"],
      words: [
        { num: 1, dir: "across", row: 0, col: 0, answer: "백년하청", clue: "황하의 흐린 물이 맑아지길 백 년 기다린다는 뜻으로, 아무리 기다려도 이루기 어려운 일" },
        { num: 1, dir: "down",   row: 0, col: 0, answer: "백두대간", clue: "백두산에서 금강·설악·태백을 거쳐 지리산에 이르는 한반도의 큰 산줄기" },
        { num: 2, dir: "down",   row: 0, col: 3, answer: "청출어람", clue: "쪽에서 뽑은 푸른빛이 쪽보다 더 푸르다는 뜻으로, 제자가 스승보다 나음" },
        { num: 3, dir: "across", row: 2, col: 3, answer: "어린왕자", clue: "‘가장 중요한 것은 눈에 보이지 않아’로 유명한 생텍쥐페리의 명작" },
        { num: 4, dir: "down",   row: 2, col: 5, answer: "왕희지",   clue: "‘난정서’를 남기며 서성(書聖)으로 추앙받는 중국 동진 시대의 명필" },
        { num: 5, dir: "across", row: 3, col: 0, answer: "간척지",   clue: "바다나 호수를 둑으로 막고 물을 빼내어 새로 일군 땅" },
        { num: 6, dir: "down",   row: 3, col: 2, answer: "지행합일", clue: "아는 것과 실천하는 것이 하나로 일치해야 한다는 왕양명의 철학 사상" },
        { num: 7, dir: "across", row: 5, col: 2, answer: "합종연횡", clue: "중국 전국시대 여섯 나라가 남북으로 연합하거나 동서로 화친하던 외교 책략" },
        { num: 8, dir: "across", row: 6, col: 0, answer: "천재일우", clue: "천 년에 한 번 만날까 말까 한 아주 드물고 귀한 기회" }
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
