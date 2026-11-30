/* 이 기기(브라우저)에만 저장한다. 서버 없음.
 * 나중에 여러 사람이 함께 쓰게 되면 recs(공연)와 items(그림 종이), posters 를 서버로 옮기면 된다. */
const KEY = 'hwahyemok.busan.v1';
const defaults = {
  entered: false,
  profile: {
    nick: '', role: 'music', inst: 'piano', medium: 'brush',
    body: 'n', age: 'young', skin: 1, hair: 0, hairColor: 0, color: 0, hat: 0,   // 예전 도형 아바타의 모습 (지금은 쓰지 않는다)
    char: '06', outfit: 0,   // 3D 캐릭터 종류('01'~'07')와 옷차림(0~2)
  },
  big: false, sound: true,
  laps: 0, wishes: [],
  coins: 0,      // 버스킹 후원 코인 (가상 재화, js/busking.js)
  mk: { mode: null, layout: 'piano', root: 0, scale: 'chromatic', bend: 2, rev: 38, bright: 72, vol: 85, vib: 45 },   // 연주 설정: 자판 배열, 조, 음계, 피치 벤드 폭(반음)
  recs: [],      // 광장에 남긴 내 연주 {id, inst, len, ev:[[t, 음, 길이]], x, z}
  items: [],     // 그림 종이 {id, data, title, by, mine, state:'ground'|'bag'|'wall', x, z, rot, wall}
  posters: [],
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const s = Object.assign({}, defaults, raw);
    s.profile = Object.assign({}, defaults.profile, raw.profile || {});
    s.mk = Object.assign({}, defaults.mk, raw.mk || {});
    return s;
  } catch (e) {
    return JSON.parse(JSON.stringify(defaults));
  }
}
export const save = load();
/** 저장에 실패하면 false (그림이 많아 용량이 찼을 때 등) */
export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
}
export const MAX = { recs: 4, items: 14, wallSlots: 4, posters: 12, wishes: 20, recSec: 24, recEvents: 400 };
