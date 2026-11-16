/* 글과 배치 데이터. 가게·사람 이름은 쓰지 않는다. 도로 이름과 방면은 실제 서면교차로를 따른다. */

/** 다섯 갈래 길. a: 각도(도), 동쪽 0 · 남쪽 90 · 서쪽 180 · 북쪽 270 */
export const ROADS = [
  { a: 0, name: '서전로', to: '전포 · 문현' },
  { a: 95, name: '중앙대로', to: '부산역 · 남포' },
  { a: 180, name: '가야대로', to: '사상 · 김해' },
  { a: 230, name: '새싹로', to: '부전시장 · 초읍' },
  { a: 290, name: '중앙대로', to: '동래 · 부산시청' },
];
export const WEDGES = ROADS.map((r, i) => [r.a, i === ROADS.length - 1 ? 360 + ROADS[0].a : ROADS[i + 1].a]);

export const R = {
  plaza: 48, walk: 47.2, y: 0.3,
  towerBlock: 10.7, lapIn: 10.9, lapOut: 17.5, lantern: 13.2,
  tram: 51.2, lanes: [58, 62.5, 67], roadOut: 71, walkOut: 80,
  laneOff: [3.4, 7, 10.6],
};

/* ---------- 하루: 24분에 한 바퀴. 모든 접속자가 같은 시각을 본다 ---------- */
export const DAY_LEN = 24 * 60;
/** 순서대로 이어진다. 밤 60% · 새벽 15% · 낮 10% · 노을 15% */
export const DAY_PHASES = [
  { id: 'night', name: '밤', sec: DAY_LEN * 0.60 },
  { id: 'dawn', name: '새벽', sec: DAY_LEN * 0.15 },
  { id: 'day', name: '낮', sec: DAY_LEN * 0.10 },
  { id: 'sunset', name: '노을', sec: DAY_LEN * 0.15 },
];

/* ---------- 악기 ---------- */
/** lo~hi: 낼 수 있는 음의 범위(MIDI 번호, 60 = 가온 도). 그 안의 반음은 하나도 빠짐없이 낼 수 있다.
 *  hold: 누르고 있는 동안 소리가 이어지는 악기. ui: keys(건반형) · chords(건반 + 코드) · pads(타악) */
export const INSTRUMENTS = [
  { id: 'piano', name: '피아노', icon: '🎹', group: '건반', lo: 36, hi: 96, base: 60, ui: 'keys', gear: 'keys', color: 0x58e6ff },
  { id: 'epiano', name: '일렉 피아노', icon: '🎹', group: '건반', lo: 36, hi: 84, base: 60, ui: 'keys', gear: 'keys', color: 0x8fd0ff },
  { id: 'organ', name: '오르간', icon: '🎹', group: '건반', lo: 36, hi: 84, base: 60, ui: 'keys', gear: 'keys', hold: true, color: 0xb78cff },
  { id: 'synth', name: '신시사이저', icon: '🎛️', group: '건반', lo: 36, hi: 96, base: 60, ui: 'keys', gear: 'keys', hold: true, color: 0xff5fa8 },
  { id: 'pad', name: '신스 패드', icon: '🌫️', group: '건반', lo: 36, hi: 84, base: 48, ui: 'keys', gear: 'keys', hold: true, color: 0x9a8cff },
  { id: 'aguitar', name: '통기타', icon: '🎸', group: '현악', lo: 40, hi: 76, base: 52, ui: 'chords', gear: 'guitar', color: 0xffc46a },
  { id: 'eguitar', name: '일렉 기타', icon: '🎸', group: '현악', lo: 40, hi: 88, base: 52, ui: 'chords', gear: 'guitar', color: 0xff7a4a },
  { id: 'bass', name: '베이스', icon: '🎸', group: '현악', lo: 28, hi: 55, base: 36, ui: 'keys', gear: 'guitar', color: 0xd98a4a },
  { id: 'violin', name: '바이올린', icon: '🎻', group: '현악', lo: 55, hi: 100, base: 60, ui: 'keys', gear: 'guitar', hold: true, mono: true, color: 0xe0a070 },
  { id: 'cello', name: '첼로', icon: '🎻', group: '현악', lo: 36, hi: 76, base: 48, ui: 'keys', gear: 'guitar', hold: true, mono: true, color: 0xb9743e },
  { id: 'gayageum', name: '가야금', icon: '🎼', group: '현악', lo: 43, hi: 79, base: 55, ui: 'keys', gear: 'guitar', color: 0xf2d58a },
  { id: 'flute', name: '플루트', icon: '🎶', group: '관악', lo: 60, hi: 96, base: 72, ui: 'keys', gear: 'wind', hold: true, mono: true, color: 0xcfeeff },
  { id: 'daegeum', name: '대금', icon: '🎋', group: '관악', lo: 58, hi: 89, base: 60, ui: 'keys', gear: 'wind', hold: true, mono: true, color: 0xcfe8a0 },
  { id: 'trumpet', name: '트럼펫', icon: '🎺', group: '관악', lo: 54, hi: 82, base: 60, ui: 'keys', gear: 'wind', hold: true, mono: true, color: 0xffd23f },
  { id: 'sax', name: '색소폰', icon: '🎷', group: '관악', lo: 49, hi: 81, base: 60, ui: 'keys', gear: 'wind', hold: true, mono: true, color: 0xe9b44c },
  { id: 'marimba', name: '마림바', icon: '🔔', group: '타악', lo: 45, hi: 96, base: 60, ui: 'keys', gear: 'stick', color: 0xd9a06a },
  { id: 'musicbox', name: '오르골', icon: '🎁', group: '타악', lo: 60, hi: 96, base: 72, ui: 'keys', gear: 'keys', color: 0xffc9e0 },
  { id: 'drums', name: '드럼 세트', icon: '🥁', group: '타악', ui: 'pads', gear: 'stick', color: 0xff5f5f,
    pads: ['킥', '스네어', '림', '박수', '하이햇', '열린 햇', '탐 높게', '탐 중간', '탐 낮게', '크래시', '라이드', '카우벨'] },
  { id: 'janggu', name: '장구', icon: '🥁', group: '타악', ui: 'pads', gear: 'stick', color: 0xff8a5a,
    pads: ['덩', '쿵', '덕', '기덕', '더러러러'] },
];
export const instOf = (id) => INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];

/* ---------- 그림 재료 ---------- */
export const MEDIA = [
  { id: 'pencil', name: '연필 드로잉', icon: '✏️', desc: '가늘고 사각거리는 선', gear: 'brush' },
  { id: 'pen', name: '펜 · 잉크', icon: '🖋️', desc: '또렷하고 매끈한 선', gear: 'brush' },
  { id: 'brush', name: '붓 · 수채', icon: '🖌️', desc: '번지고 겹쳐지는 물감', gear: 'brush' },
  { id: 'marker', name: '마커', icon: '🖍️', desc: '납작하고 진한 색면', gear: 'brush' },
  { id: 'crayon', name: '파스텔 · 크레용', icon: '🖍️', desc: '거칠게 묻어나는 질감', gear: 'brush' },
  { id: 'spray', name: '스프레이', icon: '💨', desc: '흩뿌려 쌓는 색', gear: 'spray' },
];
export const mediumOf = (id) => MEDIA.find((m) => m.id === id) || MEDIA[2];

/* ---------- 모습 ---------- */
export const SKINS = [0xfbe3cf, 0xf3cfae, 0xe0b088, 0xc68e63, 0x99643f, 0x66422b];
export const HAIR_COLORS = [0x1c1d22, 0x4a2f20, 0x8a5a2e, 0xd9b36a, 0xb9bcc4, 0xf3f1ec, 0xd6402f, 0x3a6fd6, 0xe86aa8];
export const HAIRS = ['짧은 머리', '단발', '긴 머리', '묶은 머리', '곱슬', '올림머리', '민머리'];
export const BODIES = [{ id: 'n', name: '기본형' }, { id: 'f', name: '치마형' }, { id: 'm', name: '어깨형' }];
export const AGES = [{ id: 'child', name: '어린이' }, { id: 'young', name: '청년' }, { id: 'middle', name: '중년' }, { id: 'senior', name: '어르신' }];
export const COLORS = [0xff4f6d, 0x2b7fd6, 0x35c08a, 0xffb02e, 0x232a4d, 0xf5efe0, 0xb78cff, 0x15171d, 0x8a5a3c, 0x6fd6e0];
export const HATS = ['없음', '야구모자', '비니', '베레모'];
/* 주인공으로 고를 수 있는 3D 캐릭터 (assets/people/01~07) 와 옷차림 (people.js 의 VARIANTS 순서) */
export const CHARACTERS = [
  { id: '01', name: '베이지 패딩' }, { id: '02', name: '남색 재킷' }, { id: '03', name: '정장 코트' }, { id: '04', name: '자주 패딩' },
  { id: '05', name: '올리브 재킷' }, { id: '06', name: '노란 재킷' }, { id: '07', name: '초록 재킷' },
];
export const OUTFITS = [{ id: 0, name: '원래 옷' }, { id: 1, name: '다른 옷 1' }, { id: 2, name: '다른 옷 2' }];

/** 관객의 한마디 (부산말). 발표 전 부산 화자 검토를 권한다 */
export const CHEERS = ['살아있네!', '억수로 좋네', '한 곡 더!', '욕봤다!', '와, 직이네', '단디 하네', '마, 이기 음악이지'];

/** 실제 역사 (사실). 출처를 화면에 같이 적는다 */
export const FACTS = [
  { t: '부산탑은 부산의 직할시 승격을 기념해 서면로터리 한가운데 세워졌습니다. 1962년 12월에 착공해 1963년 12월 14일에 제막했습니다. 원래 이름은 ‘국가 재건비’였고 ‘부산 재건의 탑’으로 더 알려졌습니다.', s: '부산역사문화대전 「서면 로터리 부산탑」' },
  { t: '높이 23m, 둘레 24m의 아치형 탑입니다. ‘부산’의 ‘부’ 자를 본뜬 모양이고, 위쪽에는 오륙도를, 가운데에는 자유의 횃불을 든 남녀 동상을 두었습니다. 조각가 박칠성의 작품입니다.', s: '부산역사문화대전' },
  { t: '1968년까지는 아치 아래로 전차가 지나다녔습니다.', s: '부산역사문화대전' },
  { t: '1981년, 지하철 1호선 공사로 탑신이 철거되었고 로터리는 교차로가 되었습니다. 남녀 동상은 부산박물관 야외 전시장으로 옮겨졌습니다.', s: '부산역사문화대전' },
];
export const IF_STORY = [
  '여기는 서면교차로 자리에 다시 놓아 본 상상의 광장입니다.',
  '찻길은 광장을 빙 둘러 돌아 나가고, 한가운데는 사람에게 돌려주었습니다.',
  '탑은 옛 사진과 기록을 바탕으로 새롭게 그렸습니다.',
  '이 넓은 바닥은 부산의 인디 아티스트를 위한 무대입니다. 연주하고 그리면 광장이 그만큼 달라집니다.',
];

export const POSTER_KINDS = ['공연', '전시', '모임', '구합니다'];
export const POSTER_COLORS = ['#ff4f6d', '#2bd4ff', '#ffd23f', '#8cff7a', '#b78cff', '#ffffff'];
export const POSTER_DEFAULTS = [
  { kind: '구합니다', title: '이 자리의 주인', line: '첫 포스터를 붙여 주세요', color: '#ffd23f' },
  { kind: '공연', title: '연주를 남기는 자리', line: '가상 게시판 · 실제 공연 아님', color: '#2bd4ff' },
  { kind: '전시', title: '광장이 미술관', line: '그리면 종이가 남습니다', color: '#ff4f6d' },
  { kind: '모임', title: '탑 주변을 걸어보기', line: '가상 게시판 · 실제 모임 아님', color: '#8cff7a' },
];

export function allText() {
  return [
    ROADS.map((r) => r.name + r.to).join(''), POSTER_KINDS.join(''), POSTER_DEFAULTS.map((p) => p.title + p.line).join(''),
    CHEERS.join(''), INSTRUMENTS.map((i) => i.name).join(''), MEDIA.map((m) => m.name).join(''),
    '서면역부산탑포토존전차타는곳자유벽게시기둥로터리광장순환지금연주중예시작품오늘의그림거리의화가알림판소식공연전시축제연결예정무제 0123456789.·↔↑:년월일BUSAN',
  ].join('');
}
