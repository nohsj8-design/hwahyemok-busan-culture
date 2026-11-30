import { deg } from '../../util.js';
import { R, ROADS } from './geo.js';

/* 서면 광장의 시민 배치 (예전 js/citizens.js 안에 있던 것). 엔진의 makeCrowd 가 이 layout 을 받아 움직인다. */

/* 거리 연주자 셋 (공연 자리 순서대로) */
const PLAYERS = [
  { type: '05', variant: 0, gear: 'guitar' },
  { type: '07', variant: 2, gear: 'keys' },
  { type: '02', variant: 1, gear: 'guitar' },
];
/* 걸어 다니는 18명. zone: plaza(광장 전체) · tower(탑 앞에서 구경) · stroll(탑 화단 둘레 산책) · street(길 건너 인도, road 는 ROADS 번호) */
const WALKERS = [
  { type: '01', variant: 0, zone: 'plaza' }, { type: '01', variant: 1, zone: 'plaza' }, { type: '01', variant: 2, zone: 'plaza' },
  { type: '02', variant: 0, zone: 'plaza' }, { type: '05', variant: 1, zone: 'plaza' }, { type: '05', variant: 2, zone: 'plaza' },
  { type: '06', variant: 1, zone: 'plaza' }, { type: '06', variant: 2, zone: 'plaza' },
  { type: '06', variant: 0, zone: 'tower' }, { type: '07', variant: 1, zone: 'tower' },
  { type: '04', variant: 0, zone: 'stroll', slow: true }, { type: '04', variant: 1, zone: 'stroll', slow: true }, { type: '04', variant: 2, zone: 'plaza', slow: true },
  { type: '03', variant: 0, zone: 'street', road: 1, side: 1 }, { type: '03', variant: 1, zone: 'street', road: 4, side: -1 }, { type: '03', variant: 2, zone: 'street', road: 2, side: 1 },
  { type: '07', variant: 0, zone: 'street', road: 0, side: -1 }, { type: '02', variant: 2, zone: 'street', road: 3, side: 1 },
];
const ENTRANCE = deg(137.5);     // 서면역 출구 쪽. 탑이 정면으로 보이는 방향
const STREET_Y = 0.29;

export const CROWD = {
  walkers: WALKERS, players: PLAYERS, y: R.y,
  yOf: (w) => (w.zone === 'street' ? STREET_Y : R.y),
  pick(w, ring, rand) {
    if (w.zone === 'tower') return ring(15.5, 24, ENTRANCE - 0.85, ENTRANCE + 0.85);
    if (w.zone === 'stroll') return ring(12.6, 21);
    if (w.zone === 'street') {
      const a = deg(ROADS[w.road].a), r = 90 + rand() * 116, off = w.side * (14.2 + rand() * 2.6);
      return { x: Math.cos(a) * r - Math.sin(a) * off, z: Math.sin(a) * r + Math.cos(a) * off };
    }
    return ring(13, 44);
  },
  gathers: (w) => w.zone !== 'street',
  pauseFace: (w) => (w.zone === 'tower' ? Math.atan2(-w.x, -w.z) : null),      // 멈춰 서면 탑을 올려다본다
  arrive(w) {
    if (w.zone === 'tower') return { pause: 5 + Math.random() * 9, mode: 'lookup' };
    return { pause: w.zone === 'street' ? Math.random() * 2 : 1 + Math.random() * 5 };
  },
  keep(w) { if (w.zone !== 'street') { const rr = Math.hypot(w.x, w.z); if (rr < 11.6) { w.x *= 11.6 / rr; w.z *= 11.6 / rr; } } },   // 탑 화단은 돌아서 간다
};
