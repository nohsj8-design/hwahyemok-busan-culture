import * as THREE from 'three';
import { TAU, deg, mod, clamp, angDiff, mat, glowMat, signMat, add, textTex, rng } from './util.js?v=5c021a3066af';
import { R, ROADS } from './data.js?v=5c021a3066af';

/*
 * 교통의 요지: 다섯 갈래에서 차가 들어와 로터리를 돌고 다른 길로 빠져나간다.
 * 앞차와 진입 순서를 지키고, 길에 사람이 서 있으면 멈춘다. 사람이 탈 수도 있다.
 * 전차는 광장 가장자리를 따로 돈다.
 */
export function buildTraffic(scene, stopAngle) {
  const rand = rng(77);
  const head = glowMat(0xfff2c8, 3.2, 0.35, 0xffffff);
  const tail = glowMat(0xff2222, 2.4, 0.4, 0x551111);
  const glass = mat(0x27313f), tire = mat(0x1b1c20), chrome = mat(0xb9c0c8);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10).rotateZ(Math.PI / 2);
  const bodyGeo = new THREE.BoxGeometry(1.8, 0.62, 4.2), cabGeo = new THREE.BoxGeometry(1.62, 0.56, 2.3), roofGeo = new THREE.BoxGeometry(1.66, 0.08, 2.1);
  const lampGeo = new THREE.BoxGeometry(0.4, 0.16, 0.06);

  function wheels(g, xs, zs, r = 1) {
    for (const x of xs) for (const z of zs) add(g, wheelGeo, tire, x, 0.34 * r, z).scale.setScalar(r);
  }
  function makeCar(color, taxi) {
    const g = new THREE.Group(), body = mat(color);
    add(g, bodyGeo, body, 0, 0.66, 0, { cast: true });
    add(g, cabGeo, glass, 0, 1.22, -0.15);
    add(g, roofGeo, body, 0, 1.52, -0.15);
    for (const sx of [-0.6, 0.6]) { add(g, lampGeo, head, sx, 0.72, 2.11); add(g, lampGeo, tail, sx, 0.74, -2.11); }
    if (taxi) add(g, new THREE.BoxGeometry(0.6, 0.2, 0.24), glowMat(0xffe14a, 2.6, 0.5, 0xfff0a0), 0, 1.67, -0.1);
    wheels(g, [-0.86, 0.86], [-1.35, 1.35]);
    return { g, len: 4.2 };
  }
  function makeBus(color, route) {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(2.5, 2.5, 10.5), mat(color), 0, 1.75, 0, { cast: true });
    add(g, new THREE.BoxGeometry(2.54, 0.95, 9.8), glass, 0, 2.2, 0.1);
    add(g, new THREE.BoxGeometry(2.52, 0.3, 10.52), mat(0xf3efe4), 0, 0.95, 0);
    add(g, new THREE.PlaneGeometry(2.1, 0.42), signMat(textTex(route, { w: 384, h: 76, bg: '#0c0d10', fg: '#ffb23a' }), 1, 2.0), 0, 2.86, 5.27);
    for (const sx of [-0.85, 0.85]) { add(g, lampGeo, head, sx, 0.9, 5.27); add(g, lampGeo, tail, sx, 1.1, -5.27); }
    wheels(g, [-1.16, 1.16], [-3.4, 3.4], 1.3);
    return { g, len: 10.5 };
  }

  const carColors = [0xf3efe4, 0x2a2e38, 0xb23a34, 0x3d6fb6, 0xc9ced6, 0x55606e, 0xffffff, 0x1b1d24];
  const busColors = [0x2f6fb6, 0x3d8f5a, 0xd2473c];
  const vehicles = [];
  const FAR = 300;

  /** 차로 k 로 들어와(길 i) 돌다가 길 j 로 나가는 경로를 새로 정한다 */
  function route(v, startFar) {
    v.i = Math.floor(rand() * ROADS.length);
    let hop = 1 + Math.floor(rand() * 4);            // 몇 번째 출구로 나갈지 (반시계 방향으로)
    v.j = mod(v.i - hop, ROADS.length);
    v.k = hop <= 1 ? 2 : hop === 2 ? 1 : 0;          // 가까이 나갈수록 바깥 차로
    v.r = R.lanes[v.k]; v.off = R.laneOff[v.k];
    v.sJoin = Math.sqrt(v.r * v.r - v.off * v.off);
    const d = Math.atan2(v.off, v.sJoin);
    v.aIn = deg(ROADS[v.i].a) - d;                    // 로터리에 올라서는 각도
    v.aOut = deg(ROADS[v.j].a) + d;                   // 로터리를 떠나는 각도
    v.arc = mod(v.aIn - v.aOut, TAU);
    if (v.arc < 0.3) v.arc += TAU;
    v.state = 'in';
    v.s = startFar ? FAR - rand() * 40 : v.sJoin + 20 + rand() * (FAR - 60);
    v.done = 0;
  }
  function place(v) {
    if (v.state === 'ring') {
      const a = v.aIn - v.done;
      v.x = Math.cos(a) * v.r; v.z = Math.sin(a) * v.r;
      v.want = Math.atan2(Math.sin(a), -Math.cos(a));
    } else {
      const th = deg(ROADS[v.state === 'in' ? v.i : v.j].a), ux = Math.cos(th), uz = Math.sin(th);
      const sign = v.state === 'in' ? 1 : -1;        // 들어올 때는 진행 방향의 오른쪽 = (sin, -cos)
      v.x = ux * v.s + Math.sin(th) * v.off * sign;
      v.z = uz * v.s - Math.cos(th) * v.off * sign;
      v.want = v.state === 'in' ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz);
    }
  }

  const N = 38;
  for (let n = 0; n < N; n++) {
    const kind = n % 6 === 0 ? 'bus' : n % 5 === 0 ? 'taxi' : 'car';
    const m = kind === 'bus' ? makeBus(busColors[n % 3], ['서면 ↔ 해운대', '서면 ↔ 자갈치', '서면 ↔ 동래', '서면 ↔ 광안리'][n % 4]) : makeCar(kind === 'taxi' ? 0xe9e6dc : carColors[Math.floor(rand() * carColors.length)], kind === 'taxi');
    scene.add(m.g);
    // roof: 지붕 윗면 높이, seatZ: 탄 사람의 머리가 나올 자리
    const v = { ...m, kind, roof: kind === 'bus' ? 3.0 : 1.56, seatZ: kind === 'bus' ? 3.4 : 0.45, v: 6, vmax: (kind === 'bus' ? 8.5 : 10.5) + rand() * 2, h: 0, x: 0, z: 0, ridden: false };
    route(v, false);
    place(v);
    v.h = v.want;
    vehicles.push(v);
  }

  /* ---------- 전차 (두 칸 굴절, 광장 가장자리 순환) ---------- */
  const tramG = new THREE.Group();
  scene.add(tramG);
  const shell = mat(0xf4f2ec), band = glowMat(0x58e6ff, 2.4, 0.3, 0x1f5a66);
  const cars = [];
  for (let i = 0; i < 2; i++) {
    const c = new THREE.Group();
    add(c, new THREE.BoxGeometry(2.4, 2.5, 7.6), shell, 0, 1.75, 0, { cast: true });
    add(c, new THREE.BoxGeometry(2.44, 1.05, 6.8), glass, 0, 2.2, 0);
    add(c, new THREE.BoxGeometry(2.46, 0.1, 7.62), band, 0, 1.5, 0);
    add(c, new THREE.BoxGeometry(2.1, 0.2, 7.2), mat(0x8d949e), 0, 3.1, 0);
    add(c, new THREE.BoxGeometry(2.0, 0.4, 6.6), tire, 0, 0.32, 0);
    tramG.add(c);
    cars.push(c);
  }
  add(cars[0], new THREE.BoxGeometry(2.0, 0.9, 0.06), glass, 0, 2.25, 3.81);
  add(cars[0], new THREE.PlaneGeometry(1.7, 0.36), signMat(textTex('로터리 순환', { w: 320, h: 68, bg: '#0c0d10', fg: '#58e6ff' }), 1, 2.0), 0, 2.86, 3.82);
  add(cars[0], new THREE.BoxGeometry(1.6, 0.12, 0.06), head, 0, 1.1, 3.82);
  add(cars[1], new THREE.BoxGeometry(1.6, 0.12, 0.06), tail, 0, 1.1, -3.82);
  add(cars[0], new THREE.BoxGeometry(0.06, 0.9, 0.06), chrome, 0, 3.6, -0.6, { rx: 0.5 });
  add(cars[0], new THREE.BoxGeometry(1.4, 0.05, 0.05), chrome, 0, 4.0, -0.82);
  const railMat = mat(0x9aa2ab);
  for (const rr of [R.tram - 0.72, R.tram + 0.72]) add(scene, new THREE.TorusGeometry(rr, 0.05, 4, 160), railMat, 0, 0.05, 0, { rx: Math.PI / 2 });

  const tram = { a: stopAngle + 2.2, v: 0, vmax: 7.5, state: 'run', dwell: 0, riding: false, onDing: null, onArrive: null, since: 99 };
  const SEG = 8.0 / R.tram;
  function placeTram() {
    cars.forEach((c, i) => {
      const aa = tram.a + i * SEG;
      c.position.set(Math.cos(aa) * R.tram, 0.05, Math.sin(aa) * R.tram);
      c.rotation.y = Math.atan2(Math.sin(aa), -Math.cos(aa));
    });
  }
  placeTram();
  tram.canBoard = () => !tram.riding;
  /** 전차 곁(어느 칸이든 가까이)에 서 있는가. 달리는 전차도 선로에 다가서면 멈춰 주므로 어디서든 탈 수 있다 */
  tram.near = (p) => !tram.riding && cars.some((c) => Math.hypot(c.position.x - p.x, c.position.z - p.z) < 6);
  tram.leave = () => { tram.riding = false; };
  tram.board = () => { tram.riding = true; tram.dwell = Math.min(tram.dwell, 1.5); };
  tram.midAngle = () => tram.a + SEG * 0.5;
  tram.seat = (o = new THREE.Vector3()) => { const aa = tram.midAngle(); return o.set(Math.cos(aa) * R.tram, 1.2, Math.sin(aa) * R.tram); };

  /** 사람이 차 앞(진행 방향)에 서 있는가 */
  function blocked(v, p, reach) {
    if (!p) return false;
    const dx = p.x - v.x, dz = p.z - v.z;
    if (Math.abs(dx) > 30 || Math.abs(dz) > 30) return false;
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    const along = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
    return along > -v.len / 2 && along < v.len / 2 + reach && lat < 2.4;
  }

  /** 나가는 차를 같은 길의 들어오는 방향으로 돌린다 */
  function uTurn(v) {
    v.i = v.j;
    v.sJoin = Math.sqrt(v.r * v.r - v.off * v.off);
    v.aIn = deg(ROADS[v.i].a) - Math.atan2(v.off, v.sJoin);
    v.state = 'in';
    v.v = Math.min(v.v, 4);
  }
  /** 내린 뒤에는 가까운 출구 하나를 골라 평소처럼 빠져나간다 */
  function releaseCar(v) {
    v.ridden = false;
    if (v.state !== 'ring') return;
    v.done = v.done % TAU;
    const cur = v.aIn - v.done;
    v.j = Math.floor(rand() * ROADS.length);
    const aOut = deg(ROADS[v.j].a) + Math.atan2(v.off, v.sJoin);
    v.arc = v.done + Math.max(0.4, mod(cur - aOut, TAU));
  }

  const api = {
    vehicles, tram,
    onRideEnd: null,
    releaseCar,
    /** pos 에서 가장 가까운 차 (maxD 안, 없으면 null) */
    nearest(pos, maxD = 3.8) {
      let best = null, bd = maxD;
      for (const v of vehicles) {
        const d = Math.hypot(v.x - pos.x, v.z - pos.z) - (v.kind === 'bus' ? 3 : 1.2);
        if (d < bd) { best = v; bd = d; }
      }
      return best;
    },
    update(dt, playerPos) {
      for (const v of vehicles) {
        let want = v.state === 'ring' ? Math.min(v.vmax, 8.2) : v.vmax;
        if (!v.ridden && blocked(v, playerPos, 6 + v.v * 0.6)) want = 0;   // 길에 선 사람 앞에서 멈춘다
        if (v.state === 'in') {
          const d = v.s - v.sJoin;
          if (d < 30) want = Math.min(want, 5 + d * 0.2);
          // 진입: 로터리를 도는 차에게 양보한다
          if (d < 12) {
            for (const o of vehicles) {
              if (o.state !== 'ring' || o.k !== v.k) continue;
              const gap = mod((o.aIn - o.done) - v.aIn, TAU) * v.r;   // 상대가 내 진입점에 닿기까지
              if (gap < 15 + o.len || gap > TAU * v.r - 6) { want = Math.min(want, Math.max(0, (d - 3) * 1.5)); break; }
            }
          }
        }
        // 앞차와의 간격
        const fx = Math.sin(v.h), fz = Math.cos(v.h);
        for (const o of vehicles) {
          if (o === v) continue;
          const dx = o.x - v.x, dz = o.z - v.z;
          if (Math.abs(dx) > 28 || Math.abs(dz) > 28) continue;
          const along = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
          const need = (v.len + o.len) / 2 + 3 + v.v * 0.5;
          if (along > 0 && along < need && lat < 2.3) {
            if (v.state === 'ring' && o.state === 'in') continue;      // 도는 차가 우선
            want = Math.min(want, along < (v.len + o.len) / 2 + 1.6 ? 0 : o.v * 0.9);
          }
        }
        v.v += clamp(want - v.v, -16 * dt, 4.5 * dt);
        if (v.v < 0) v.v = 0;
        const step = v.v * dt;
        if (v.state === 'in') {
          v.s -= step;
          if (v.s <= v.sJoin) { v.state = 'ring'; v.done = 0; }
        } else if (v.state === 'ring') {
          v.done += step / v.r;
          if (v.ridden) { if (v.done > TAU * 4) v.done -= TAU; }      // 사람이 타 있으면 로터리만 계속 돈다
          else if (v.done >= v.arc) { v.state = 'out'; v.s = v.sJoin; }
        } else {
          v.s += step;
          if (v.ridden) uTurn(v);                                    // 나가던 차에 타면 바로 돌아서 로터리로 들어온다
          else if (v.s > FAR) route(v, true);
        }
        place(v);
        v.h += angDiff(v.want, v.h) * Math.min(1, dt * 3.2);
        v.g.position.set(v.x, 0.02, v.z);
        v.g.rotation.y = v.h;
      }

      const t = tram;
      if (t.state === 'stop') {
        t.v = 0; t.dwell -= dt;
        if (t.dwell <= 0) { t.state = 'run'; t.since = 0; if (t.onDing) t.onDing(); }
      } else {
        let want = t.vmax;
        const dist = mod(t.midAngle() - stopAngle, TAU) * R.tram;
        const nearing = t.since > 30 && dist < 18;
        if (nearing) want = Math.max(0.6, dist * 0.5);
        if (!t.riding && playerPos) {        // 선로 위에 선 사람 앞에서 멈춘다
          const pr = Math.hypot(playerPos.x, playerPos.z);
          if (Math.abs(pr - R.tram) < 4.2) {
            const ahead = mod(t.a - Math.atan2(playerPos.z, playerPos.x), TAU) * R.tram;
            if (ahead < 13 || ahead > TAU * R.tram - 12) want = 0;
          }
        }
        t.v += clamp(want - t.v, -9 * dt, 2.4 * dt);
        if (t.v < 0) t.v = 0;
        const step = (t.v / R.tram) * dt;
        t.since += step * R.tram;
        if (nearing && dist - step * R.tram <= 0.05) {
          t.a -= dist / R.tram;
          t.state = 'stop'; t.dwell = 10; t.v = 0;
          if (t.onDing) t.onDing();
          if (t.riding && t.onArrive) t.onArrive();
        } else t.a -= step;
        t.a = mod(t.a, TAU);
      }
      placeTram();
    },
  };
  return api;
}
