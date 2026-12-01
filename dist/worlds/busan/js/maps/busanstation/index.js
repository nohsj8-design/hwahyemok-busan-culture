import * as THREE from 'three';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { buildImpostorTrees } from '../../trees.js';
import { makeStageFloor } from '../../stage.js';
import { woodMaterial, waveForm, gullForm, petalForm, swellForm } from './sculpture.js';
import { applyNight } from '../../util.js';
import { buildLaneTraffic } from '../../vehicles.js';
import { taxiSign } from '../../taxi.js';
import { buildShopBlocks, buildSigns } from '../../streetfront.js';
import { CHINATOWN, CHORYANG } from './fronts.js';
import { hangoutKit, membersFrom, MAT } from '../../hangout.js';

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
 *  - R10 정합성: 역사는 2층 높이 기단(약 3.9m) 위의 유리 홀 — 광장에서 좌우 에스컬레이터로 오른다. 에스컬레이터 옆 타워 둘과 그 사이 LED 다리 = 미디어아트월(부산 유라시아 플랫폼).
 *      지붕 윗면 벌집 무늬에 해 질 녘 조명(색이 천천히 바뀐다). 옆면은 앞면 유리 띠를 이어 붙인다.
 *      큰길(중앙대로) 6차로에 차·버스, 건너편 차이나타운·초량 상가 줄(받은 그림, 부피 있는 상자) + 상해거리 입구 상해문.
 *      나무 조형은 파도 하나만 '광장 전시 작품'으로 남기고 뺐다. 플라워 포토존 둘, 버스·택시 승강장.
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
];      // R10: 실제 광장에 없는 조형이라 가장 큰 파도 하나만 '광장 전시 작품'으로 남겼다 (갈매기·꽃잎·물결은 뺌)
const ESC = [-16, 16];                  // 좌우 에스컬레이터 (광장 → 역사 기단 위 2층, 길이 12m)
const PODIUM = 3.9;                     // 역사 기단 높이 (앞면 그림 아래 돌 기단)
const TOWERS = [{ x: -21, h: 17 }, { x: 21, h: 13 }];      // 미디어아트월 타워 (높이가 달라 다리가 비스듬히 잇는다)
const PHOTO = [{ x: -36, z: 15 }, { x: 43, z: 19 }];      // 플라워 포토존
const LANES_Z = [[36.5, -1], [40.5, -1], [44.5, -1], [49.5, 1], [53.5, 1], [57.5, 1]];      // 중앙대로 6차로 (오른쪽 통행: 광장 쪽 세 차로는 -x 로)
const GATE = { x: -24, z: 63.6 };      // 상해문: 큰길 건너 인도, 상해거리 입구
const LAMPS = [
  ...[-54, -36, -18, 18, 36, 54].map((x) => [x, 30.5]),
  ...[-30, -10, 10, 30].map((x) => [x, -31]),
  [-59, -14], [-59, 12], [59, -14], [59, 12],
];
const METRO = [{ x: -56, z: 27 }, { x: 56, z: 27 }];

/* ---------- 시민: 역답게 오가는 사람이 많다 ---------- */
const DOOR = () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: s * (8 + Math.random() * 5), z: -35 }; };      // R10: 기단 아래 1층 출입구 (가운데는 에스컬레이터 사이)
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
  box(road, 600, 0.04, ROAD.z1 - ROAD.z0, std(0x1a1c22, { roughness: 0.9 }), 0, -0.02, (ROAD.z0 + ROAD.z1) / 2);
  box(road, 140, 0.2, 1.2, std(0x6f6e70), 0, 0.08, PZ.z1 + 0.6);                       // 광장 가장자리 연석
  box(road, 600, 0.16, 7.6, std(0x4a4a50), 0, 0.06, ROAD.z1 + 3.8);                       // 건너편 인도
  const lane = std(0xb9b6a8, { roughness: 0.6, emissive: 0x15140f });
  for (const z of [38.5, 42.5, 51.5, 55.5]) for (let x = -120; x < 120; x += 9) if (Math.abs(x) > 12) box(road, 4, 0.05, 0.16, lane, x, 0.01, z);      // R10: 6차로 (한쪽 세 차로)
  for (const z of [46.8, 47.2]) box(road, 260, 0.05, 0.16, std(0xc9a640, { emissive: 0x1a1406 }), 0, 0.01, z);         // 가운데 노란 겹선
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
  const roofGlow = canopy(); station.add(roofGlow);
  // 양옆 낮은 날개 (승강장 쪽 건물). 앞면 그림에서 잘라 낸 자리를 낮은 어두운 덩어리로 받는다
  /* R11: 날개 = 승강장 쪽 낮은 건물. 역사와 같은 돌 기단(3.9m) 위에 유리 창 띠, 금속 처마 (외벽 그림 한 장, 8m 마다 되풀이) */
  const wingT = wingTexture(), wingM = new THREE.MeshStandardMaterial({ map: wingT, emissiveMap: wingT, emissive: 0xffe6c4, emissiveIntensity: 0.35, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const wg = new THREE.BoxGeometry(34, 9, 30), wu = wg.attributes.uv, wn = wg.attributes.normal;
    for (let k = 0; k < wu.count; k++) { if (Math.abs(wn.getY(k)) > 0.5) { wu.setXY(k, 0.5, 0.985); continue; } const L = Math.abs(wn.getX(k)) > 0.5 ? 30 : 34; wu.setX(k, wu.getX(k) * L / 8); }
    const wing = new THREE.Mesh(wg, wingM); wing.position.set(s * (ST.w / 2 + 17), 4.5, FZ - 19); wing.receiveShadow = true; station.add(wing);
    box(station, 34, 0.5, 4, std(0x575c66), s * (ST.w / 2 + 17), 9.2, FZ - 3);       // 날개 처마
  }
  add(station);
  obstacles.push(...Array.from({ length: 9 }, (_, i) => ({ x: -36 + i * 9, z: FZ - 3, r: 4 })));
  /* R10: 옆면 — 앞면 그림의 유리 띠(가로 9~33%)를 깊이만큼 이어 붙인다 (어두운 판 대신 같은 유리 홀이 돌아간다) */
  { const P = [], N = [], U = [], I = [];
    const quad = (a, b, c, d, n, uv) => { const o = P.length / 3; for (const v of [a, b, c, d]) P.push(...v); for (let k = 0; k < 4; k++) N.push(...n); U.push(...uv.flat()); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const s of [-1, 1]) { const x = s * (ST.w / 2 + 0.08), L = ST.d - 1, pw = 0.24 * ST.w, n = Math.ceil(L / pw);
      for (let q = 0; q < n; q++) { const z0 = FZ - 0.5 - q * pw, z1 = Math.max(FZ - 0.5 - L, z0 - pw), f = (z0 - z1) / pw, u0 = s < 0 ? 0.09 : 0.91, u1 = s < 0 ? 0.09 + 0.24 * f : 0.91 - 0.24 * f;
        if (s < 0) quad([x, 0, z1], [x, 0, z0], [x, ST.h, z0], [x, ST.h, z1], [-1, 0, 0], [[u1, 0], [u0, 0], [u0, 1], [u1, 1]]);
        else quad([x, 0, z0], [x, 0, z1], [x, ST.h, z1], [x, ST.h, z0], [1, 0, 0], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]); } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); sg.setIndex(I);
    scene.add(new THREE.Mesh(sg, front.material)); }
  /* R10: 좌우 에스컬레이터 (광장 → 기단 위) + 미디어아트월 (타워 둘 + 비스듬한 LED 다리, 화면은 화혜목 안의 그림) */
  const media = buildMediaWall(scene, obstacles);

  /* R10: 플라워 포토존 둘 (꽃 아치 + 꽃 화단, 계절 꽃) · 버스·택시 승강장 (큰길 가) */
  add(photoZones(obstacles));
  add(stops(obstacles));

  /* R10: 중앙대로의 차: 퇴근 무렵이라 붐빈다 (버스·택시 섞임) */
  applyNight(TOD.night);
  const traffic = buildLaneTraffic(scene, { lanes: LANES_Z.map(([z, dir]) => ({ z, dir, x0: -260, x1: 260, y: 0 })), perLane: QUALITY.light ? 10 : 13, vmax: 9, jam: 0.6, busEvery: 5, taxiEvery: 3, routes: ['부산역 ↔ 서면', '부산역 ↔ 남포동', '부산역 ↔ 광안리'], seed: 61 });
  const instCars = traffic.instance();

  /* R10: 건너편 — 차이나타운 상가(상해문 양옆) + 초량 큰길 상가·숙박 건물 (받은 그림 둘, 부피 있는 상자) + 상해문 */
  const across = buildAcross(scene);
  scene.add(shanghaiGate());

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
  /* ---------- R14 아지트: 계단 쉼터 ----------
   * 광장 왼쪽 끝(x -49 ~ -44, z -30.5 ~ -21.5), 나무 퍼걸러 아래 3단 계단식 좌석 + 앞 벤치 둘. 역사와 미디어아트월 쪽(+x)을 본다.
   * 뒤는 두께 0.3m 돌벽, 계단은 단마다 0.42m. 전구 줄과 낮은 펜던트(빛나는 재질). 도착 화면·광장 전체 구도에서 비켜 있다 */
  const STP = { front: -45.9, z0: -30, z1: -22, rise: 0.42, run: 0.85, n: 3 };
  const steps = new THREE.Group(); scene.add(steps);
  const SK = hangoutKit(steps, { y: 0 });
  const zc = (STP.z0 + STP.z1) / 2, zl = STP.z1 - STP.z0;
  for (let k = 0; k < STP.n; k++) {
    const x1 = STP.front - k * STP.run;
    SK.box(STP.run * (STP.n - k), STP.rise, zl, k % 2 ? MAT.stone : MAT.plaster, x1 - STP.run * (STP.n - k) / 2, k * STP.rise, zc);      // 단 (아래로 꽉 찬 돌 덩어리)
    SK.box(0.04, 0.03, zl, MAT.woodLight, x1 - 0.02, (k + 1) * STP.rise, zc);      // 단 끝 나무 모서리
    for (let z = STP.z0 + 0.5; z <= STP.z1 - 0.5 + 1e-6; z += 0.8) SK.seats.push({ x: x1 + 0.22, z, face: Math.PI / 2, h: STP.rise, y: k * STP.rise, kind: 'step', pose: 'sitstep' });      // 발은 아랫단
  }
  const back = STP.front - STP.n * STP.run;
  SK.box(0.3, STP.n * STP.rise + 0.6, zl + 0.6, MAT.stone, back - 0.15, 0, zc);      // 뒤 돌벽
  for (const z of [STP.z0 - 0.15, STP.z1 + 0.15]) SK.box(STP.n * STP.run + 0.3, STP.n * STP.rise + 0.25, 0.3, MAT.stone, back + (STP.n * STP.run) / 2 - 0.15, 0, z);      // 옆 막음 (두께 0.3)
  // 퍼걸러: 기둥 넷, 보 둘, 살 20
  const PX = [STP.front + 1.0, back + 0.2], PH = 3.3;
  for (const x of PX) for (const z of [STP.z0 - 0.4, STP.z1 + 0.4]) SK.box(0.22, PH, 0.22, MAT.woodDark, x, 0, z);
  for (const x of PX) SK.box(0.18, 0.26, zl + 1.4, MAT.wood, x, PH, zc);
  for (let z = STP.z0 - 0.4; z <= STP.z1 + 0.41; z += 0.45) SK.box(PX[0] - PX[1] + 0.8, 0.16, 0.07, MAT.woodLight, (PX[0] + PX[1]) / 2, PH + 0.26, z);
  SK.lights([[PX[0], PH - 0.05, STP.z0 - 0.4], [PX[1], PH - 0.05, zc - 2], [PX[0], PH - 0.05, zc], [PX[1], PH - 0.05, zc + 2], [PX[0], PH - 0.05, STP.z1 + 0.4]], { sag: 0.3 });
  for (const z of [zc - 2.4, zc, zc + 2.4]) SK.pendant((PX[0] + PX[1]) / 2 + 0.4, PH, z, 0.9);
  // 앞 벤치 둘 (등받이 없는 나무 의자, 퍼걸러 쪽을 보고 둘러앉는다)
  SK.sofa(STP.front + 1.9, zc - 2.2, -Math.PI / 2, 2.4, { m: MAT.woodLight, back: false, h: 0.45 });
  SK.sofa(STP.front + 1.9, zc + 2.2, -Math.PI / 2, 2.4, { m: MAT.woodLight, back: false, h: 0.45 });
  SK.label('계단 쉼터', PX[0] + 0.1, PH - 0.12, zc, Math.PI / 2, { w: 1.0, h: 0.24 });
  for (let z = STP.z0 - 0.2; z <= STP.z1 + 0.2; z += 0.9) obstacles.push({ x: STP.front - 1.3, z, r: 1.05 });      // 계단 덩어리 (걸어 들어가지 않는다. 앉으면 그 단으로)
  for (const x of PX) for (const z of [STP.z0 - 0.4, STP.z1 + 0.4]) obstacles.push({ x, z, r: 0.3 });
  const STEPS_H = { id: 'steps', name: '계단 쉼터', root: steps, zone: { x: (back + STP.front + 2.4) / 2, z: zc, w: STP.front + 2.4 - back, d: zl + 1.2 }, seats: SK.seats, tables: SK.tables };

  /* R13: 앉을 곳 — 조형 받침 둘레(0.3m 턱), 화단 네 곳의 턱(0.55m, 벤치처럼). 벤치 6개는 그대로 */
  const ledges = [{ kind: 'step', circle: { x: SCULPT[0].x, z: SCULPT[0].z, r: SCULPT[0].r + 0.05 }, h: 0.3 }];
  for (const p of PLANTERS) {
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, z0 = p.z - p.d / 2, z1 = p.z + p.d / 2;
    ledges.push({ kind: 'seat', a: [x0, z1], b: [x1, z1], face: 0, h: 0.55 }, { kind: 'seat', a: [x0, z0], b: [x1, z0], face: Math.PI, h: 0.55 },
      { kind: 'seat', a: [x0, z0], b: [x0, z1], face: -Math.PI / 2, h: 0.55 }, { kind: 'seat', a: [x1, z0], b: [x1, z1], face: Math.PI / 2, h: 0.55 });
  }
  const M = {
    hangouts: [STEPS_H],
    spots: { steps: { name: '부산역 계단 쉼터', x: STP.front + 0.9, z: zc + 0.6, face: Math.PI / 2 + 0.15, cam: { yaw: -Math.PI / 2 + 0.75, pitch: 0.06, dist: 4.4 } } },
    ledges,
    groundKind: () => 'stone',
    /* R13: 예시 방문자 세 무리 (가상 이름, 이름표에 '예시') */
    visitors: [
      { place: { type: 'list', members: membersFrom(SK, [11, 13, 5, 15]) }, names: ['고래', '물결', '새벽', '구름빵'],      // R14: 계단 쉼터로 옮긴 무리 (계단 위아래로)
        lines: [[0, '여기 계단에 앉으면 역 앞이 한눈에 보여'], [1, '미디어 월에 오늘의 그림 바뀌었다'], [2, '퍼걸러 불 켜지니까 따뜻해 보여'], [3, '기차 기다리는 동안 여기 있자'], [0, '다음엔 각자 악기 들고 와서 같이 해 보자'], [1, '좋아, 계단이 객석 같아']],
        welcome: '어서 와요, 계단 넉넉해요' },
      { place: { type: 'arc', x: SCULPT[0].x, z: SCULPT[0].z, r: SCULPT[0].r, a0: 1.15, da: 0.27, mode: 'sitstep', seatH: 0.3, out: 0.32, y: 0 }, names: ['빨간벽돌', '바람개비', '소금빵'],
        lines: [[0, '이 나무 조형, 가까이서 보니 결이 다 살아 있네'], [1, '기차 시간까지 여기서 연주 듣다 가자'], [2, '아까 건반 치던 사람, 게시판에도 영상 있더라'], [0, '진짜? 이따 링크 보내 줘'], [1, '벌집 지붕 불빛 바뀌는 거 봤어?'], [2, '응, 밤이 되니까 더 예쁘다']],
        welcome: '어서 와요, 여기 받침 따뜻해요' },
      { place: { type: 'row', x: 35.9, z: 6, face: -Math.PI / 2, gap: 0.8, mode: 'sit', seatH: 0.55, y: 0 }, names: ['오렌지', '등대', '솜사탕'],
        lines: [[0, '부산역 오면 괜히 설레'], [1, '다음은 해운대 구남로 어때? 오후엔 분수가 나온대'], [2, '좋지, 택시 승강장은 저기 큰길 쪽이야'], [0, '가기 전에 한 곡만 더 듣자'], [1, '저 무대 사람 노래 진짜 잘한다']],
        welcome: '어서 와요, 같이 앉아요' },
    ],
    env,
    obstacles, stations: [], stages: STAGES, benches, walls: [], columns: [],
    spawn: new THREE.Vector3(3, 0, 12),
    taxiCars: () => traffic.vehicles.map((v) => v.g),
    walkable, groundY: (x, z) => (STAGES.some((s) => Math.hypot(x - s.x, z - s.z) < 2.9) ? 0.08 : 0),      // 무대 데크 위는 8cm 높다
    busk: [0, 1],
    markerDisc: false,                                   // 연주 표시의 검은 원판 대신 나무 데크를 쓴다
    stageLight: { color: 0xffb27a, k: 0.45, r: 3.4 },     // 무대 위 사람에게 따뜻한 보조광 (js/busking.js)
    /** 이동 지점: 역 출입구 앞. 도착하면 카메라가 앞쪽에서 주인공과 뒤의 역사를 함께 비춘다 */
    portal: { pos: { x: 34.4, z: 31.4 }, face: 0.3, arrive: { x: Math.sin(0.3) * 3.2, z: -20 + Math.cos(0.3) * 3.2, face: 0.3 }, arriveView: 'front', arriveDist: 30, arrivePitch: -0.2,      // R12: 승강장은 큰길 가 택시 표지 앞으로 옮기고, 도착 자리는 R11 그대로 (역 출입구 앞 z -20 에서 3.2m 앞)
      taxi: { path: [[80, 36.2], [-10, 36.2]], stop: 44.5, y: 0 } },      // 광장 쪽 차로(-x 로)에서 들어와 표지 앞에 선다      /* 카메라가 정면 축에서 오른쪽으로 약 9m 비켜 광장 가운데 파도 조형을 피한다 */      // R11: 더 멀리서 조금 덜 올려다본다 — LED 다리가 액자처럼 두르고 그 위로 유리 홀과 벌집 지붕이 함께 보인다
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
    update(dt) { env.follow(api.player.pos); traffic.update(dt); media.update(dt); roofGlow.update(dt); },
    beforeRender(camera) { if (trees) trees.update(camera.position); },      // 가까운 나무만 3D 줄기로
    debug: { batch, env, traffic, instCars, media, across },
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
  /* R10: 지붕 벌집 무늬 — 육각 칸 줄이 해 질 녘에 은은하게 빛나고 색이 천천히 바뀐다 (부산역 지붕 조명) */
  const hex = hexTexture();
  const top = new THREE.MeshStandardMaterial({ color: 0xb4b8c2, map: hex, roughness: 0.5, metalness: 0.35, emissive: 0x6a7cff, emissiveMap: hex, emissiveIntensity: 0.42 });
  const roof = new THREE.Mesh(geo, top); roof.castShadow = true; g.add(roof);
  let t = 0; const col = new THREE.Color();
  g.update = (dt) => { t += dt; col.setHSL(((0.6 + 0.12 * Math.sin(t * 0.05) + 0.06 * Math.sin(t * 0.13)) % 1 + 1) % 1, 0.7, 0.55); top.emissive.copy(col); };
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
    const w = 14 + rr() * 22, h = 14 + rr() * 26, d = 16;
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 24, uv.getY(i) * h / 25.6);      // 창 크기가 건물 크기와 상관없이 같게
    const b = new THREE.Mesh(geo, m);
    b.position.set(x + w / 2, h / 2 + 4, ROAD.z1 + 34 + d / 2 + rr() * 6);      // R10: 앞줄 상가 뒤 두 번째 줄 (조금 높게)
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

/** 날개 건물 외벽: 아래 돌 기단(역사 기단과 같은 회색 돌, 출입 개구부), 가운데 유리 창 띠(멀리언, 따뜻한 실내빛), 위 금속 처마. 한 장 = 가로 8m × 세로 9m */
function wingTexture() {
  const W = 256, H = 288, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), py = (m) => H - m * 32;
  g.fillStyle = '#8f8c88'; g.fillRect(0, py(3.9), W, 3.9 * 32);      // 돌 기단
  g.strokeStyle = 'rgba(40,38,36,0.45)'; g.lineWidth = 1.5;
  for (let y = 0; y < 3.9; y += 0.65) { g.beginPath(); g.moveTo(0, py(y)); g.lineTo(W, py(y)); g.stroke(); }
  for (let x = 0; x < W; x += 48) for (let r = 0; r < 6; r++) { const xx = x + (r % 2) * 24; g.beginPath(); g.moveTo(xx, py(r * 0.65)); g.lineTo(xx, py(r * 0.65 + 0.65)); g.stroke(); }
  g.fillStyle = '#2a2622'; g.fillRect(72, py(2.8), 112, 2.8 * 32); g.fillStyle = 'rgba(255,214,160,0.75)'; g.fillRect(80, py(2.6), 96, 2.4 * 32);      // 출입구 (안쪽 불빛)
  g.fillStyle = '#b9b4ac'; g.fillRect(0, py(4.3), W, 0.4 * 32);      // 기단 위 띠
  g.fillStyle = '#3a4656'; g.fillRect(0, py(7.6), W, 3.3 * 32);      // 유리 창 띠
  for (let x = 0; x < W; x += 32) { const lit = (x / 32) % 3 !== 1; g.fillStyle = lit ? 'rgba(255,220,170,0.55)' : 'rgba(150,175,200,0.35)'; g.fillRect(x + 3, py(7.4), 26, 2.9 * 32); g.fillStyle = '#c4c8cc'; g.fillRect(x, py(7.6), 3, 3.3 * 32); }
  g.fillStyle = '#c4c8cc'; g.fillRect(0, py(5.95), W, 3);
  g.fillStyle = '#a7abb0'; g.fillRect(0, 0, W, py(7.6));      // 금속 처마
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, py(7.7), W, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** 벌집 무늬 그림: 어두운 바탕 위 육각 칸 테두리 (밝은 선이 빛나는 부분). 한 장 = 육각 칸 4×4 */
function hexTexture() {
  const W = 256, H = Math.round(256 * Math.sqrt(3) / 1.5 / 2) * 2, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#20232c'; g.fillRect(0, 0, W, H);
  const R = W / 6, hh = R * Math.sqrt(3) / 2;
  g.strokeStyle = '#e8ecff'; g.lineWidth = 3;
  for (let col = -1; col < 5; col++) for (let row = -1; row < 6; row++) {
    const cx = col * R * 1.5, cy = row * hh * 2 + (col % 2 ? hh : 0);
    g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3; const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 5, 1 / 5); t.anisotropy = 8;      // 육각 칸 약 1.7m
  return t;
}

/** 미디어아트월: 좌우 에스컬레이터, 그 바깥 타워 둘(앞면이 세로 화면), 타워 사이 비스듬한 LED 다리(가로 화면). 화면은 코드로 그린 그림이 천천히 흐른다 */
function buildMediaWall(scene, obstacles) {
  const g = new THREE.Group(); scene.add(g);
  const steel = std(0x9aa0aa, { metalness: 0.6, roughness: 0.35 }), dark = std(0x1c1f26, { roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfd6e6, transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.2, depthWrite: false });
  const L = 12, z0 = FZ + 0.6 + L, ang = Math.atan2(PODIUM, L), len = Math.hypot(L, PODIUM);
  const stepC = document.createElement('canvas'); stepC.width = 64; stepC.height = 256;
  { const x = stepC.getContext('2d'); for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? '#3a3e46' : '#8c9098'; x.fillRect(0, i * 8, 64, 8); } }
  const stepT = new THREE.CanvasTexture(stepC); stepT.colorSpace = THREE.SRGBColorSpace; stepT.wrapT = THREE.RepeatWrapping; stepT.repeat.set(1, 6);
  for (const x of ESC) {
    const e = new THREE.Group(); e.position.set(x, 0, z0); g.add(e);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(2.0, len), std(0xffffff, { map: stepT, roughness: 0.6, metalness: 0.4 })); belt.rotation.x = -Math.PI / 2 + ang; belt.position.set(0, PODIUM / 2 + 0.05, -L / 2); e.add(belt);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.6, len), dark); body.rotation.x = ang; body.position.set(0, PODIUM / 2 - 0.3, -L / 2); body.castShadow = true; e.add(body);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, len), glass); b.rotation.x = ang; b.position.set(s * 1.1, PODIUM / 2 + 0.6, -L / 2); e.add(b); const h = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, len), dark); h.rotation.x = ang; h.position.set(s * 1.1, PODIUM / 2 + 1.12, -L / 2); e.add(h); }
    for (let k = 0; k <= 12; k += 2) obstacles.push({ x, z: z0 - k, r: 1.6 });
  }
  // 화면: 가로 다리 1 + 타워 둘의 세로 화면
  const screens = [];
  const mkScreen = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 }); const s = { c, g: c.getContext('2d'), t, m }; screens.push(s); return s; };
  const tz = z0 - 6;
  for (const T of TOWERS) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(4, T.h, 4), std(0x2a2e38, { roughness: 0.5, metalness: 0.3 })); tw.position.set(T.x, T.h / 2, tz); tw.castShadow = true; g.add(tw);
    const s = mkScreen(128, Math.round(128 * (T.h - 2) / 3.6)); const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, T.h - 2), s.m); p.position.set(T.x, T.h / 2, tz + 2.02); g.add(p);
    obstacles.push({ x: T.x, z: tz, r: 2.9 });
  }
  // 비스듬한 다리: 왼쪽 타워 위쪽에서 오른쪽 타워 위쪽으로 (높이가 다르다)
  const bs = mkScreen(1024, 96), x0 = TOWERS[0].x + 2, x1 = TOWERS[1].x - 2, y0 = TOWERS[0].h - 3.2, y1 = TOWERS[1].h - 3.2, BH = 2.6;
  const bg = new THREE.PlaneGeometry(x1 - x0, BH, 16, 1), bp = bg.attributes.position;
  for (let i = 0; i < bp.count; i++) { const u = (bp.getX(i) + (x1 - x0) / 2) / (x1 - x0); bp.setY(i, bp.getY(i) + y0 + (y1 - y0) * u); bp.setX(i, bp.getX(i) + (x0 + x1) / 2); }
  bg.computeVertexNormals();
  const bridge = new THREE.Mesh(bg, bs.m); bridge.position.z = tz + 0.4; g.add(bridge);
  const frame = new THREE.Mesh(bg.clone(), dark); frame.scale.set(1, 1.12, 1); frame.position.z = tz + 0.25; g.add(frame);
  // 화면 그림: 흐르는 색 물결 + '오늘의 그림' 같은 짧은 글 (실제 광고 없음)
  const FONT = '"Jua", "Noto Sans KR", sans-serif';
  let t = 0, acc = 0;
  const draw = () => {
    for (const [i, s] of screens.entries()) {
      const { g: x, c } = s, W = c.width, H = c.height;
      const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, `hsl(${(200 + t * 12 + i * 40) % 360},70%,22%)`); gr.addColorStop(1, `hsl(${(260 + t * 12 + i * 40) % 360},70%,30%)`); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      for (let k = 0; k < 7; k++) { x.strokeStyle = `hsla(${(170 + k * 25 + t * 20) % 360},90%,65%,0.8)`; x.lineWidth = Math.max(3, H / 24); x.beginPath(); for (let px = 0; px <= W; px += 8) { const py = H * (0.15 + k * 0.12) + Math.sin(px * 0.02 + t * 0.8 + k) * H * 0.06; if (px) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
      if (s === bs) { x.fillStyle = '#fff'; x.font = `52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(['오늘의 그림', '역 앞 버스킹', '화혜목'][Math.floor(t / 8) % 3], W / 2 + Math.sin(t * 0.2) * 120, H / 2); }
      s.t.needsUpdate = true;
    }
  };
  draw();
  return { update(dt) { t += dt; acc += dt; if (acc > 0.12) { acc = 0; draw(); } } };
}

/** 플라워 포토존: 꽃으로 덮인 아치 + 둥근 꽃 화단 (늦가을이라 국화빛) */
function photoZones(obstacles) {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#2e4a24'; x.fillRect(0, 0, 256, 256);
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pal = ['#f2c14e', '#e8833a', '#f4e9d0', '#d8566a', '#b56bc4'];
  for (let i = 0; i < 900; i++) { x.fillStyle = pal[(r() * pal.length) | 0]; x.beginPath(); x.arc(r() * 256, r() * 256, 2 + r() * 4, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1);
  const flowers = std(0xffffff, { map: t, roughness: 0.9, emissive: 0x2a1a10, emissiveIntensity: 0.3 });
  for (const p of PHOTO) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.38, 10, 32, Math.PI), flowers); arch.position.set(p.x, 0, p.z); arch.castShadow = true; g.add(arch);
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.45, 28, 1, false), [std(0x7d7b78), flowers, std(0x7d7b78)]); bed.position.set(p.x, 0.22, p.z - 1.6); bed.scale.set(1, 1, 0.45); g.add(bed);
    obstacles.push({ x: p.x - 2.4, z: p.z, r: 0.6 }, { x: p.x + 2.4, z: p.z, r: 0.6 }, { x: p.x, z: p.z - 1.6, r: 1.4 });
  }
  return g;
}

/** 큰길 가 버스 정류장(지붕·의자·노선 판)과 택시 승강장 표지 */
function stops(obstacles) {
  const g = new THREE.Group(), steel = std(0x5c626c, { metalness: 0.5, roughness: 0.4 }), glass = new THREE.MeshStandardMaterial({ color: 0xbfd6e6, transparent: true, opacity: 0.3, depthWrite: false });
  const sign = (text, bg, fg, w = 256) => { const c = document.createElement('canvas'); c.width = w; c.height = 96; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, 96); x.fillStyle = fg; x.font = '54px "Jua", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, side: THREE.DoubleSide }); };
  { const x0 = -34, z0 = 31.4;      // 버스 정류장: 큰길을 보는 지붕
    box(g, 7, 0.12, 2.2, steel, x0, 2.7, z0, { cast: true }); for (const s of [-1, 1]) box(g, 0.1, 2.7, 0.1, steel, x0 + s * 3.3, 1.35, z0 - 0.9);
    box(g, 6.6, 1.8, 0.04, glass, x0, 1.5, z0 - 1.0); box(g, 4, 0.08, 0.5, std(0x6b4a32), x0, 0.48, z0 - 0.6);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), sign('버스', '#2f6fb6', '#ffffff')); p.position.set(x0 + 3.6, 2.4, z0 + 0.2); g.add(p);
    obstacles.push({ x: x0, z: z0 - 0.6, r: 1.2 }, { x: x0 - 2.5, z: z0 - 0.6, r: 1.2 }, { x: x0 + 2.5, z: z0 - 0.6, r: 1.2 }); }
  { const x0 = 36, z0 = 31.8;      // 택시 승강장
    g.add(taxiSign(x0, 0, z0, 0, { glow: 0.55 }));      // R12: 택시 그림 + '택시 TAXI' (모든 맵 같은 표지판)
    obstacles.push({ x: x0, z: z0, r: 0.4 }); }
  return g;
}

/** 건너편 상가 줄: 상해문 양옆 차이나타운 상가, 그 밖은 초량 큰길 상가·숙박 건물. 그림 속 빈 간판 틀에 코드 간판 */
function buildAcross(scene) {
  const out = { signs: null };
  const ZF = ROAD.z1 + 7.6, ROT = Math.PI;      // 앞면이 광장(-z)을 본다
  const sets = [];
  // 같은 줄을 [시작 x(큰 쪽) → 작은 쪽] 으로 놓는다 (광장에서 보면 그림 왼쪽이 +x)
  const layout = (T, xa, flipOrder = false) => {
    const tot = T.blocks.reduce((s, b) => s + b.r[2] - b.r[0], 0); let ux = 0, cx = xa;
    const order = T.blocks.map((b, i) => ({ b, i, u0: 0 })); let acc = 0; for (const o of order) { o.u0 = acc / tot; acc += o.b.r[2] - o.b.r[0]; o.u1 = acc / tot; }
    const list = flipOrder ? order.slice().reverse() : order, blocks = [], signs = [];
    for (const { b, u0, u1 } of list) {
      const w = (b.r[2] - b.r[0]) * T.mPerPx, x = cx - w / 2, z = ZF + ((b.r[1] * 7) % 3);
      blocks.push({ u0, u1, flip: flipOrder, x, z, rot: ROT, d: 12 + ((b.r[0] * 3) % 6), y: 0.16, _w: w });
      const mid = (b.r[0] + b.r[2]) / 2;
      for (const s of b.signs) {
        const sx0 = Math.max(b.r[0], s.r[0]), sx1 = Math.min(b.r[2], s.r[2]);
        let lx = ((sx0 + sx1) / 2 - mid) * T.mPerPx; if (flipOrder) lx = -lx;
        signs.push({ type: 'h', x: x - lx, y: 0.16 + (T.base - (s.r[1] + s.r[3]) / 2) * T.mPerPx, z: z - 0.05, rot: ROT, w: (sx1 - sx0) * T.mPerPx, h: (s.r[3] - s.r[1]) * T.mPerPx * 1.05, word: s.word, c: s.c });
      }
      cx -= w + 0.6; ux += 1;
    }
    void ux;
    return { blocks, signs, end: cx };
  };
  const ctR = layout(CHINATOWN, GATE.x + 6 + 39.6);      // 상해문 오른쪽(+x) 차이나타운: x 21.6 → 상해문 오른쪽 기둥(-18)
  const ctL = layout(CHINATOWN, GATE.x - 6.5, true);             // 상해문 왼쪽(-x)
  const crR = layout(CHORYANG, 150), crR2 = layout(CHORYANG, crR.end - 1, true);
  const crL = layout(CHORYANG, ctL.end - 1);
  // 초량 줄이 차이나타운 자리를 넘지 않게: 오른쪽 초량 줄은 차이나타운 시작(x 14) 앞에서 자른다
  const keep = (L, xMin, xMax) => { const blocks = L.blocks.filter((b) => b.x - b._w / 2 > xMin && b.x + b._w / 2 < xMax); return { blocks, signs: L.signs.filter((s) => blocks.some((b) => Math.abs(s.x - b.x) < b._w / 2 + 0.5)) }; };
  const right = [keep(crR, 22.5, 200), keep(crR2, 22.5, 200)], left = [keep(crL, -200, ctL.end + 0.5)];
  const ct = [ctR, ctL], cr = [...right, ...left];
  const allSigns = [...ct.flatMap((s) => s.signs), ...cr.flatMap((s) => s.signs)];
  buildShopBlocks({ image: TEX2('chinatown'), mPerPx: CHINATOWN.mPerPx / 2, srcW: CHINATOWN.blocks.reduce((s, b) => s + b.r[2] - b.r[0], 0) * 2, blocks: ct.flatMap((s) => s.blocks), seed: 71, selfLit: 0.5 }).then((r) => scene.add(r.group)).catch(() => {});
  buildShopBlocks({ image: TEX2('choryang'), mPerPx: CHORYANG.mPerPx / 2, srcW: CHORYANG.blocks.reduce((s, b) => s + b.r[2] - b.r[0], 0) * 2, blocks: cr.flatMap((s) => s.blocks), seed: 73, selfLit: 0.5 }).then((r) => scene.add(r.group)).catch(() => {});
  const sg = buildSigns(allSigns, { glow: 0.85 }); scene.add(sg.mesh); out.signs = sg; out.count = allSigns.length;
  void sets;
  return out;
}
const TEX2 = (n) => `assets/busanstation/${n}${QUALITY.light ? '_2k' : ''}.webp`;      // R11: webp (png 의 약 1/16, 화면은 같다)

/** 상해문: 붉은 기둥 넷(가운데 칸이 넓다), 금빛 테두리 현판 '上海門', 겹지붕(가운데가 높고 처마 끝이 들린다) */
function shanghaiGate() {
  const g = new THREE.Group(); g.position.set(GATE.x, 0.16, GATE.z); g.rotation.y = Math.PI;      // 광장 쪽을 본다
  const red = std(0xa8231c, { roughness: 0.55, emissive: 0x3a0806, emissiveIntensity: 1 }), gold = std(0xd9a93c, { roughness: 0.4, metalness: 0.5 }), tile = std(0x4a7a70, { roughness: 0.5, emissive: 0x142824, emissiveIntensity: 1 }), beam = std(0x2a7a6c, { roughness: 0.6, emissive: 0x0c2622, emissiveIntensity: 1 });      // 밤에도 기와빛이 읽히게 조금 스스로 밝다
  const col = (x, h) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, h, 14), red); c.position.set(x, h / 2, 0); c.castShadow = true; g.add(c); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.5, 14), std(0x9a9488)); b.position.set(x, 0.25, 0); g.add(b); };
  col(-2.6, 7.2); col(2.6, 7.2); col(-6, 5.6); col(6, 5.6);
  const bx = (w, h, d, m, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  bx(6.2, 0.6, 0.7, beam, 0, 6.9, 0); bx(6.2, 0.25, 0.75, red, 0, 6.45, 0);      // 가운데 칸 들보
  for (const s of [-1, 1]) { bx(3.8, 0.5, 0.6, beam, s * 4.3, 5.35, 0); bx(3.8, 0.2, 0.65, red, s * 4.3, 4.95, 0); }
  // 현판
  const c = document.createElement('canvas'); c.width = 384; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#1d3f6e'; x.fillRect(0, 0, 384, 128); x.strokeStyle = '#e2b54a'; x.lineWidth = 10; x.strokeRect(6, 6, 372, 116);
  x.fillStyle = '#f0c55a'; x.font = 'bold 84px "Noto Serif KR", "Noto Sans KR", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('上海門', 192, 68);
  const pt = new THREE.CanvasTexture(c); pt.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.87), new THREE.MeshStandardMaterial({ map: pt, emissiveMap: pt, emissive: 0xffffff, emissiveIntensity: 0.35 }));
  plaque.position.set(0, 7.75, 0.42); g.add(plaque); bx(2.8, 1.05, 0.1, gold, 0, 7.75, 0.34);
  // 지붕: 네모뿔을 납작하게, 처마 네 귀를 들어 올린다
  const roof = (w, d, h, y) => {
    const geo = new THREE.CylinderGeometry(0.35, 1, h, 4, 1).rotateY(Math.PI / 4); geo.scale(w / Math.SQRT2 * 1.0, 1, d / Math.SQRT2);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const cx = Math.abs(p.getX(i)) / (w / 2), cz = Math.abs(p.getZ(i)) / (d / 2); p.setY(i, p.getY(i) + 0.45 * Math.min(cx, 1) * Math.min(cz, 1) * 2); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, tile); m.position.y = y + h / 2; m.castShadow = true; g.add(m);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.18, 0.22), gold); ridge.position.y = y + h + 0.05; g.add(ridge);
  };
  roof(7.4, 2.2, 1.5, 7.2); roof(4.4, 1.8, 1.0, 5.6);
  const r2 = g.children[g.children.length - 2]; r2.position.x = -4.3; const r2r = g.children[g.children.length - 1]; r2r.position.x = -4.3;
  roof(4.4, 1.8, 1.0, 5.6); g.children[g.children.length - 2].position.x = 4.3; g.children[g.children.length - 1].position.x = 4.3;
  // 처마 아래 붉은 등 넷 (가로등 빛을 받아 은은하게)
  const lantern = new THREE.MeshStandardMaterial({ color: 0xc8281e, emissive: 0xff5a32, emissiveIntensity: 1.2 });
  for (const lx of [-4.6, -1.4, 1.4, 4.6]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8).scale(1, 1.25, 1), lantern); l.position.set(lx, lx * lx > 4 ? 4.4 : 5.9, 0.35); g.add(l); }
  return g;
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
