/* 글과 배치 데이터. 가게·사람 이름은 쓰지 않는다. 도로 이름과 방면은 실제 서면교차로를 따른다. */

/* ---------- 하루: 24분에 한 바퀴. 모든 접속자가 같은 시각을 본다 ---------- */
export const DAY_LEN = 24 * 60;
/** 순서대로 이어진다. 밤 60% · 새벽 15% · 낮 10% · 노을 15% */
export const DAY_PHASES = [
  { id: 'night', name: '밤', sec: DAY_LEN * 0.60 },
  { id: 'dawn', name: '새벽', sec: DAY_LEN * 0.15 },
  { id: 'day', name: '낮', sec: DAY_LEN * 0.10 },
  { id: 'sunset', name: '노을', sec: DAY_LEN * 0.15 },
];

/* ---------- 악기 ----------
 * 여덟 가지. 모두 같은 자판 A S D F G H J K = 도 레 미 파 솔 라 시 도 를 쓰고, 연주판 그림만 다르다.
 * base: 그 악기가 가장 듣기 좋은 한 옥타브의 첫 '도'(MIDI 번호, 60 = 가온 도). 옥타브·조 바꾸기는 없다.
 * hold: 누르고 있는 동안 소리가 이어지는 악기. pads: 계이름 대신 소리 이름이 붙는 타악기 (A~K 여덟 칸).
 * gear: 아바타가 드는 모습 (js/hero.js) */
export const INSTRUMENTS = [
  { id: 'aguitar', name: '통기타', icon: '🎸', base: 48, gear: 'guitar', color: 0xd9a25a },
  { id: 'piano', name: '피아노', icon: '🎹', base: 60, gear: 'keys', color: 0x5a8fd0 },
  { id: 'gayageum', name: '가야금', icon: '🎼', base: 60, gear: 'gayageum', color: 0xc9a24a },
  { id: 'daegeum', name: '대금', icon: '🎋', base: 72, gear: 'flute', hold: true, color: 0x7fa65a },
  { id: 'violin', name: '바이올린', icon: '🎻', base: 72, gear: 'violin', hold: true, color: 0xb9663e },
  { id: 'marimba', name: '마림바', icon: '🎶', base: 72, gear: 'marimba', color: 0xc07a48 },
  { id: 'janggu', name: '장구', icon: '🥁', gear: 'janggu', color: 0xd0503c,
    pads: ['덩', '쿵', '덕', '기덕', '더러러러', '작은 쿵', '작은 덕', '작은 덩'] },
];
INSTRUMENTS.forEach((i) => { if (i.base != null) { i.lo = i.base; i.hi = i.base + 12; } });
/** 목록에 없는 악기(예전 저장값)는 통기타로 연다 */
export const instOf = (id) => INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];

/* ---------- 그림 재료 (미술인이 주로 쓰는 것. 화실에서는 지우개까지 넷을 다 쓴다) ---------- */
export const MEDIA = [
  { id: 'pencil', name: '연필', icon: '✏️', desc: '가늘고 사각거리는 선', gear: 'brush' },
  { id: 'brush', name: '붓', icon: '🖌️', desc: '번지고 겹쳐지는 물감', gear: 'brush' },
  { id: 'crayon', name: '크레파스', icon: '🖍️', desc: '거칠게 묻어나는 색', gear: 'brush' },
];
export const mediumOf = (id) => MEDIA.find((m) => m.id === id) || MEDIA[1];

/* ---------- 모습 ---------- */
export const SKINS = [0xfbe3cf, 0xf3cfae, 0xe0b088, 0xc68e63, 0x99643f, 0x66422b];
export const HAIR_COLORS = [0x1c1d22, 0x4a2f20, 0x8a5a2e, 0xd9b36a, 0xb9bcc4, 0xf3f1ec, 0xd6402f, 0x3a6fd6, 0xe86aa8];
export const HAIRS = ['짧은 머리', '단발', '긴 머리', '묶은 머리', '곱슬', '올림머리', '민머리'];
export const BODIES = [{ id: 'n', name: '기본형' }, { id: 'f', name: '치마형' }, { id: 'm', name: '어깨형' }];
export const AGES = [{ id: 'child', name: '어린이' }, { id: 'young', name: '청년' }, { id: 'middle', name: '중년' }, { id: 'senior', name: '어르신' }];
export const COLORS = [0xff4f6d, 0x2b7fd6, 0x35c08a, 0xffb02e, 0x232a4d, 0xf5efe0, 0xb78cff, 0x15171d, 0x8a5a3c, 0x6fd6e0];
export const HATS = ['없음', '야구모자', '비니', '베레모'];
/* 주인공으로 고를 수 있는 3D 캐릭터 (assets/people/01~07) 와 옷차림 (people.js 의 VARIANTS 순서) */
/* 입장할 때 성별 → 나이 → 외모 순서로 고른다 (2026-12-01). g: f 여성 · m 남성, age: young 청년 · mid 중장년 · senior 어르신 */
export const CHARACTERS = [
  { id: '01', name: '베이지 패딩', g: 'f', age: 'young' }, { id: '02', name: '남색 재킷', g: 'm', age: 'young' }, { id: '03', name: '정장 코트', g: 'm', age: 'mid' }, { id: '04', name: '자주 패딩', g: 'f', age: 'senior' },
  { id: '05', name: '올리브 재킷', g: 'm', age: 'young' }, { id: '06', name: '노란 재킷', g: 'f', age: 'young' }, { id: '07', name: '초록 재킷', g: 'm', age: 'mid' },
];
export const GENDERS = [{ id: 'f', name: '여성' }, { id: 'm', name: '남성' }];
export const AGE_BANDS = [{ id: 'young', name: '청년' }, { id: 'mid', name: '중장년' }, { id: 'senior', name: '어르신' }];
export const OUTFITS = [{ id: 0, name: '원래 옷' }, { id: 1, name: '다른 옷 1' }, { id: 2, name: '다른 옷 2' }];

/** 관객의 한마디 (부산말). 발표 전 부산 화자 검토를 권한다 */
export const CHEERS = ['살아있네!', '억수로 좋네', '한 곡 더!', '욕봤다!', '와, 직이네', '단디 하네', '마, 이기 음악이지'];

export const POSTER_KINDS = ['공연', '전시', '모임', '구합니다'];
export const POSTER_COLORS = ['#ff4f6d', '#2bd4ff', '#ffd23f', '#8cff7a', '#b78cff', '#ffffff'];
export const POSTER_DEFAULTS = [
  { kind: '구합니다', title: '이 자리의 주인', line: '첫 포스터를 붙여 주세요', color: '#ffd23f' },
  { kind: '공연', title: '연주를 남기는 자리', line: '가상 게시판 · 실제 공연 아님', color: '#2bd4ff' },
  { kind: '전시', title: '광장이 미술관', line: '그리면 종이가 남습니다', color: '#ff4f6d' },
  { kind: '모임', title: '탑 주변을 걸어보기', line: '가상 게시판 · 실제 모임 아님', color: '#8cff7a' },
];

export function allText(extra = '') {
  return [
    extra, POSTER_KINDS.join(''), POSTER_DEFAULTS.map((p) => p.title + p.line).join(''),
    CHEERS.join(''), INSTRUMENTS.map((i) => i.name).join(''), MEDIA.map((m) => m.name).join(''),
    '서면역부산탑포토존전차타는곳자유벽게시기둥로터리광장순환지금연주중예시작품오늘의그림거리의화가알림판소식공연전시축제연결예정무제 0123456789.·↔↑:년월일BUSAN',
  ].join('');
}
