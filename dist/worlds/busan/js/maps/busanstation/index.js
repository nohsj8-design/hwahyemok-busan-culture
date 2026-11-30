import * as THREE from 'three';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { buildImpostorTrees } from '../../trees.js';
import { makeStageFloor } from '../../stage.js';
import { woodMaterial, waveForm, gullForm, petalForm, swellForm } from './sculpture.js';

/*
 * 부산역 광장 (해 질 녘 푸른 시간, 고정).
 *
 * 배치 (게임 좌표: +z = 광장에서 큰길 쪽, -z = 역사 쪽. 실제 방위로는 역사가 서쪽 큰길(중앙대로)을 보고, 큰길 건너는 초량 산비탈, 역 뒤는 항구)
 *  - 역사 앞면 z = -40, 폭 78m · 높이 26m (앞면 그림 3:1), 지붕 캐노피는 코드로 지어 앞으로 내민다
 *  - 광장 x -62~62, z -37~33 (약 124 × 70m), 둘레 화단 4곳, 벤치 6, 가로등 14
 *  - 큰길 z 34~60 (바닥 색 띠, 차 없음), 건너편 인도, 그 너머 먼 산비탈 동네 파노라마
 *  - 지하철 1호선 출입구 두 곳 (광장 양 끝, 큰길 쪽)
 *  - 나무 조형 4점: 역 정면 축(파도), 무대 1 곁(갈매기), 무대 2 곁(꽃잎), 지하철 출입구 곁(물결)
 *  - 버스킹 무대 2: 역 앞 넓은 곳(기타), 광장 옆 화단 곁(건반)
 */
const Q = new URLSearchParams(location.search);
const FZ = -40;                         // 역사 앞면
const ST = { w: 78, h: 26, d: 36 };     // 역사 몸통
const PZ = { x0: -62, x1: 62, z0: -37, z1: 33 };      // 걸을 수 있는 광장
const ROAD = { z0: 34, z1: 60 };
const TEX = (n) => `assets/busanstation/${n}${QUALITY.light ? '_2k' : ''}.jpg`;      // 저사양은 2K 그림

/* 해 질 녘 푸른 시간: 하늘은 짙은 파랑~남색, 해 진 쪽(큰길 건너 산 너머 = +z) 지평선만 보랏빛이 남는다 */
const TOD = {
  top: 0x0a1430, mid: 0x1f3463, bot: 0x3c4c7a,
  glow: { dir: [0, 1], color: 0x8a5f9e, power: 2.2, k: 0.55 },
  sun: 0xb4ade8, sunI: 0.95, dir: [0.15, 0.42, 1],          // 남은 하늘빛: 낮고 차갑게, 큰길 쪽에서
  hemiS: 0x7484bd, hemiG: 0x5a4838, hemiI: 1.35,      // 하늘빛은 조금 줄이고 땅에서 튀는 빛을 따뜻하게
  fog: 0x30365a, fogNear: 55, fogFar: 430,
  exp: 1.12, bloom: 0.5, night: 0.8,
};

/* 화단·조형·무대·가로등 자리 */
const PLANTERS = [
  { x: -44, z: 4, w: 16, d: 7, trees: [-49, -39] }, { x: 44, z: 6, w: 16, d: 7, trees: [39, 49] },
  { x: -17, z: 22, w: 12, d: 4, trees: [-17] }, { x: 17, z: 22, w: 12, d: 4, trees: [17] },
];
const SHRUB_S = 0.115, SHRUB_Y = -0.45;      // 관목: 원본 나무(19.5m)의 1/10, 아래 줄기는 화단 턱(0.55m) 속에 숨는다
const STAGES = [{ x: -22, z: -14, a: 0 }, { x: 29, z: 12, a: 0 }];
const SCULPT = [
  { kind: 'wave', x: 0, z: 2, rot: 0.5, r: 3.2, name: '파도' },
  { kind: 'gull', x: -30, z: -20, rot: 0.75, r: 1.6, name: '갈매기' },
  { kind: 'petal', x: 37, z: 17, rot: 0.2, r: 2.1, name: '꽃잎' },
  { kind: 'swell', x: -48, z: 25, rot: -0.15, r: 2.4, name: '물결' },
];
const LAMPS = [
  ...[-54, -36, -18, 18, 36, 54].map((x) => [x, 30.5]),
  ...[-30, -10, 10, 30].map((x) => [x, -31]),
  [-59, -14], [-59, 12], [59, -14], [59, 12],
];
const METRO = [{ x: -56, z: 27 }, { x: 56, z: 27 }];

/* ---------- 시민: 역답게 오가는 사람이 많다 ---------- */
const DOOR = () => ({ x: -18 + Math.random() * 36, z: -35 });
const EXITS = [{ x: -56, z: 23 }, { x: 56, z: 23 }, { x: -3, z: 32 }, { x: 3, z: 32 }];
const clampIn = (w) => { w.x = Math.max(PZ.x0 + 1, Math.min(PZ.x1 - 1, w.x)); w.z = Math.max(PZ.z0 + 1, Math.min(PZ.z1 - 1, w.z)); };
const CROWD = {
  walkers: [
    // 역과 지하철·건널목을 오가는 사람 (빠르게, 잠깐만 선다)
    { type: '01', variant: 0, zone: 'flow' }, { type: '02', variant: 0, zone: 'flow' }, { type: '03', variant: 0, zone: 'flow' }, { type: '05', variant: 1, zone: 'flow' },
    { type: '06', variant: 1, zone: 'flow' }, { type: '07', variant: 0, zone: 'flow' }, { type: '03', variant: 2, zone: 'flow' }, { type: '01', variant: 2, zone: 'flow' },
    // 광장을 거니는 사람
    { type: '01', variant: 1, zone: 'plaza' }, { type: '02', variant: 2, zone: 'plaza' }, { type: '04', variant: 0, zone: 'plaza', slow: true }, { type: '05', variant: 2, zone: 'plaza' },
    { type: '06', variant: 2, zone: 'plaza' }, { type: '04', variant: 2, zone: 'plaza', slow: true }, { type: '07', variant: 1, zone: 'plaza' },
    // 조형을 올려다보는 사람
    { type: '03', variant: 1, zone: 'look' }, { type: '06', variant: 0, zone: 'look' }, { type: '04', variant: 1, zone: 'look', slow: true },
  ],
  players: [{ type: '05', variant: 0, gear: 'guitar' }, { type: '07', variant: 2, gear: 'keys' }],
  y: 0,
  pick(w, ring, rand) {
    if (w.zone === 'flow') {      // 역 출입구 ↔ 지하철 출입구·건널목을 번갈아
      w.leg = !w.leg;
      if (w.leg) return DOOR();
      const e = EXITS[Math.floor(rand() * EXITS.length)];
      return { x: e.x + (rand() - 0.5) * 3, z: e.z + (rand() - 0.5) * 2 };
    }
    if (w.zone === 'look') { const p = ring(4.5, 8); return { x: p.x, z: p.z + 2 }; }      // 파도 조형 둘레
    const p = ring(6, 34); p.z = Math.max(PZ.z0 + 3, Math.min(PZ.z1 - 3, p.z)); return p;
  },
  gathers: (w) => w.zone !== 'flow',
  pauseFace: (w) => (w.zone === 'look' ? Math.atan2(0 - w.x, 2 - w.z) : null),
  arrive(w) {
    if (w.zone === 'look') return { pause: 4 + Math.random() * 7, mode: 'lookup' };
    return { pause: w.zone === 'flow' ? 0.2 + Math.random() * 1.2 : 1 + Math.random() * 5 };
  },
  keep(w) {
    clampIn(w);
    const dx = w.x, dz = w.z - 2, d = Math.hypot(dx, dz);      // 파도 조형은 돌아서 간다
    if (d < 2.8) { w.x = dx / d * 2.8; w.z = 2 + dz / d * 2.8; }
  },
};

/* ---------- 재질 ---------- */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
function box(g, w, h, d, m, x, y, z, o = {}) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  me.position.set(x, y, z); if (o.ry) me.rotation.y = o.ry;
  me.castShadow = !!o.cast; me.receiveShadow = o.recv !== false;
  g.add(me); return me;
}
function loadTex(url, srgb = true) {
  const t = new THREE.TextureLoader().load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function build(api) {
  const { scene, quality } = api;
  const env = buildSky(scene, TOD, { shadowSize: quality.shadowSize, span: 64 });
  const statics = [];      // 움직이지 않는 것: 나중에 재질별로 합쳐 그린다 (js/batch.js)
  const obstacles = [];
  const add = (o) => { scene.add(o); statics.push(o); return o; };

  /* ---------- 바닥: 광장 화강암 + 미리 구운 가로등 빛 ---------- */
  const granite = loadTex('assets/floor/plaza-granite.webp');
  granite.wrapS = granite.wrapT = THREE.RepeatWrapping;
  const GW = 140, GD = 76, GX = 0, GZ = -40 + GD / 2;      // 바닥 판 (역 앞면 ~ 큰길 가장자리)
  granite.repeat.set(GW / 4.5, GD / 4.5);                     // 그림 한 장 = 약 4.5m (역 앞 큰 판석. 3m 로 깔면 멀리서 줄눈이 자글거렸다)
  const glow = bakeLight();                                    // 가로등·역 유리 빛을 바닥에 미리 그려 둔다 (점조명 없이)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GW, GD).rotateX(-Math.PI / 2), std(0xb6ada2, { map: granite, roughness: 0.78, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1 }));
  floor.position.set(GX, 0, GZ); floor.receiveShadow = true;
  scene.add(floor);
  /* 돌 띠: 역 정면 축(역 → 건널목)과 역 앞 산책 띠를 거친 화강암으로 깔아 넓은 면을 나눈다. 바닥 빛 그림을 같이 받는다 */
  const rustic = loadTex('assets/floor/walk-granite-rustic.webp');
  rustic.wrapS = rustic.wrapT = THREE.RepeatWrapping;
  const bandGlow = glow.clone(); bandGlow.channel = 1; bandGlow.needsUpdate = true;
  const bandM = std(0xd2b896, { map: rustic, roughness: 0.82, emissive: 0xffffff, emissiveMap: bandGlow, emissiveIntensity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });      // 바닥과 겹쳐 깜빡이지 않게
  const band = (x0, x1, z0, z1, rp) => {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
    geo.translate((x0 + x1) / 2, 0.006, (z0 + z1) / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv, uv1 = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, p.getX(i) / rp, -p.getZ(i) / rp);      // 돌 그림은 월드 크기로 반복
      uv1[i * 2] = (p.getX(i) + 70) / 140; uv1[i * 2 + 1] = 1 - (p.getZ(i) + 40) / 76;      // 바닥 빛 그림과 같은 자리
    }
    geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    const m = new THREE.Mesh(geo, bandM); m.receiveShadow = true; scene.add(m); return m;
  };
  band(-5, 5, -37, 33.2, 3.2);          // 역 정면 축
  band(-60, -5, -32, -27.5, 3.2); band(5, 60, -32, -27.5, 3.2);      // 역 앞 산책 띠 (가로등 줄을 따라)
  const edgeM = std(0x8e8478, { roughness: 0.7 });      // 띠 가장자리 가는 줄눈돌
  for (const x of [-5.1, 5.1]) box(scene, 0.18, 0.02, 70.2, edgeM, x, 0.008, -1.9, { recv: true });
  // 큰길(중앙대로): 어두운 아스팔트 띠 + 차선 + 건널목, 건너편 인도, 그 너머 어두운 땅
  const road = new THREE.Group();
  box(road, 260, 0.04, ROAD.z1 - ROAD.z0, std(0x1a1c22, { roughness: 0.9 }), 0, -0.02, (ROAD.z0 + ROAD.z1) / 2);
  box(road, 140, 0.2, 1.2, std(0x6f6e70), 0, 0.08, PZ.z1 + 0.6);                       // 광장 가장자리 연석
  box(road, 260, 0.16, 7, std(0x4a4a50), 0, 0.06, ROAD.z1 + 3.5);                       // 건너편 인도
  const lane = std(0xb9b6a8, { roughness: 0.6, emissive: 0x15140f });
  for (const z of [40.5, 47, 53.5]) for (let x = -120; x < 120; x += 9) if (Math.abs(x) > 8) box(road, 4, 0.05, 0.18, lane, x, 0.01, z);
  box(road, 260, 0.05, 0.3, std(0xc9a640, { emissive: 0x1a1406 }), 0, 0.01, 47);         // 가운데 노란 선
  for (let i = 0; i < 11; i++) box(road, 0.8, 0.05, ROAD.z1 - ROAD.z0 - 2, lane, -9 + i * 1.8, 0.012, (ROAD.z0 + ROAD.z1) / 2);   // 건널목 (지하철 대신 건너는 자리)
  add(road);
  const far = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), std(0x1c2131, { roughness: 1 }));
  far.position.y = -0.06; scene.add(far);

  /* ---------- 역사 ---------- */
  const station = new THREE.Group();
  const facadeTex = loadTex(TEX('facade'));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(ST.w, ST.h), new THREE.MeshStandardMaterial({ map: facadeTex, emissiveMap: facadeTex, emissive: 0xfff2e0, emissiveIntensity: 0.62, roughness: 0.35, metalness: 0.15 }));
  front.position.set(0, ST.h / 2, FZ); station.add(front);
  const shell = std(0x3a3f4a, { roughness: 0.6 });
  box(station, ST.w, ST.h, ST.d, shell, 0, ST.h / 2, FZ - ST.d / 2 - 0.05, { recv: false });          // 몸통 (옆·뒤는 어두운 패널)
  for (const s of [-1, 1]) {      // 옆면: 세로 유리 띠 몇 줄이 은은하게
    const side = new THREE.Mesh(new THREE.PlaneGeometry(ST.d - 4, ST.h - 8), std(0x2a3448, { emissive: 0x4a5a78, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.3 }));
    side.position.set(s * (ST.w / 2 + 0.06), ST.h / 2 + 2, FZ - ST.d / 2); side.rotation.y = s * Math.PI / 2; station.add(side);
  }
  station.add(canopy());
  // 양옆 낮은 날개 (승강장 쪽 건물). 앞면 그림에서 잘라 낸 자리를 낮은 어두운 덩어리로 받는다
  const wingM = std(0x2c313b, { roughness: 0.7 }), stripM = std(0x1d2230, { emissive: 0xb8a582, emissiveIntensity: 0.22 });
  for (const s of [-1, 1]) {
    box(station, 34, 9, 30, wingM, s * (ST.w / 2 + 17), 4.5, FZ - 19);
    box(station, 32, 1.1, 0.1, stripM, s * (ST.w / 2 + 17), 6.2, FZ - 3.95);       // 날개 앞의 가로 창 띠
    box(station, 34, 0.5, 4, std(0x575c66), s * (ST.w / 2 + 17), 9.2, FZ - 3);       // 날개 처마
  }
  add(station);
  obstacles.push(...Array.from({ length: 9 }, (_, i) => ({ x: -36 + i * 9, z: FZ - 3, r: 4 })));

  /* ---------- 먼 풍경: 큰길 건너 낮은 건물 줄 + 산비탈 동네 (해 진 쪽) ---------- */
  add(streetWall());
  scene.add(panorama());

  /* ---------- 화단·나무·벤치 ---------- */
  const rim = std(0x7d7b78, { roughness: 0.8 }), soil = std(0x1f2a1e, { roughness: 1 });
  const shrubSpots = [];      // 관목: 둥근 덩어리 대신 나무와 같은 사진 질감 판을 작게, 줄기는 화단 흙 속에 묻어 잎 덩어리만 보이게
  const benches = [];
  const treeSpots = [[-60, 0, -26], [60, 0, -26], [-60, 0, -4], [60, 0, -4]];      // 광장 양옆 가장자리 4그루 + 화단 6그루
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const p of PLANTERS) {
    const g = new THREE.Group();
    box(g, p.w, 0.55, p.d, rim, p.x, 0.275, p.z, { cast: true });
    box(g, p.w - 0.6, 0.06, p.d - 0.6, soil, p.x, 0.57, p.z);
    const nShrub = Math.round(p.w * p.d / 5);
    for (let i = 0; i < nShrub; i++) shrubSpots.push([p.x + (rnd() - 0.5) * (p.w - 1.8), SHRUB_Y, p.z + (rnd() - 0.5) * (p.d - 1.6)]);
    for (const tx of p.trees) treeSpots.push([tx, 0.55, p.z]);      // 나무는 아래에서 사진 질감 나무로 한꺼번에 세운다
    add(g);
    for (let x = p.x - p.w / 2 + 1.5; x <= p.x + p.w / 2 - 1.5; x += 3) obstacles.push({ x, z: p.z, r: p.d / 2 + 0.6 });
    // 화단 역 쪽 가장자리에 벤치 (역을 보고 앉는다)
    const bx = p.d > 5 ? [p.x - 4, p.x + 4] : [p.x];
    for (const x of bx) benches.push(bench(x, p.z - p.d / 2 - 0.9, Math.PI));
  }
  for (const b of benches) add(b);
  for (const [x, , z] of treeSpots.slice(0, 4)) obstacles.push({ x, z, r: 0.6 });
  let trees = null;
  const tlm = treeLight();
  buildImpostorTrees(scene, treeSpots, { lm: tlm, aut: 0.2, scale: 0.36, seed: 23 }).then((t) => { trees = t; }).catch((e) => console.warn('trees', e));
  buildImpostorTrees(scene, shrubSpots, { lm: tlm, aut: 0.1, scale: SHRUB_S, seed: 41 }).catch((e) => console.warn('shrubs', e));      // 관목은 늘 먼 판 그대로 (가까이 3D 줄기로 바꾸지 않는다)

  /* ---------- 가로등 ---------- */
  const poleM = std(0x2b2e36, { roughness: 0.5, metalness: 0.4 });
  const headM = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd2a0, emissiveIntensity: 2.6 });
  const lamps = new THREE.Group();
  for (const [x, z] of LAMPS) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6, 8), poleM); p.position.set(x, 3, z); p.castShadow = true; lamps.add(p);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.22, 16), poleM); h.position.set(x, 6.05, z); lamps.add(h);
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16).rotateX(Math.PI / 2), headM); l.position.set(x, 5.93, z); lamps.add(l);
    obstacles.push({ x, z, r: 0.35 });
  }
  add(lamps);

  /* ---------- 지하철 1호선 출입구 ---------- */
  for (const m of METRO) add(metroExit(m.x, m.z));
  for (const m of METRO) obstacles.push({ x: m.x, z: m.z - 0.5, r: 2.6 }, { x: m.x, z: m.z - 3, r: 2.2 });

  /* ---------- 버스킹 무대 2곳 ---------- */
  for (const s of STAGES) makeStageFloor(scene, { x: s.x, z: s.z, r: 3, style: 'deck' });      // 나무 데크 + 은은한 빛 테두리 (js/stage.js)

  /* ---------- 나무 조형 4점 ---------- */
  const wood = woodMaterial(), plinthM = std(0x5e5a56, { roughness: 0.6 }), glowRingM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb26a).multiplyScalar(1.1) });
  const FORMS = { wave: waveForm, gull: gullForm, petal: petalForm, swell: swellForm };
  for (const s of SCULPT) {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z); g.rotation.y = s.rot;
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r + 0.15, 0.3, 32), plinthM); pl.position.y = 0.15; pl.castShadow = pl.receiveShadow = true; g.add(pl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(s.r - 0.08, 0.05, 6, 64).rotateX(Math.PI / 2), glowRingM); ring.position.y = 0.31; g.add(ring);      // 받침 가장자리에서 은은하게 (빛을 머금은 나무)
    if (s.kind === 'swell') { pl.scale.set(1.3, 1, 0.55); ring.scale.set(1.3, 1, 0.55); }
    for (const geo of FORMS[s.kind]()) { const m = new THREE.Mesh(geo, wood); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    add(g);
    obstacles.push({ x: s.x, z: s.z, r: s.r + 0.3 });
  }

  const batch = mergeStatic(scene, statics, 'busan');      // 재질이 같은 것끼리 합쳐 그리기 횟수를 줄인다

  const walkable = (x, z) => x >= PZ.x0 && x <= PZ.x1 && z >= PZ.z0 && z <= PZ.z1;
  const M = {
    env,
    obstacles, stations: [], stages: STAGES, benches, walls: [], columns: [],
    spawn: new THREE.Vector3(3, 0, 12),
    walkable, groundY: (x, z) => (STAGES.some((s) => Math.hypot(x - s.x, z - s.z) < 2.9) ? 0.08 : 0),      // 무대 데크 위는 8cm 높다
    busk: [0, 1],
    markerDisc: false,                                   // 연주 표시의 검은 원판 대신 나무 데크를 쓴다
    stageLight: { color: 0xffb27a, k: 0.45, r: 3.4 },     // 무대 위 사람에게 따뜻한 보조광 (js/busking.js)
    /** 이동 지점: 역 출입구 앞. 도착하면 카메라가 앞쪽에서 주인공과 뒤의 역사를 함께 비춘다 */
    portal: { pos: { x: 0, z: -25 }, face: 0, arriveView: 'front', arriveDist: 18, arrivePitch: -0.38 },
    photoText: { title: '역 앞에서 만나', place: '부산역 광장', file: 'busanstation-plaza' },
    enterToast: '역 앞 광장에 나왔습니다. 무대가 두 곳 있습니다',
    outFace: () => 0,                 // 입장 화면: 카메라(광장 쪽)를 본다. 뒤로 역사가 보인다
    enterFace: () => Math.PI,          // 들어가면 역을 본다
    clickTarget(hit) {
      if (Math.abs(hit.x) > 200 || hit.z > 200 || hit.z < -120) return false;
      hit.x = Math.max(PZ.x0, Math.min(PZ.x1, hit.x)); hit.z = Math.max(PZ.z0, Math.min(PZ.z1, hit.z));
      return true;
    },
    camClamp(vA, vB) {      // 카메라가 역사 속으로 들어가지 않게
      if (vB.z < FZ + 1.5) vB.z = FZ + 1.5;
      vB.y = Math.max(vB.y, 0.6);
    },
    clampDrop: (x, z) => [Math.max(PZ.x0 + 1, Math.min(PZ.x1 - 1, x)), Math.max(PZ.z0 + 1, Math.min(PZ.z1 - 1, z))],
    timeUpdate: (dt, instant) => { if (instant) document.getElementById('clock').textContent = '해 질 녘 · 푸른 시간'; },
    introCam: (cam, camera) => { cam.pos.set(10, 7, 31); cam.look.set(0, 12, -40); camera.position.copy(cam.pos); camera.lookAt(cam.look); },
    update() { env.follow(api.player.pos); },
    beforeRender(camera) { if (trees) trees.update(camera.position); },      // 가까운 나무만 3D 줄기로
    debug: { batch, env },
  };
  if (Q.has('debug')) console.log('busanstation batch', batch);
  return M;
}

/** 지붕 캐노피: 앞으로 활처럼 내민 얇은 판. 양 끝이 살짝 들려 옆에서 봐도 납작한 판이 아니다 */
function canopy() {
  const g = new THREE.Group();
  const HW = ST.w / 2 + 8, back = FZ - 8;
  const front = (x) => FZ + 2.2 + 5.2 * (1 - (x / HW) ** 2);      // 가운데가 가장 앞으로 나온다
  const shape = new THREE.Shape();
  const N = 40;
  shape.moveTo(-HW, back);
  for (let i = 0; i <= N; i++) { const x = -HW + (2 * HW * i) / N; shape.lineTo(x, front(x)); }
  shape.lineTo(HW, back); shape.lineTo(-HW, back);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2, curveSegments: 1 });
  geo.rotateX(Math.PI / 2);      // 평면 모양(x, z) → 바닥과 나란히 (두께는 아래쪽으로)
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {      // 양 끝이 들리고(활 모양), 앞쪽 가장자리가 얇아지도록
    const x = p.getX(i), z = p.getZ(i), lift = 2.4 * (x / HW) ** 2, edge = Math.max(0, (z - (FZ - 2)) / 8);
    p.setY(i, p.getY(i) * (1 - 0.55 * edge) + ST.h + 1.6 + lift);
  }
  geo.computeVertexNormals();
  const top = new THREE.MeshStandardMaterial({ color: 0xb4b8c2, roughness: 0.5, metalness: 0.35, emissive: 0x3c4150, emissiveIntensity: 1 });      // 아랫면이 검게 꺼지지 않게 아주 옅게 스스로 밝다
  const roof = new THREE.Mesh(geo, top); roof.castShadow = true; g.add(roof);
  // 아래쪽 받침: 앞면 위로 가는 기둥 몇 개 (앞면 그림의 V자 받침과 이어지게)
  const strut = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.4, metalness: 0.5 });
  for (let i = -4; i <= 4; i++) {
    const x = i * 8.6, s = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.4, 6), strut);
    s.position.set(x, ST.h + 0.9 + 2.4 * (x / HW) ** 2 * 0.5, FZ + 1.4); s.rotation.x = -0.45; g.add(s);
  }
  // 캐노피 아랫면 가장자리를 따라 아주 옅은 따뜻한 빛 (밤에 역 지붕 윤곽이 읽히게)
  const edgeM = new THREE.MeshBasicMaterial({ color: 0xffe4bf });
  const pts = []; for (let i = 0; i <= 60; i++) { const x = -HW + 0.8 + ((2 * HW - 1.6) * i) / 60; pts.push(new THREE.Vector3(x, ST.h + 1.25 + 2.4 * (x / HW) ** 2, front(x) - 0.2)); }
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.06, 4, false), edgeM);
  g.add(edge);
  return g;
}

/** 큰길 건너 산비탈 동네 (해 진 쪽). 그림을 좌우로 뒤집어 이어 붙여 둘레 약 200도를 채우고, 위쪽은 하늘로 녹인다 */
function panorama() {
  const tex = loadTex(TEX('pano'));
  tex.wrapS = THREE.MirroredRepeatWrapping;
  const R = 420, arc = Math.PI * 1.62, tiles = 6;      // 큰길 건너(+z)를 가운데로 양옆까지 둘러 싼다 (역 뒤쪽만 비운다)
  const tileW = (R * arc) / tiles, H = tileW * (640 / 1472);      // 그림 비율 그대로
  tex.repeat.set(tiles, 1);
  const fade = document.createElement('canvas'); fade.width = 4; fade.height = 128;
  const fg = fade.getContext('2d'), gr = fg.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.22, '#000'); gr.addColorStop(0.42, '#fff'); gr.addColorStop(1, '#fff');
  fg.fillStyle = gr; fg.fillRect(0, 0, 4, 128);
  const alpha = new THREE.CanvasTexture(fade);
  const geo = new THREE.CylinderGeometry(R, R, H, 64, 1, true, -arc / 2, arc);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: 0xa8aec8 }));
  m.position.set(0, H / 2 - 52, ROAD.z1);      // 아래쪽은 땅 아래로 내려 큰길 너머에 숨긴다. 원기둥 가운데가 +z(큰길 건너)를 보게
  m.renderOrder = -0.5;
  return m;
}

/** 큰길 건너 낮은 건물 줄: 상자 몇 개에 창 그림 하나. 합치면 한 번에 그린다 (가게·간판 없이 창 불빛만) */
function streetWall() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1f2a'; g.fillRect(0, 0, 256, 256);
  let sd = 5; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {      // 한 칸 = 창 하나 (가로 3m, 세로 3.2m 로 반복)
    const on = r(), lit = on < 0.42;
    g.fillStyle = lit ? (r() < 0.7 ? '#f2c98a' : '#dfe6f0') : '#273042';
    g.globalAlpha = lit ? 0.55 + r() * 0.45 : 1;
    g.fillRect(x * 32 + 6, y * 32 + 8, 20, 15);
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.8 });
  const grp = new THREE.Group();
  let x = -150, s = 3;
  const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  while (x < 150) {
    const w = 14 + rr() * 22, h = 9 + rr() * 22, d = 16;
    if (Math.abs(x + w / 2) < 9) { x += 18; continue; }      // 건널목 맞은편은 골목처럼 비운다
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 24, uv.getY(i) * h / 25.6);      // 창 크기가 건물 크기와 상관없이 같게
    const b = new THREE.Mesh(geo, m);
    b.position.set(x + w / 2, h / 2, ROAD.z1 + 8 + d / 2 + rr() * 4);
    grp.add(b);
    x += w + 1 + rr() * 3;
  }
  return grp;
}

/** 나무가 받는 바닥 빛 (가로등). 원점 가운데 한 변 160m 정사각형 지도 — js/trees.js 가 밑동 자리에서 읽는다 */
function treeLight() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = 'rgb(70,52,38)'; g.fillRect(0, 0, S, S);      // 광장 바닥에서 올라오는 따뜻한 빛 (나무가 검은 그림자만 되지 않게)
  const P = (v) => ((v + 80) / 160) * S;
  g.globalCompositeOperation = 'lighter';
  for (const [x, z] of LAMPS) { const rg = g.createRadialGradient(P(x), P(z), 0, P(x), P(z), (14 / 160) * S); rg.addColorStop(0, 'rgba(255,176,108,0.9)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = false;      // 서면 빛 지도와 같이 밝기 값 그대로 (색 공간 변환 없이), 위아래 뒤집지 않음
  return { map: { value: t }, p: { value: new THREE.Vector4(1 / 160, 3.2, 1, 0) } };
}

function bench(x, z, ry) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = ry;
  const wood = std(0x6b4a32, { roughness: 0.7 }), iron = std(0x2b2d33, { metalness: 0.5, roughness: 0.5 });
  box(g, 2.2, 0.08, 0.48, wood, 0, 0.45, 0, { cast: true });
  box(g, 2.2, 0.36, 0.06, wood, 0, 0.72, -0.24, { cast: true, ry: 0 });
  for (const s of [-0.95, 0.95]) box(g, 0.08, 0.45, 0.44, iron, s, 0.22, 0, { cast: true });
  return g;
}

function metroExit(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);      // 광장 쪽(-z)에서 내려간다
  const white = std(0xe8e6e0, { roughness: 0.5 }), dark = std(0x15171c);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc8de, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2 });
  box(g, 4.2, 0.06, 7, std(0x9a978f), 0, 0.03, -1, { recv: true });
  box(g, 3.4, 0.05, 5.2, dark, 0, 0.06, -0.6);
  for (const s of [-1, 1]) { box(g, 0.14, 1.05, 5.6, white, s * 1.75, 0.55, -0.6, { cast: true }); box(g, 0.05, 2, 5.4, glass, s * 1.75, 2.05, -0.6); }
  box(g, 3.6, 1.05, 0.14, white, 0, 0.55, 2.1, { cast: true });
  box(g, 4.4, 0.12, 6.4, glass, 0, 3.15, -0.6);
  box(g, 4.5, 0.1, 0.16, new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xf0872e, emissiveIntensity: 1.6 }), 0, 3.05, -3.75);      // 1호선 주황 띠
  // 표지판: 주황 동그라미 "1" + 부산역 (광장 쪽을 본다)
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const cg = c.getContext('2d');
  cg.fillStyle = '#16203a'; cg.fillRect(0, 0, 512, 160);
  cg.fillStyle = '#f0872e'; cg.beginPath(); cg.arc(80, 80, 46, 0, Math.PI * 2); cg.fill();
  cg.fillStyle = '#fff'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.font = '64px "Jua", sans-serif'; cg.fillText('1', 80, 84);
  cg.font = '86px "Jua", sans-serif'; cg.fillText('부산역', 320, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9 }));
  sign.position.set(0, 3.9, -3.85); sign.rotation.y = Math.PI; g.add(sign);
  box(g, 3.3, 1.05, 0.1, std(0x3d4354), 0, 3.9, -3.78);
  return g;
}

/** 바닥에 미리 그려 두는 빛 (가로등 웅덩이, 역 유리에서 새는 빛, 조형 아래 따뜻한 빛). 점조명을 쓰지 않아 저사양에서도 싸다 */
function bakeLight() {
  const W = 1024, H = Math.round(1024 * 76 / 140), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(30,20,13)'; g.fillRect(0, 0, W, H);      // 광장 전체에 아주 옅은 따뜻한 바닥빛 (도시 불빛이 돌에 남은 느낌)
  const px = (x) => ((x + 70) / 140) * W, pz = (z) => ((z + 40) / 76) * H, pr = (r) => (r / 140) * W;
  g.globalCompositeOperation = 'lighter';
  // 역 유리에서 새는 차갑고 흰 빛 (앞면 아래로 넓게)
  const lg = g.createLinearGradient(0, pz(-40), 0, pz(-22));
  lg.addColorStop(0, 'rgba(255,196,140,0.42)'); lg.addColorStop(0.5, 'rgba(210,170,140,0.16)'); lg.addColorStop(1, 'rgba(0,0,0,0)');      // 역 유리·지붕 아래에서 번지는 따뜻한 빛
  g.fillStyle = lg; g.fillRect(px(-46), pz(-40), px(46) - px(-46), pz(-22) - pz(-40));
  // 판석의 따뜻한 색 차이: 아주 큰 얼룩 몇 개 (넓은 면이 한 색으로 보이지 않게)
  let sd = 9; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) { const x = -60 + rr() * 120, z = -36 + rr() * 68, r = 10 + rr() * 16; const rg = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), pr(r)); rg.addColorStop(0, 'rgba(120,80,50,0.07)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(px(x - r), pz(z - r), pr(2 * r), pr(2 * r)); }
  const pool = (x, z, r, rgb, a) => {
    const rg = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), pr(r));
    rg.addColorStop(0, `rgba(${rgb},${a})`); rg.addColorStop(0.3, `rgba(${rgb},${a * 0.62})`); rg.addColorStop(0.65, `rgba(${rgb},${a * 0.22})`); rg.addColorStop(1, 'rgba(0,0,0,0)');      // 가운데부터 넓고 부드럽게 퍼진다
    g.fillStyle = rg; g.beginPath(); g.arc(px(x), pz(z), pr(r), 0, Math.PI * 2); g.fill();
  };
  for (const [x, z] of LAMPS) pool(x, z, 17, '255,176,108', 0.66);
  for (const s of SCULPT) pool(s.x, s.z, s.r + 4, '255,160,80', 0.38);
  for (const m of METRO) pool(m.x, m.z - 2, 5, '200,215,235', 0.18);
  for (const s of STAGES) pool(s.x, s.z, 8, '255,190,130', 0.36);      // 버스킹 무대: 따뜻한 빛 웅덩이
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default {
  id: 'busanstation',
  name: '부산역 광장',
  brand: '부산역 광장',
  floorY: 0,
  text: '부산역1',
  crowd: CROWD,
  crowdSeed: 23,
  entry: {
    brand: '화혜목 / BUSAN STATION',
    title: '부산역 광장',
    era: '해 질 녘 · 푸른 시간',
    caption: '인디 · 거리예술 / 1인용 3D 체험',
    note: '부산역 앞 광장을 바탕으로 다시 그린 가상 공간입니다.\n남긴 작품은 이 브라우저에만 저장됩니다.',
    loading: '역 앞 광장을 준비하고 있습니다…',
    ready: '광장이 준비되었습니다. 나만의 캐릭터로 들어가세요.',
    emblem: null,
  },
  copy: {
    gateLead: '기차가 닿는 역 앞, 오가는 사람들 사이의 넓은 광장이 무대입니다. 나중에 언제든 바꿀 수 있습니다.',
    gateNote: '부산역 광장을 바탕으로 다시 그린 상상의 공간입니다. 실제 배치와 다른 곳이 있습니다. 로그인도 채팅도 없습니다.',
    helpIntro: '부산역 앞 넓은 광장입니다. 로그인도 채팅도 없고, 남긴 것은 이 기기에만 저장됩니다.',
    helpLook: '둘러봅니다. 위로 끌면 역 지붕과 하늘까지 올려다봅니다',
    helpE: '눈앞의 행동 (버스킹 무대, 벤치, 이동 지점, 종이 줍기 등)',
    helpPlace: '광장 안을 걸을 수 있습니다. 큰길(중앙대로) 건너 산비탈 동네는 멀리서만 보입니다.',
    helpTime: '이 광장은 늘 해가 막 진 푸른 시간입니다.',
    stamp: ['부산역', '광장'],
  },
  build,
};
