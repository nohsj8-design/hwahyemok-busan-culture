import * as THREE from 'three';
import { clamp, mat, glowMat, signMat, add, textTex, rng } from './util.js';
import { instanceMirror } from './instance.js';

/*
 * 엔진 공용: 차와 버스 (R07 에 서면 js/maps/seomyeon/traffic.js·cars.js 에서 옮김, 모양은 그대로).
 *  - vehicleKit(): 승용차·택시·버스 한 대를 만드는 도구 (서면 로터리 교통도 이것으로 만든다)
 *  - roundBodies(vehicles): 상자 차체를 둥근 차체로 바꿔 끼운다 (예전 서면 cars.js)
 *  - buildLaneTraffic(scene, o): 맵이 곧은 차선 몇 개만 주면 양방향으로 차가 다닌다 (광안리 해안도로 등).
 *    앞차와 간격을 지키고, 정체(jam)를 주면 느리게 밀렸다 섰다 한다. 차는 같은 조각끼리 한 번에 그린다 (js/instance.js).
 *    사람은 찻길에 들어가지 않는다 (맵의 걷는 범위가 막는다).
 */

export function vehicleKit() {
  const head = glowMat(0xfff2c8, 3.2, 0.35, 0xffffff);
  const tail = glowMat(0xff2222, 2.4, 0.4, 0x551111);
  const glass = mat(0x27313f), tire = mat(0x1b1c20);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10).rotateZ(Math.PI / 2);
  const bodyGeo = new THREE.BoxGeometry(1.8, 0.62, 4.2), cabGeo = new THREE.BoxGeometry(1.62, 0.56, 2.3), roofGeo = new THREE.BoxGeometry(1.66, 0.08, 2.1);
  const lampGeo = new THREE.BoxGeometry(0.4, 0.16, 0.06);
  const taxiGeo = new THREE.BoxGeometry(0.6, 0.2, 0.24), taxiMat = glowMat(0xffe14a, 2.6, 0.5, 0xfff0a0);
  const signs = new Map();

  function wheels(g, xs, zs, r = 1) {
    for (const x of xs) for (const z of zs) add(g, wheelGeo, tire, x, 0.34 * r, z).scale.setScalar(r);
  }
  function makeCar(color, taxi) {
    const g = new THREE.Group(), body = mat(color);
    add(g, bodyGeo, body, 0, 0.66, 0, { cast: true });
    add(g, cabGeo, glass, 0, 1.22, -0.15);
    add(g, roofGeo, body, 0, 1.52, -0.15);
    for (const sx of [-0.6, 0.6]) { add(g, lampGeo, head, sx, 0.72, 2.11); add(g, lampGeo, tail, sx, 0.74, -2.11); }
    if (taxi) add(g, taxiGeo, taxiMat, 0, 1.67, -0.1);
    wheels(g, [-0.86, 0.86], [-1.35, 1.35]);
    return { g, len: 4.2 };
  }
  function makeBus(color, route) {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(2.5, 2.5, 10.5), mat(color), 0, 1.75, 0, { cast: true });
    add(g, new THREE.BoxGeometry(2.54, 0.95, 9.8), glass, 0, 2.2, 0.1);
    add(g, new THREE.BoxGeometry(2.52, 0.3, 10.52), mat(0xf3efe4), 0, 0.95, 0);
    if (!signs.has(route)) signs.set(route, signMat(textTex(route, { w: 384, h: 76, bg: '#0c0d10', fg: '#ffb23a' }), 1, 2.0));
    add(g, new THREE.PlaneGeometry(2.1, 0.42), signs.get(route), 0, 2.86, 5.27);
    for (const sx of [-0.85, 0.85]) { add(g, lampGeo, head, sx, 0.9, 5.27); add(g, lampGeo, tail, sx, 1.1, -5.27); }
    wheels(g, [-1.16, 1.16], [-3.4, 3.4], 1.3);
    return { g, len: 10.5 };
  }
  return { makeCar, makeBus, glass, tire, head, tail };
}

/* ---------- 둥근 차체 (예전 서면 cars.js) ----------
 * 상자 셋을 쌓은 모양이던 승용차·택시를 옆모습(보닛, 앞유리, 지붕, 트렁크, 바퀴 자리)이 있는 둥근 차체로 바꾸고, 버스는 모서리를 둥글린다. */
function fromProfile(shape, width, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  g.rotateY(-Math.PI / 2);                       // 그린 면의 가로 → 차의 앞뒤, 밀어낸 방향 → 차의 좌우
  g.translate(width / 2 - bevel, 0, 0);
  return g;
}
function carParts() {
  const body = new THREE.Shape();                // 아래 차체: 범퍼, 보닛, 트렁크, 바퀴 자리 둘
  body.moveTo(2.0, 0.36);
  body.lineTo(2.1, 0.5); body.lineTo(2.08, 0.74); body.lineTo(1.7, 0.9); body.lineTo(0.95, 0.99);
  body.lineTo(-1.35, 1.0); body.lineTo(-2.0, 0.96); body.lineTo(-2.1, 0.66); body.lineTo(-2.04, 0.36);
  body.lineTo(-1.35 - 0.43, 0.36); body.absarc(-1.35, 0.36, 0.43, Math.PI, 0, true);
  body.lineTo(1.35 - 0.43, 0.36); body.absarc(1.35, 0.36, 0.43, Math.PI, 0, true);
  body.lineTo(2.0, 0.36);
  const glass = new THREE.Shape();               // 유리 부분: 뒤 유리, 옆 유리, 기울어진 앞유리
  glass.moveTo(-1.6, 0.98); glass.lineTo(-1.05, 1.5); glass.lineTo(0.3, 1.51); glass.lineTo(1.02, 0.98); glass.lineTo(-1.6, 0.98);
  const roof = new THREE.Shape();                // 지붕
  roof.moveTo(-1.12, 1.47); roof.lineTo(-1.0, 1.56); roof.lineTo(0.24, 1.57); roof.lineTo(0.4, 1.48); roof.lineTo(-1.12, 1.47);
  return { body: fromProfile(body, 1.8, 0.07), glass: fromProfile(glass, 1.58, 0.05), roof: fromProfile(roof, 1.6, 0.04) };
}
function busBody() {
  const w = 2.5, y0 = 0.5, y1 = 3.0, r = 0.28, s = new THREE.Shape();      // 앞에서 본 모습(좌우 x, 높이 y)을 길이만큼 민다
  s.moveTo(-w / 2 + r, y0); s.lineTo(w / 2 - r, y0); s.quadraticCurveTo(w / 2, y0, w / 2, y0 + r);
  s.lineTo(w / 2, y1 - r); s.quadraticCurveTo(w / 2, y1, w / 2 - r, y1);
  s.lineTo(-w / 2 + r, y1); s.quadraticCurveTo(-w / 2, y1, -w / 2, y1 - r);
  s.lineTo(-w / 2, y0 + r); s.quadraticCurveTo(-w / 2, y0, -w / 2 + r, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 10.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -5.15);
  return g;
}
/** 만들어진 차의 몸통만 바꿔 끼운다 (전조등·후미등·택시 표시등·바퀴·크기·움직임은 그대로) */
export function roundBodies(vehicles) {
  const car = carParts(), bus = busBody(), glass = mat(0x1d2733);
  for (const v of vehicles) {
    const ch = v.g.children, paint = ch[0].material;          // 첫 조각이 차체 (색을 그대로 쓴다)
    const put = (geo, material, cast) => { const m = new THREE.Mesh(geo, material); m.castShadow = !!cast; v.g.add(m); return m; };
    if (v.kind === 'bus') {
      ch[0].visible = false;                                   // 상자 몸통만 바꾼다 (유리 띠·흰 띠·행선판·등·바퀴는 그대로)
      put(bus, paint, true);
    } else {
      ch[0].visible = ch[1].visible = ch[2].visible = false;   // 상자 차체, 상자 유리, 지붕 판
      put(car.body, paint, true); put(car.glass, glass); put(car.roof, paint);
    }
  }
}

/**
 * 곧은(또는 해안을 따라 휜) 차선 교통. lanes: [{ z, dir: +1(+x 쪽으로) | -1, x0, x1, y, bend?, bendD? }]
 *   또는 { path: [[x, z], ...], y } — 꺾이는 차선 (모퉁이 점을 촘촘히 주면 부드럽게 돈다). 끝에 닿으면 처음으로
 * o: { perLane: 차선마다 대수, vmax: 최고 속도(m/s), jam: 0~1 정체 정도, busEvery, taxiEvery, routes: 버스 행선판 글, colors, seed }
 * 돌려주는 update(dt) 를 매 장면 부른다.
 */
export function buildLaneTraffic(scene, o) {
  const { lanes, perLane = 10, vmax = 9, jam = 0, busEvery = 7, taxiEvery = 4, routes = ['시내버스'], seed = 7, cast = false } = o;
  const rand = rng(seed), kit = vehicleKit();
  const colors = o.colors || [0xf3efe4, 0x2a2e38, 0xb23a34, 0x3d6fb6, 0xc9ced6, 0x55606e, 0xffffff, 0x1b1d24];
  const vehicles = [];
  let n = 0;
  for (const ln of lanes) if (ln.path) {      // 꺾이는 차선: 점마다 누적 거리
    ln.cum = [0]; for (let i = 1; i < ln.path.length; i++) ln.cum.push(ln.cum[i - 1] + Math.hypot(ln.path[i][0] - ln.path[i - 1][0], ln.path[i][1] - ln.path[i - 1][1]));
    ln.x0 = 0; ln.x1 = ln.cum[ln.cum.length - 1];
  }
  lanes.forEach((ln, li) => {
    ln.phase = (ln.z ?? li * 7) * 0.3;
    const L = ln.x1 - ln.x0, list = [];
    for (let i = 0; i < perLane; i++, n++) {
      const kind = n % busEvery === busEvery - 1 ? 'bus' : n % taxiEvery === 1 ? 'taxi' : 'car';
      const m = kind === 'bus' ? kit.makeBus([0x2f6fb6, 0x3d8f5a, 0xd2473c][n % 3], routes[n % routes.length]) : kit.makeCar(kind === 'taxi' ? 0xe9e6dc : colors[Math.floor(rand() * colors.length)], kind === 'taxi');
      if (!cast) m.g.traverse((c) => { c.castShadow = false; });
      scene.add(m.g);
      const v = { ...m, kind, lane: li, s: (i + rand() * 0.5) / perLane * L, v: 0, vmax: vmax * (0.85 + rand() * 0.25) * (kind === 'bus' ? 0.85 : 1) };
      list.push(v); vehicles.push(v);
    }
    ln.list = list;
  });
  roundBodies(vehicles);
  let inst = null, t = 0;
  const place = (v) => {
    const ln = lanes[v.lane];
    if (ln.path) {
      const P = ln.path, C = ln.cum; let i = 1; while (i < C.length - 1 && C[i] < v.s) i++;
      const t = (v.s - C[i - 1]) / Math.max(1e-6, C[i] - C[i - 1]), dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1];
      v.g.position.set(P[i - 1][0] + dx * t, ln.y ?? 0, P[i - 1][1] + dz * t);
      const want = Math.atan2(dx, dz); v.g.rotation.y += Math.atan2(Math.sin(want - v.g.rotation.y), Math.cos(want - v.g.rotation.y)) * (v.placed ? 0.35 : 1); v.placed = true;
      return;
    }
    const x = ln.dir > 0 ? ln.x0 + v.s : ln.x1 - v.s;
    // bend(x): 휜 길 (해안을 따라 z 가 바다 쪽으로 줄어드는 양), bendD(x): 그 기울기. 없으면 곧은 길
    const off = ln.bend ? ln.bend(x) : 0, sl = ln.bendD ? ln.bendD(x) : 0;
    v.g.position.set(x, ln.y ?? 0, ln.z - off);
    v.g.rotation.y = Math.atan2(ln.dir, -ln.dir * sl);
  };
  vehicles.forEach(place);
  return {
    vehicles,
    /** 차 조각을 종류별로 묶는다 (모두 만든 뒤 한 번) */
    instance() { inst = instanceMirror(scene, vehicles.map((v) => v.g), 'lanecar'); return inst; },
    /** playerPos: 차 앞(건널목 등)에 사람이 서 있으면 멈춘다 */
    update(dt, playerPos = null) {
      t += dt;
      for (const ln of lanes) {
        const L = ln.x1 - ln.x0, list = ln.list;
        list.sort((a, b) => a.s - b.s);
        for (let i = 0; i < list.length; i++) {
          const v = list[i], ahead = list[(i + 1) % list.length];
          let gap = (ahead.s - v.s + (i === list.length - 1 ? L : 0)) - (v.len + ahead.len) / 2;
          // 정체: 길을 따라 천천히 움직이는 '밀림' 물결 (그 안에서는 거의 선다)
          const wave = 0.5 + 0.5 * Math.sin(v.s * 0.021 - t * 0.23 * (ln.dir || 1) + ln.phase);
          let want = v.vmax * (1 - jam * (0.25 + 0.75 * wave * wave));
          const need = 2.2 + v.v * 0.9;
          if (gap < need) want = Math.min(want, Math.max(0, (gap - 1.8) * 0.8), ahead.v);
          if (playerPos) {      // 사람 앞에서 선다 (진행 방향 앞 3~9m, 옆 2m 안)
            const fx = Math.sin(v.g.rotation.y), fz = Math.cos(v.g.rotation.y), px = playerPos.x - v.g.position.x, pz = playerPos.z - v.g.position.z;
            const along = px * fx + pz * fz, lat = Math.abs(px * fz - pz * fx);
            if (along > 0 && along < v.len / 2 + 3 + v.v * 0.7 && lat < 2.1) want = 0;
          }
          v.v += clamp(want - v.v, -7 * dt, 2.2 * dt);
          if (v.v < 0) v.v = 0;
          v.s += v.v * dt;
          if (v.s > L) v.s -= L;      // 끝(멀리)에서 처음으로 (차선 양 끝은 멀어서 보이지 않는다)
          place(v);
        }
      }
      if (inst) inst.update();
    },
  };
}
