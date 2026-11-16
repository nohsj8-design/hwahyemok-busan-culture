import * as THREE from 'three';
import { TAU, deg, angDiff } from './util.js?v=8e1289266ede';
import { R, ROADS } from './data.js?v=8e1289266ede';
import { makePerson, makeKeyboard, SIZE } from './people.js?v=8e1289266ede';

/**
 * 광장과 거리의 시민 21명 (접속자가 아니라 풍경).
 * 3D 캐릭터 일곱 종류를 세 가지 모습(원본, 옷 색·소품을 바꾼 둘)으로 한 번씩 쓴다.
 * js/avatar.js 의 예전 makeCrowd 와 쓰는 법이 같다.
 */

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

export function makeCrowd(scene, rand, stages, obstacles) {
  const list = [];
  const clear = (x, z) => !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.2);
  const ring = (r0, r1, a0 = 0, a1 = TAU) => {
    for (let k = 0; k < 20; k++) {
      const a = a0 + rand() * (a1 - a0), r = r0 + rand() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clear(x, z)) return { x, z };
    }
    return { x: Math.cos(a0) * r1, z: Math.sin(a0) * r1 };
  };
  const pick = (w) => {
    if (w.zone === 'tower') return ring(15.5, 24, ENTRANCE - 0.85, ENTRANCE + 0.85);
    if (w.zone === 'stroll') return ring(12.6, 21);
    if (w.zone === 'street') {
      const a = deg(ROADS[w.road].a), r = 90 + rand() * 116, off = w.side * (14.2 + rand() * 2.6);
      return { x: Math.cos(a) * r - Math.sin(a) * off, z: Math.sin(a) * r + Math.cos(a) * off };
    }
    return ring(13, 44);
  };

  for (const def of WALKERS) {
    const av = makePerson({ ...def, blob: true });      // 시민의 그림자는 발밑 둥근 그림자
    const w = { av, ...def, x: 0, z: 0, y: def.zone === 'street' ? STREET_Y : R.y, mode: 'walk', waveCd: 0, clapT: rand() * 3, face: rand() * TAU };
    Object.assign(w, pick(w));
    w.goal = pick(w);
    w.speed = (def.slow ? 0.72 : 1.15) + rand() * (def.slow ? 0.2 : 0.45);
    w.pause = rand() * 5;
    av.group.position.set(w.x, w.y, w.z);
    av.group.rotation.y = w.face;
    scene.add(av.group);
    list.push(w);
  }
  const players = stages.map((s, i) => {
    const def = PLAYERS[i % PLAYERS.length], av = makePerson({ ...def, blob: true }), ry = Math.atan2(-s.x, -s.z);
    av.group.position.set(s.x, R.y + 0.05, s.z);
    av.group.rotation.y = ry;
    av.setMode('play');
    scene.add(av.group);
    if (def.gear === 'keys') {
      const kb = makeKeyboard();
      kb.scale.setScalar(SIZE);
      kb.position.set(s.x + Math.sin(ry) * 0.46 * SIZE, R.y + 0.05, s.z + Math.cos(ry) * 0.46 * SIZE);
      kb.rotation.y = ry;
      scene.add(kb);
    }
    return { av, type: def.type, variant: def.variant };
  });

  const plaza = list.filter((w) => w.zone !== 'street');
  let attract = null;
  return {
    list, players,
    /** 주인공과 똑같은 모습(같은 캐릭터·같은 옷차림)의 시민은 숨긴다. 시민 21명이 7종 × 3가지를 한 번씩 다 써서 꼭 한 명이 겹친다 */
    hideLike(type, variant) {
      for (const w of [...list, ...players]) {
        w.hidden = w.type === type && (w.variant || 0) === (variant || 0);
        w.av.group.visible = !w.hidden;
      }
    },
    setAttraction(pos) {
      if (!pos) { if (attract) { attract = null; for (const w of plaza) if (w.mode !== 'walk') { w.mode = 'walk'; w.goal = pick(w); w.av.setMode(null); } } return; }
      if (attract && Math.hypot(attract.x - pos.x, attract.z - pos.z) < 2) return;
      attract = { x: pos.x, z: pos.z };
      for (const w of plaza) if (w.mode !== 'walk') { w.mode = 'walk'; w.av.setMode(null); }
      const near = plaza.slice().sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z)).slice(0, 7);
      near.forEach((w, i) => {
        const u = (i / 7) * TAU + 0.4, rr = 4.2 + (i % 2) * 1.3;
        w.mode = 'go'; w.goal = { x: pos.x + Math.cos(u) * rr, z: pos.z + Math.sin(u) * rr }; w.pause = 0;
      });
    },
    audience() { return list.filter((w) => w.mode === 'watch' && !w.hidden); },
    update(dt, beatPhase) {
      for (const w of list) {
        w.waveCd = Math.max(0, w.waveCd - dt);
        let moving = false, want = w.face;
        if (w.mode === 'watch') {
          want = Math.atan2(attract.x - w.x, attract.z - w.z);
          w.clapT -= dt;
          if (w.clapT <= 0) { w.clapT = 3 + Math.random() * 5; w.av.play('clap', 1.6); }
        } else if (w.pause > 0) {
          w.pause -= dt;
          if (w.zone === 'tower' && w.mode === 'walk') want = Math.atan2(-w.x, -w.z);      // 멈춰 서면 탑을 올려다본다
          if (w.pause <= 0) w.av.setMode(null);
        } else if (!w.av.busy()) {
          const dx = w.goal.x - w.x, dz = w.goal.z - w.z, d = Math.hypot(dx, dz);
          if (d < 0.3) {
            if (w.mode === 'go') { w.mode = 'watch'; w.av.setMode(!w.slow && Math.random() < 0.35 ? 'dance' : 'watch'); }
            else {
              w.goal = pick(w);
              w.pause = w.zone === 'tower' ? 5 + Math.random() * 9 : w.zone === 'street' ? Math.random() * 2 : 1 + Math.random() * 5;
              if (w.zone === 'tower') w.av.setMode('lookup');
            }
          } else {
            const sp = w.mode === 'go' ? (w.slow ? 1.3 : 2.5) : w.speed;
            // 몸이 가는 쪽으로 어느 정도 돌아선 뒤에 걷는다
            want = Math.atan2(dx, dz);
            const turned = Math.abs(angDiff(want, w.face)) < 1.1;
            if (turned) {
              w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt;
              if (w.zone !== 'street') { const rr = Math.hypot(w.x, w.z); if (rr < 11.6) { w.x *= 11.6 / rr; w.z *= 11.6 / rr; } }   // 탑 화단은 돌아서 간다
              moving = true;
            }
          }
        }
        w.face += angDiff(want, w.face) * Math.min(1, dt * (moving ? 7 : 4));
        w.av.group.rotation.y = w.face;
        w.av.group.position.set(w.x, w.y, w.z);
        w.av.update(dt, moving, beatPhase);
      }
      for (const p of players) p.av.update(dt, false, beatPhase);
    },
    greet(pos, radius = 8) {
      const out = [];
      for (const w of list) {
        if (!w.hidden && w.waveCd <= 0 && w.mode === 'walk' && Math.hypot(w.x - pos.x, w.z - pos.z) < radius) {
          w.pause = 2.6; w.waveCd = 6;
          w.face = Math.atan2(pos.x - w.x, pos.z - w.z);
          setTimeout(() => w.av.play('wave'), 350 + Math.random() * 300);
          out.push(w);
        }
      }
      return out;
    },
  };
}
