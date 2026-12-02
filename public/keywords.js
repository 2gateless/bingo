// 매일 자정(한국시간 00:00)마다 하나씩 열리는 70대 벗들을 위한 추억·공감 키워드 모음

const DAILY_KEYWORDS = [
  {
    id: 1,
    category: "추억의 먹거리",
    title: "어린 시절 즐겨 먹던 간식",
    subtitle: "주머니 속 동전 몇 닢으로 행복했던 그 시절 간식을 떠올려 보세요.",
    suggestions: [
      "달고나", "찐빵", "뻥튀기", "쫀드기", "군고구마", "군밤",
      "강냉이", "엿", "식혜", "팥빙수", "붕어빵", "옥수수",
      "보리건빵", "사이다", "누룽지", "홍시", "감자떡", "꽈배기"
    ]
  },
  {
    id: 2,
    category: "추억의 가요",
    title: "학창 시절·청춘 시절 명곡과 가수",
    subtitle: "라디오와 전축에서 흘러나오던 우리 시절 애창곡이나 가수 이름을 적어 보세요.",
    suggestions: [
      "조용필", "나훈아", "남진", "송창식", "이문세", "이미자",
      "패티김", "산울림", "고래사냥", "동백아가씨", "돌아와요부산항에", "님과함께",
      "윤시내", "혜은이", "배호", "트윈폴리오", "하춘화", "김광석"
    ]
  },
  {
    id: 3,
    category: "여행 이야기",
    title: "친구들과 함께 가보고 싶은 국내 여행지",
    subtitle: "마음 맞는 벗들과 훌쩍 떠나고 싶은 대한민국 명소를 골라 보세요.",
    suggestions: [
      "제주도", "경주", "설악산", "부산해운대", "강릉경포대", "전주한옥마을",
      "통영", "여수", "남해", "울릉도", "지리산", "단양팔경",
      "안동하회마을", "속초", "춘천", "순천만", "담양죽녹원", "백두산"
    ]
  },
  {
    id: 4,
    category: "계절과 음식",
    title: "비 오는 날이면 생각나는 음식",
    subtitle: "창밖에 빗소리가 들릴 때 친구들과 둘러앉아 먹고 싶은 음식은 무엇인가요?",
    suggestions: [
      "해물파전", "막걸리", "칼국수", "수제비", "빈대떡", "김치전",
      "감자전", "두부김치", "김치찌개", "잔치국수", "어묵탕", "부추전",
      "짬뽕", "순대국", "육개장", "도토리묵", "동동주", "매운탕"
    ]
  },
  {
    id: 5,
    category: "골목길 추억",
    title: "해 질 녘까지 하던 어린 시절 놀이",
    subtitle: "어머니가 밥 먹으라고 부르실 때까지 골목에서 하던 놀이를 적어 보세요.",
    suggestions: [
      "구슬치기", "딱지치기", "자치기", "말뚝박기", "숨바꼭질", "팽이치기",
      "연날리기", "제기차기", "비석치기", "오징어놀이", "술래잡기", "썰매타기",
      "고무줄놀이", "다방구", "망까기", "씨름", "줄다리기", "공기놀이"
    ]
  },
  {
    id: 6,
    category: "건강과 일상",
    title: "요즘 건강을 위해 챙기는 운동과 습관",
    subtitle: "100세 시대! 친구들과 오래오래 만나기 위해 실천하는 건강 비결은?",
    suggestions: [
      "산책걷기", "등산", "스트레칭", "자전거", "수영", "탁구",
      "배드민턴", "파크골프", "게이트볼", "반신욕", "물마시기", "아침체조",
      "계단오르기", "맨발걷기", "텃밭가꾸기", "일찍자기", "소식하기", "족욕"
    ]
  },
  {
    id: 7,
    category: "추억의 다방·장소",
    title: "옛날 다방이나 만남의 장소에서 즐기던 것",
    subtitle: "약속 장소에서 친구를 기다리며 즐기던 음료나 추억거리를 떠올려 보세요.",
    suggestions: [
      "쌍화차", "모닝커피", "유자차", "생강차", "보리차", "미숫가루",
      "냉커피", "홍차", "우유", "단팥죽", "성냥갑", "공중전화",
      "만화방", "기차역", "시계탑", "극장앞", "라디오사연", "바둑"
    ]
  },
  {
    id: 8,
    category: "든든한 집밥",
    title: "언제 먹어도 맛있는 최고의 밥도둑 반찬",
    subtitle: "따끈한 흰쌀밥 한 그릇 뚝딱 비우게 만드는 최고의 반찬은?",
    suggestions: [
      "된장찌개", "고등어구이", "계란말이", "김치찌개", "제육볶음", "갈치조림",
      "간장게장", "멸치볶음", "김구이", "불고기", "청국장", "시금치나물",
      "장조림", "오징어볶음", "총각김치", "동태찌개", "두부조림", "더덕구이"
    ]
  },
  {
    id: 9,
    category: "은막의 스타",
    title: "기억에 남는 옛 영화와 영화배우",
    subtitle: "극장 간판 앞에서 설레던 시절의 명화나 배우를 적어 보세요.",
    suggestions: [
      "신성일", "엄앵란", "최무룡", "김지미", "안성기", "박중훈",
      "맨발의청춘", "미워도다시한번", "고래사냥", "서편제", "벤허", "로마의휴일",
      "바람과함께사라지다", "주말의명화", "이소룡", "찰리채플린", "알랭들롱", "오드리헵번"
    ]
  },
  {
    id: 10,
    category: "학창 시절",
    title: "학교 다닐 때 가방 속·교실 속 추억 물건",
    subtitle: "교실 풍경과 책가방 속에 늘 들어 있던 정겨운 물건들을 떠올려 보세요.",
    suggestions: [
      "양은도시락", "난로", "분필", "주판", "몽당연필", "책보자기",
      "교복모자", "실내화주머니", "출석부", "풍금", "태극기", "급훈",
      "크레파스", "만년필", "지우개", "주번완장", "보온병", "졸업앨범"
    ]
  },
  {
    id: 11,
    category: "계절의 맛",
    title: "무더운 여름이나 추운 겨울 생각나는 별미",
    subtitle: "계절이 바뀔 때마다 꼭 한 번씩 챙겨 먹어야 직성이 풀리는 별미는?",
    suggestions: [
      "삼계탕", "냉면", "콩국수", "수박", "팥죽", "떡국",
      "장어구이", "추어탕", "육개장", "굴국밥", "호박죽", "만둣국",
      "오미자차", "냉묵사발", "방어회", "전어구이", "과메기", "설렁탕"
    ]
  },
  {
    id: 12,
    category: "취미와 여가",
    title: "시간 날 때 즐기는 나의 취미 생활",
    subtitle: "여유로운 하루를 기분 좋게 채워 주는 취미를 골라 보세요.",
    suggestions: [
      "바둑", "장기", "낚시", "등산", "독서", "서예",
      "화초키우기", "사진찍기", "라디오듣기", "노래교실", "당구", "파크골프",
      "영화감상", "요리하기", "손주돌보기", "전통시장구경", "둘레길걷기", "악기연주"
    ]
  }
];

function getKstDateParts(now = new Date()) {
  // UTC+9 (한국 표준시) 기준 날짜/시각 계산
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const kst = new Date(kstMs);
  const year = kst.getUTCFullYear();
  const month = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const day = String(kst.getUTCDate()).padStart(2, "0");
  const dateKey = `${year}-${month}-${day}`;

  // 다음 자정(KST)까지 남은 초 계산
  const nextMidnightUtcMs = Date.UTC(
    kst.getUTCFullYear(),
    kst.getUTCMonth(),
    kst.getUTCDate() + 1,
    0, 0, 0, 0
  ) - 9 * 60 * 60 * 1000;
  const secondsUntilMidnight = Math.max(0, Math.floor((nextMidnightUtcMs - now.getTime()) / 1000));

  // 날짜로부터 일관된 인덱스 산출 (매일 자정 정확히 1칸씩 다음 키워드로 이동)
  const epochDays = Math.floor(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) / 86400000);
  const keywordIndex = ((epochDays % DAILY_KEYWORDS.length) + DAILY_KEYWORDS.length) % DAILY_KEYWORDS.length;

  return {
    dateKey,
    year,
    month,
    day,
    secondsUntilMidnight,
    keywordIndex,
    keyword: DAILY_KEYWORDS[keywordIndex]
  };
}

// Node 서버와 브라우저(서버 없는 체험 모드) 양쪽에서 함께 사용
if (typeof module !== "undefined" && module.exports) {
  module.exports = { DAILY_KEYWORDS, getKstDateParts };
} else if (typeof window !== "undefined") {
  window.KeywordBank = { DAILY_KEYWORDS, getKstDateParts };
}
