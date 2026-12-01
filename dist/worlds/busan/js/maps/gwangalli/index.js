import * as THREE from 'three';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { makeStageFloor } from '../../stage.js';
import { buildBridge } from './bridge.js';
import { buildSea, buildFoam, buildSand, buildFootprints, bendOf } from '../../beach.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyNight, rng } from '../../util.js';
import { place, setRenderer, updateBuildings } from '../../buildings.js';
import { buildLaneTraffic } from '../../vehicles.js';
import { taxiSign } from '../../taxi.js';
import { buildShopBlocks, buildSigns, signsForBlocks, windowTexture, boxBuilding } from '../../streetfront.js';
import { buildPalms } from '../../palms.js';
import { MINRAK } from './minrak.js';
import { hangoutKit, membersFrom, MAT, fadeThrough, inZone } from '../../hangout.js';

/*
 * 광안리 해변 (노을, 고정).
 *
 * 배치 (게임 좌표: -z = 바다, +z = 육지, +x = 해 지는 쪽(서·남서))
 *  - 실제: 광안리 해변은 남동쪽 만을 향해 반달 모양으로 1.4km, 모래사장 폭 25~110m(가운데 약 48m로 넓힘). 광안대교가 만 입구를 가로지른다.
 *    해는 오른쪽(서·남서, 남천동·이기대 쪽)으로 진다. 다리 너머 왼쪽 멀리 해운대 마린시티 초고층.
 *  - 모래사장 z -52(물가) ~ 2, 폭 약 50m. 마른 모래는 평평(높이 0), 물가 12m는 바다 쪽으로 낮아진다
 *  - 계단식 호안 z 2~8 (네 단, 한 단 0.4m), 산책로 z 8~16 (높이 1.6, 점토 블록·인공 야자수), 해안도로 z 16~30 (4차로, 차가 붐빈다), 건너편 인도, 건물 줄 z 35~
 *  - R07 정합성: 반달로 휘는 해변, 부피 있는 상가 줄 + 간판, 뒷줄 중·고층(서면 모델 재사용), 양 끝(남천동 아파트 단지 / 민락 회센터·수변공원), 파라솔 줄·선베드
 *  - 광안대교: 현수교 가운데가 물가에서 약 0.8km 앞, 살짝 오른쪽. 다리는 오른쪽 앞에서 왼쪽 뒤로 비스듬히 지난다
 *    (R04: 1.15km → 0.8km. 근거: 해변 앞줄 숙소들의 '광안대교까지 0.88km' 표기(물가에서 약 100m 뒤) + 해변 사진에서 주탑이 화면 높이의 약 1/6로 보임.
 *     게임 화각(세로 58도)이 휴대폰 사진(가로 약 70도)보다 넓어 실제 거리에선 작아 보이므로 실제보다 조금 더 당겼다)
 *  - 버스킹 무대 2: 해변 계단 앞(기타), 모래사장 위(건반) — 나무 데크
 *  - 이동 지점: 산책로 위 택시 정류장
 */
const Q = new URLSearchParams(location.search);
const TEX = (n, ext = 'jpg') => `assets/gwangalli/${n}${QUALITY.light ? '_2k' : ''}.${ext}`;
const WATER = -0.6;
const SUN = new THREE.Vector3(0.83, 0.075, -0.56).normalize();      // 해: 오른쪽 앞(서·남서), 지평선 위 약 4도
const BEACH = { x0: -132, x1: 132 };
const STEP = { z0: 2, d: 1.5, h: 0.4, n: 4 };      // 계단식 호안
const PROM = { z0: 8, z1: 16, y: 1.6 };
const TAXI_GAP = [56.5, 60.5];      // R14: 산책로 뒤 돌 턱을 끊는 자리 (택시가 서는 x 58.5 앞)
const ROAD = { z0: 16, z1: 30 };      // 해안도로 4차로 (바다 쪽 2차로는 -x 방향, 건너편 2차로는 +x 방향: 오른쪽 통행)
const ARRIVE_AT = { x: -6, z: -48.6, face: Math.PI - 0.42 };      // 도착 자리: 물가. 바다를 보되 조금 오른쪽(해·다리 사이)
const STAGES = [{ x: -22, z: -2.6, a: 0 }, { x: 34, z: -24, a: 0 }];
/* 반달 해변 (R07): 걷는 구간(가운데 약 260m)은 거의 곧고, 그 밖에서 해변·산책로·도로·건물 줄이 함께 바다 쪽으로 휜다.
 * 실제 해변 1.4km 의 양 끝이 만 쪽으로 휘어 들어가는 모양을 보이는 만큼만 (x 300m 에서 약 28m, 470m 에서 약 96m) */
const BEND = { x0: 100, k: 0.0007 };
const bz = bendOf(BEND), bzd = (x) => Math.sign(x) * 2 * BEND.k * Math.max(Math.abs(x) - BEND.x0, 0);      // 휜 양, 휜 기울기
const SAND = { x0: -300, x1: 430 };      // 모래사장 끝: 왼쪽(동, 민락)은 수변공원, 오른쪽(서, 남천동)은 멀리까지
const PARK = { x0: -470, x1: -300 };      // 민락수변공원 (바다 쪽 계단식 공원)
/* 경계 (R09): 산책로(높이 1.6)에서 모래 쪽으로 나온 전망 데크와 모래로 내려가는 경사로 */
const DECKS = [-105, -70, 20, 98].map((x) => ({ x, w: 9, z0: 1.0, open: x === 20 }));      // R13: 가운데 데크(x 20)는 앞 난간을 빼고 걸터앉는 끝으로 (다리를 늘어뜨리고 대교를 본다)      // 데크: 폭 9m, 산책로 끝(z 8)에서 모래 쪽 z 1.0 까지 (7m 내밀기)
const RAMPS = [{ x: -88 }, { x: 80 }].map((r) => ({ ...r, w: 2.6, z0: -8, z1: PROM.z0 }));      // 경사로: 폭 2.6m, 길이 16m (기울기 1:10)
const inDeck = (x, zs) => DECKS.find((d) => Math.abs(x - d.x) <= d.w / 2 && zs >= d.z0 && zs < PROM.z0);
const inRamp = (x, zs) => RAMPS.find((r) => Math.abs(x - r.x) <= r.w / 2 && zs >= r.z0 && zs < r.z1);

/** 모래 높이: 마른 모래는 0, 물가 쪽으로 내려간다 (z -40 → -52 에서 -0.75). x 를 주면 휜 물가를 따른다 */
export const sandY = (z, x = 0) => { z += bz(x); return z >= -40 ? 0 : z >= -52 ? -0.75 * ((-40 - z) / 12) ** 1.3 : -0.75 - (-52 - z) * 0.08; };
function groundY(x, z) {
  const zs = z + bz(x);
  if (inDeck(x, zs)) return PROM.y;
  const rp = inRamp(x, zs); if (rp) { const ry = PROM.y * (zs - rp.z0) / (rp.z1 - rp.z0); if (zs < STEP.z0) return Math.max(ry, sandY(z, x)); return Math.max(ry, Math.min(STEP.n, Math.floor((zs - STEP.z0) / STEP.d) + 1) * STEP.h); }
  if (zs < STEP.z0) { const st = STAGES.find((s) => Math.hypot(x - s.x, z - s.z) < 2.9); return st ? 0.08 : sandY(z, x); }
  if (zs < PROM.z0) return Math.min(STEP.n, Math.floor((zs - STEP.z0) / STEP.d) + 1) * STEP.h;
  return PROM.y;
}

/* 노을: 위는 보랏빛 파랑, 가운데 분홍, 지평선 주황. 해 진 쪽(오른쪽)이 가장 밝다 */
const TOD = {
  top: 0x3b3f7e, mid: 0xc9788c, bot: 0xf2a066,
  glow: { dir: [SUN.x, SUN.z], color: 0xffa04a, power: 3.2, k: 1.25 },
  sun: 0xffc69a, sunI: 2.4, dir: [SUN.x, 0.17, SUN.z],      // 해가 낮아 그림자가 길다 (실제 해보다는 조금 높여 화면을 덮지 않게)
  hemiS: 0xd2aac2, hemiG: 0x8a7068, hemiI: 1.35,
  fog: 0xe0a07e, fogNear: 140, fogFar: 2200,
  exp: 1.0, bloom: 0.55, night: 0.25,
};

/* 시민 18명 */
const CROWD = {
  walkers: [
    // 물가를 거니는 사람
    { type: '01', variant: 0, zone: 'shore' }, { type: '02', variant: 1, zone: 'shore' }, { type: '06', variant: 2, zone: 'shore' },
    { type: '03', variant: 0, zone: 'shore' }, { type: '05', variant: 2, zone: 'shore', slow: true }, { type: '07', variant: 1, zone: 'shore' },
    // 모래사장을 거니는 사람
    { type: '01', variant: 2, zone: 'sand' }, { type: '04', variant: 0, zone: 'sand', slow: true }, { type: '06', variant: 1, zone: 'sand' }, { type: '02', variant: 2, zone: 'sand' }, { type: '05', variant: 1, zone: 'sand' },
    // 계단에 앉아 노을을 보는 사람 (자리 고정)
    { type: '03', variant: 1, zone: 'sit', sx: -48, sk: 1 }, { type: '04', variant: 2, zone: 'sit', sx: -41, sk: 2, slow: true }, { type: '07', variant: 0, zone: 'sit', sx: 8, sk: 1 }, { type: '02', variant: 0, zone: 'sit', sx: 62, sk: 2 },
    // 산책로를 걷는 사람
    { type: '06', variant: 0, zone: 'prom' }, { type: '01', variant: 1, zone: 'prom' }, { type: '04', variant: 1, zone: 'prom', slow: true },
  ],
  players: [{ type: '05', variant: 0, gear: 'guitar' }, { type: '07', variant: 2, gear: 'keys' }],
  y: 0,
  yAt: (x, z) => groundY(x, z),
  pick(w, ring, rand) {
    if (w.zone === 'sit') return { x: w.sx, z: STEP.z0 + (w.sk - 0.5) * STEP.d + 0.3 - bz(w.sx) };
    if (w.zone === 'shore') { const x = BEACH.x0 + 10 + rand() * (BEACH.x1 - BEACH.x0 - 20); return { x, z: -47 + rand() * 4 - bz(x) }; }
    if (w.zone === 'prom') { const x = BEACH.x0 + 6 + rand() * (BEACH.x1 - BEACH.x0 - 12); return { x, z: 10 + rand() * 3 - bz(x) }; }      // 산책로 뒤쪽은 야자수·화단 자리라 앞쪽 3m 를 걷는다
    for (let k = 0; k < 8; k++) {      // 모래사장: 파라솔 줄은 피한다
      const x = BEACH.x0 + 15 + rand() * (BEACH.x1 - BEACH.x0 - 30), z = -36 + rand() * 30;
      if (!inParasols(x, z) || k === 7) return { x, z: z - bz(x) };
    }
  },
  gathers: (w) => w.zone !== 'prom',      // 계단에 앉은 사람도 일어나 모인다 (가까워서)
  pauseFace: (w) => (w.zone === 'sit' || w.zone === 'shore' ? Math.PI : null),      // 앉은 사람·물가 사람은 바다(노을)를 본다
  arrive(w) {
    if (w.zone === 'sit') return { pause: 1e9, mode: 'sit' };
    if (w.zone === 'shore') return { pause: 2 + Math.random() * 6, mode: Math.random() < 0.4 ? 'watch' : null };
    return { pause: 1 + Math.random() * 4 };
  },
  keep(w) { w.x = Math.max(BEACH.x0 + 2, Math.min(BEACH.x1 - 2, w.x)); },
  walkable: (x, z) => x > BEACH.x0 + 4 && x < BEACH.x1 - 4 && z + bz(x) > -49 && z + bz(x) < -1,      // 관객을 무대 쪽으로 옮겨 놓아도 되는 곳 (모래사장)
  longShadow: { dir: [-SUN.x, -SUN.z], len: 6.5 },      // 해가 낮아 사람 그림자가 육지 쪽으로 길게
};

/* 모래사장 파라솔 줄 (여름 대여 파라솔): 물가와 평행하게 두 줄씩, 무대 둘레와 물가 길·계단 앞 길은 비운다 */
const PARASOL = { rows: [-13, -18.5], step: 4.6, spans: [[-126, -36], [-10, 20], [48, 126]] };
function inParasols(x, z) { return PARASOL.spans.some(([a, b]) => x > a - 2 && x < b + 2) && z > -21.5 && z < -10; }

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
function loadTex(url, srgb = true) { const t = new THREE.TextureLoader().load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function box(g, w, h, d, m, x, y, z, o = {}) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = !!o.cast; me.receiveShadow = o.recv !== false; g.add(me); return me; }
/** 해안을 따라 휘는 긴 상자 (x0~x1, 곧은 좌표의 z0~z1). 8m 마다 마디를 두어 휜 물가를 따른다 */
function bentBox(g, x0, x1, y0, y1, z0, z1, m, o = {}) {
  const w = x1 - x0, seg = Math.max(1, Math.round(w / 8));
  const geo = new THREE.BoxGeometry(w, y1 - y0, z1 - z0, seg, 1, 1).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - bz(p.getX(i)));
  if (o.uvScale) { const u = geo.attributes.uv, n = geo.attributes.normal; for (let i = 0; i < u.count; i++) { const L = Math.abs(n.getY(i)) > 0.5 ? [w, z1 - z0] : Math.abs(n.getX(i)) > 0.5 ? [z1 - z0, y1 - y0] : [w, y1 - y0]; u.setXY(i, u.getX(i) * L[0] / o.uvScale, u.getY(i) * L[1] / o.uvScale); } }
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, m); me.castShadow = !!o.cast; me.receiveShadow = true; g.add(me); return me;
}
/** 곧은 좌표 (x, zs) → 휜 해안 위 자리와, 바다를 보는 방향 */
const onCoast = (x, zs) => ({ x, z: zs - bz(x), rot: Math.PI + Math.atan(bzd(x)) });

/* 간판 글자: 일반 단어만 (상호·상표 없음) */
const WORDS = ['카페', '횟집', '치킨', '호프', '편의점', '노래방', '숙박', '베이커리', '조개구이', '수제버거', '생맥주', '브런치', '디저트', '와인바', '분식', '아이스크림', '오션뷰 카페', '게스트하우스', '약국', '펍', '포차', '피자'];

function build(api) {
  const { scene, quality, renderer } = api;
  const env = buildSky(scene, TOD, { shadowSize: quality.shadowSize, span: 70 });
  env.sun.shadow.bias = -0.0006;
  applyNight(TOD.night);      // 차 전조등·간판처럼 밤낮으로 밝기가 바뀌는 재질을 노을 밝기로
  setRenderer(renderer, scene);
  const statics = [], obstacles = [];
  const add = (o) => { scene.add(o); statics.push(o); return o; };

  /* ---------- 해 ---------- */
  const sunTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,250,230,1)'); rg.addColorStop(0.16, 'rgba(255,226,170,1)'); rg.addColorStop(0.3, 'rgba(255,170,90,0.45)'); rg.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: new THREE.Color(1.8, 1.5, 1.2), fog: false, depthWrite: false, transparent: true }));
  sun.position.copy(SUN).multiplyScalar(1100); sun.scale.setScalar(170); sun.renderOrder = -0.9;
  scene.add(sun);
  scene.add(clouds());

  /* ---------- 바다 + 거품 (반달로 휜 물가) ---------- */
  const sea = buildSea({ level: WATER, sunDir: SUN, sky: { top: TOD.top, mid: TOD.mid, bot: TOD.bot, glow: 0xff9a50, sun: 0xffd2a0, deep: 0x3a3a5c }, fog: { color: TOD.fog, far: 2600 }, shore: { z: -50.1, w: 4.5 }, bend: BEND });      // 엔진 공용 js/beach.js
  scene.add(sea.mesh);
  const foam = buildFoam({ x0: SAND.x0, x1: SAND.x1, z0: -57.6, z1: -46.6,      /* R10: 끝선이 물이 끝나는 곳(z -50.1) 앞뒤 2m 안에서만 오간다 (예전엔 모래 위 7m 까지 올라 떠 보였다) */ yAt: sandY, bend: BEND, breakup: [0.07, 0.05, 0.45] });      // R08: 잘게 끊긴 끝선이 멀리서 모래 위 차선처럼 보였다 → 길게 이어지고 가끔 끊긴다
  scene.add(foam.mesh);

  /* ---------- 모래: 마른 모래(밝은 금빛) → 분명한 경계 → 젖은 모래(어둡게 노을을 비춤, 얕은 물웅덩이) ---------- */
  const sand = buildSand({ x0: SAND.x0, x1: SAND.x1, repeat: [42 * (SAND.x1 - SAND.x0) / 420, 9], yAt: sandY, bend: BEND, wetZ: -43.6, tint: 0xfff0c4, base: '#f2daa8', wetMul: 0.55, wetTint: [0.92, 0.8, 0.88], reflect: 0.3, specWet: 0.14,      /* R05: 젖은 모래에 비친 해가 하얗게 번지지 않게 (반사는 남김) */ sky: { hor: TOD.bot, mid: TOD.mid, glow: 0xff9a50, sunDir: SUN } });
  scene.add(sand.mesh);
  /* 발자국: 이유 있는 자리에만 — 물가를 따라 걸은 줄, 무대 둘레(관객이 선 자리), 계단 앞(오르내린 자리) */
  const prints = buildFootprints({
    yAt: (x, z) => groundY(x, z),
    trails: [
      { pts: [[-70, -45.5], [-40, -46.8], [-12, -45.6], [4, -46.4], [30, -45.2], [58, -46.6], [90, -45.8]] },
      { pts: [[-60, -44.6], [-30, -45.2], [0, -44.4], [25, -45.0]] },
      { pts: [[-22, 1.6], [-20, -8], [-14, -22], [-6, -36], [2, -44]] },
      { pts: [[34, 1.6], [34.5, -10], [34, -20.5]] },
    ],
    spots: [
      ...STAGES.map((st) => ({ x: st.x, z: st.z, r0: 3.4, r1: 7, n: 70 })),
      ...[-48, -41, 8, 26, 62].map((x) => ({ x, z: 0.6, r0: 0, r1: 1.8, n: 14 })),
    ],
    color: 0x5e4034, opacity: 0.62,
  });
  if (prints) scene.add(prints);

  /* ---------- 계단식 호안 · 산책로(점토 블록) · 해안도로 · 건너편 인도 — 모두 해안을 따라 휜다 ---------- */
  const asphalt = std(0x3a363c, { roughness: 0.92 });
  const shore = new THREE.Group();
  /* 계단식 호안 (R04): 단마다 밝은 윗면 / 어두운 앞면 / 노을빛 받는 모서리 */
  const stepTop = std(0xffffff, { map: stoneTex('top'), roughness: 0.88 });
  const stepFront = std(0xffffff, { map: stoneTex('front'), roughness: 0.92 });
  for (const t of [stepTop.map, stepFront.map]) t.repeat.x = (SAND.x1 - SAND.x0 + 20) / 8;
  for (let k = 0; k < STEP.n; k++) {
    const z0 = STEP.z0 + k * STEP.d, z1 = k === STEP.n - 1 ? PROM.z0 : z0 + STEP.d;
    bentBox(shore, SAND.x0, SAND.x1 + 20, 0, (k + 1) * STEP.h, z0, z1, [stepFront, stepFront, stepTop, stepTop, stepFront, stepFront], { cast: true });
  }
  /* 산책로: 점토 블록 (붉은 갈색 벽돌을 엇갈려 깐 무늬, 군데군데 짙은 블록) — 예전 매끈한 띠 대신 */
  const paveMat = std(0xffffff, { map: paverTex('clay'), roughness: 0.9 });
  bentBox(shore, SAND.x0, SAND.x1 + 20, 0, PROM.y, PROM.z0, PROM.z1, [stepFront, stepFront, paveMat, paveMat, stepFront, stepFront], { uvScale: 4 });
  bentBox(shore, -640, 480, 0, 1.5, ROAD.z0, ROAD.z1, asphalt);
  const walkMat = std(0xffffff, { map: paverTex('grey'), roughness: 0.9 });
  bentBox(shore, -640, 480, 0, 1.62, ROAD.z1, 34.5, [stepFront, stepFront, walkMat, walkMat, stepFront, stepFront], { uvScale: 4 });      // 건너편 인도 (회색 블록)
  bentBox(shore, -640, 480, 0, 1.6, 34.5, 260, std(0x6f6862, { roughness: 0.95 }));      // 건물 뒤 땅
  // 차선: 가운데 노란 겹선, 같은 방향 차로 사이 흰 점선 (휜 길을 따라)
  const white = std(0xd8d2c0, { emissive: 0x201c14 }), yellow = std(0xd9a932, { emissive: 0x2a1c08 });
  const dash = (m, x, zs, len, wd) => { const c = onCoast(x, zs), me = box(shore, len, 0.02, wd, m, c.x, 1.51, c.z); me.rotation.y = c.rot - Math.PI; };
  for (let x = -470; x < 470; x += 10) { dash(white, x, 19.5, 4.5, 0.16); dash(white, x, 26.5, 4.5, 0.16); }
  for (let x = -470; x < 470; x += 6) { dash(yellow, x, 22.85, 6.05, 0.13); dash(yellow, x, 23.15, 6.05, 0.13); }
  for (const [xa, xb] of [[SAND.x0, TAXI_GAP[0]], [TAXI_GAP[1], SAND.x1 + 20]]) bentBox(shore, xa, xb, PROM.y, PROM.y + 0.55, PROM.z1 - 0.37, PROM.z1 - 0.02, [stepFront, stepFront, stepTop, stepTop, stepFront, stepFront], { cast: true });      // R14: 택시 정류장 앞 4m 는 끊어 보도에서 택시까지 걸어간다 (끊긴 끝은 상자 마구리 면으로 마감)      // 산책로 뒤 낮은 돌 턱 (R08: 호안 계단과 같은 돌 결)
  add(shore);

  /* ---------- 민락수변공원 (왼쪽 끝, 동): 바다 쪽으로 내려가는 계단식 공원, 바닥은 색 블록 ---------- */
  const park = new THREE.Group(), parkMat = std(0xffffff, { map: paverTex('color'), roughness: 0.9 });
  bentBox(park, PARK.x0, PARK.x1, -1, PROM.y, -14, PROM.z1, [stepFront, stepFront, parkMat, parkMat, stepFront, stepFront], { uvScale: 5 });
  for (let k = 0; k < 5; k++) bentBox(park, PARK.x0, PARK.x1, -1.2, PROM.y - (k + 1) * 0.46, -14 - (k + 1) * 2.2, -14 - k * 2.2, [stepFront, stepFront, stepTop, stepTop, stepFront, stepFront], { cast: true });      // 물로 내려가는 계단 (밀물 때 아래 단이 잠긴다)
  /* 공원 위: 흰 그늘막 넷과 벤치 (사람이 쉬는 자리라는 것이 멀리서도 읽히게) */
  const white2 = std(0xeeeae2, { roughness: 0.6 });
  for (let k = 0; k < 4; k++) {
    const x = -330 - k * 34, c = onCoast(x, -7), pg = new THREE.Group();      // R09: 뒤쪽에 통유리 복합상가가 들어서 그늘막은 바다 쪽으로
    for (const [px, pz] of [[-3.5, -2.5], [3.5, -2.5], [-3.5, 2.5], [3.5, 2.5]]) box(pg, 0.18, 3, 0.18, white2, px, 1.5, pz, { cast: true });
    for (let b = -2.5; b <= 2.5; b += 0.8) box(pg, 7.6, 0.12, 0.16, white2, 0, 3.05, b, { cast: true });
    box(pg, 4, 0.45, 0.5, std(0x9a8470), 0, 0.22, 0);
    pg.position.set(c.x, PROM.y, c.z); pg.rotation.y = c.rot; park.add(pg);
  }
  add(park);

  /* ---------- 가로등 · 인공 야자수 · 화단 (해변 테마거리) ---------- */
  const poleM = std(0x2f2d32, { metalness: 0.5, roughness: 0.5 }), bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(1.3) });
  const lamps = new THREE.Group();
  for (let x = BEACH.x0 + 8 - 22 * 7; x < SAND.x1; x += 22) {
    const c = onCoast(x, PROM.z1 - 1);
    box(lamps, 0.14, 5, 0.14, poleM, c.x, PROM.y + 2.5, c.z, { cast: true });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), bulbM); b.position.set(c.x, PROM.y + 5.1, c.z); lamps.add(b);
  }
  add(lamps);
  /* 야자수: 산책로 뒤쪽(도로 쪽) 줄, 가로등 사이마다 한 그루 (약 11m 간격). 둥근 화단 + 사이사이 낮은 녹지대 */
  const palmSpots = [], planter = std(0xcfc2ae, { roughness: 0.9 }), green = std(0x2c3b22, { roughness: 1 });      // 짙은 관목 색 (밝은 초록은 판처럼 튀었다, R09 더 짙게)
  const greens = new THREE.Group();
  for (let x = BEACH.x0 + 8 - 22 * 7 + 11; x < SAND.x1 - 4; x += 11) {
    if (Math.abs(x - 60) < 5) continue;      // 택시 정류장 자리
    const c = onCoast(x, PROM.z1 - 1.6), lampHere = Math.abs(((x - (BEACH.x0 + 8)) % 22 + 22) % 22) < 1;
    if (lampHere) continue;
    palmSpots.push({ x: c.x, y: PROM.y + 0.45, z: c.z, h: 6.2 + ((x * 7.3) % 1.6), rot: x * 1.7, crown: 0.95 + ((x * 3.1) % 0.2) });
    box(greens, 1.7, 0.45, 1.7, planter, c.x, PROM.y + 0.225, c.z);
    box(greens, 1.5, 0.06, 1.5, green, c.x, PROM.y + 0.47, c.z);
    obstacles.push({ x: c.x, z: c.z, r: 1.0 });
    const g2 = onCoast(x + 5.5, PROM.z1 - 1.3);      // 녹지대: 다음 야자수와의 사이 (낮은 관목 띠)
    const hedge = box(greens, 3.0, 0.32, 0.8, green, g2.x, PROM.y + 0.16, g2.z); hedge.rotation.y = g2.rot - Math.PI;
  }
  add(greens);
  const palms = buildPalms(palmSpots);
  scene.add(palms);

  /* ---------- 경계 (R09): 전망 데크 · 경사로 · 난간 · 발 씻는 곳 · 안내판 ---------- */
  scene.add(buildEdge(obstacles));

  /* ---------- 모래사장 파라솔 줄 · 공원 쪽 선베드 ---------- */
  scene.add(buildParasols());

  /* ---------- 해안도로의 차: 노을 시간이라 붐빈다 (느리게 밀렸다 섰다, 버스·택시 섞임) ---------- */
  const lane = (zs, dir) => ({ z: zs, dir, x0: -340, x1: 340, y: 1.5, bend: bz, bendD: bzd });      // 양 끝(약 340m)은 멀고 휘어 있어 차가 처음으로 돌아가도 보이지 않는다
  const traffic = buildLaneTraffic(scene, {
    lanes: [lane(17.75, -1), lane(21.25, -1), lane(24.75, 1), lane(28.25, 1)],
    perLane: QUALITY.light ? 22 : 28, vmax: 8, jam: 0.8,      /* R09: 성능 (38→28대, 정체를 조금 올려 보이는 구간은 그대로 붐빈다) */ busEvery: 7, taxiEvery: 4, routes: ['광안리 ↔ 해운대', '광안리 ↔ 서면', '수영 ↔ 남천동'], seed: 41,
  });
  const instCars = traffic.instance();

  /* ---------- 건물 줄 ----------
   * 앞줄(해안도로 건너편): 받은 광안리 가게 그림 두 장(front1 카페 줄, front3 파스텔 줄)을 건물 하나씩 잘라 부피 있는 상자로 세운다.
   *   들여쌓기·깊이를 섞고 사이를 조금 띄워 모서리에서 옆면이 보이게. 간판은 코드로 (1~2층 가로 간판, 세로 돌출 간판, 차양)
   * 뒷줄: 서면 건물 모델(3·5·9번)을 다시 쓰고 세로 면에 광안리 고층 그림(front2)에서 잘라 낸 벽을 입힌다 (js/buildings.js)
   * 더 뒤: 예전처럼 고층 그림 판 (가까이 갈 수 없는 곳) */
  const F1 = [[0.012, 0.088], [0.088, 0.171], [0.171, 0.264], [0.264, 0.368], [0.369, 0.447], [0.447, 0.521], [0.521, 0.589], [0.589, 0.677], [0.677, 0.768], [0.768, 0.84], [0.84, 0.994]];
  const F3 = [[0.004, 0.16], [0.16, 0.312], [0.312, 0.418], [0.418, 0.602], [0.602, 0.797], [0.797, 0.998]];
  const order = [
    ['f3', 0, 0], ['f3', 1, 0], ['f3', 2, 0], ['f1', 0, 0], ['f1', 1, 0], ['f1', 2, 0], ['f1', 3, 0], ['f3', 3, 0], ['f1', 4, 0], ['f1', 5, 0], ['f1', 6, 0], ['f1', 7, 0],
    ['f3', 4, 0], ['f3', 5, 0], ['f1', 8, 0], ['f1', 9, 0], ['f1', 10, 0], ['f1', 6, 1], ['f3', 2, 1], ['f1', 3, 1], ['f1', 0, 1], ['f3', 0, 1], ['f1', 8, 1],
    ['f1', 2, 1], ['f1', 9, 1], ['f3', 4, 1], ['f1', 5, 1], ['f1', 1, 1], ['f3', 1, 1], ['f1', 7, 1], ['f1', 4, 1], ['f3', 3, 1], ['f1', 10, 1], ['f3', 5, 1],
  ];
  const MPP = { f1: 26 / 535, f3: 17 / 890 };      // 그림 1px 이 몇 m (원본 크기 기준, 예전 판과 같은 크기)
  const SRCW = { f1: 3072, f3: 2560 };
  const rowR = rng(77), frontRow = { f1: [], f3: [] };
  let cx = -206;
  for (const [img, idx, flip] of order) {
    const [u0, u1] = (img === 'f1' ? F1 : F3)[idx], w = (u1 - u0) * SRCW[img] * MPP[img];
    const gap = 0.4 + rowR() * 1.8, back = rowR() * 2.6;
    const c = onCoast(cx + w / 2, 35.2 + back);
    frontRow[img].push({ u0, u1, flip: !!flip, x: c.x, z: c.z, rot: c.rot, d: 10 + rowR() * 7, y: 1.6 });
    cx += w + gap;
  }
  const signGroup = new THREE.Group(); scene.add(signGroup);
  let signs = null;
  const allBlocks = [];
  Promise.all([
    buildShopBlocks({ image: TEX('front1', 'png'), mPerPx: MPP.f1, srcW: SRCW.f1, blocks: frontRow.f1, tint: [1.0, 0.95, 0.93], frontTint: 0xf8e6dc, seed: 5 }),
    buildShopBlocks({ image: TEX('front3', 'png'), mPerPx: MPP.f3, srcW: SRCW.f3, blocks: frontRow.f3, tint: [1.0, 0.96, 0.95], frontTint: 0xf4e4e0, seed: 8 }),
  ]).then((rows) => {
    for (const r of rows) { scene.add(r.group); allBlocks.push(...r.blocks); }
    allBlocks.sort((a, b) => a.x - b.x);
    signs = buildSigns([...signsForBlocks(allBlocks, WORDS, { seed: 21 }), ...endSigns], { glow: 0.42 });
    signGroup.add(signs.mesh);
  }).catch((e) => { if (Q.has('debug')) console.error('gwangalli shops', e); });

  /* 뒷줄 중·고층: 서면 모델 3종을 돌리고 크기·외벽을 바꿔 같은 모습이 나란히 서지 않게 */
  const walls = facadeCrops();
  const BACK = [
    { x: -188, zs: 66, m: '05', w: 22, h: 44, d: 18, f: 0, r: 0 }, { x: -150, zs: 78, m: '09', w: 26, h: 58, d: 20, f: 2, r: 1 },
    { x: -108, zs: 64, m: '03', w: 20, h: 36, d: 16, f: 3, r: 0 }, { x: -64, zs: 82, m: '05', w: 24, h: 62, d: 20, f: 1, r: 2 },
    { x: -18, zs: 68, m: '09', w: 22, h: 40, d: 18, f: 3, r: 3 }, { x: 28, zs: 80, m: '03', w: 26, h: 54, d: 20, f: 0, r: 1 },
    { x: 74, zs: 66, m: '05', w: 20, h: 46, d: 16, f: 2, r: 0 }, { x: 118, zs: 84, m: '09', w: 24, h: 66, d: 22, f: 1, r: 2 },
    { x: 162, zs: 68, m: '03', w: 22, h: 38, d: 18, f: 3, r: 3 }, { x: 204, zs: 80, m: '05', w: 26, h: 56, d: 20, f: 0, r: 1 },
  ];
  for (const b of BACK) {
    const c = onCoast(b.x, b.zs), g = new THREE.Group();
    g.position.set(c.x, PROM.y, c.z); g.rotation.y = c.rot + b.r * Math.PI / 2;
    scene.add(g);
    place(g, 'buildings/' + b.m, { fit: { w: b.w, h: b.h, d: b.d }, lod: 'near', facade: [walls[b.f], 24, 1, 2] });      // 늘 모델로 (먼 상자는 모델 밖 빈 곳이 어두운 테두리로 보였다)      // 창 불빛 계산은 끈다 (노을 그림 그대로)
  }

  /* ---------- 양 끝 ----------
   * 오른쪽(서, 남천동): 해변이 휘어 들어가는 자리 뒤로 큰 아파트 단지 (14~15층 판상형, 줄지어 선 동)
   * 왼쪽(동, 민락): 회센터(10층)와 회타운 건물들, 그 앞 바다 쪽 계단식 수변공원 */
  const ends = new THREE.Group();
  /* 오른쪽 끝 남천동 (R09): 받은 그림의 판상형 아파트(15층 안팎)를 부피 있는 동으로. 두 줄로 엇갈려 선다 */
  const NAM = [[138, 545], [545, 985], [985, 1262], [1262, 1472], [0, 138]], NSRC = 1472 * 2, NMPP = 0.086 / 2;
  const namBlocks = [];
  [[0, 262, 48], [1, 322, 50], [2, 374, 47], [3, 406, 49], [4, 432, 46], [1, 280, 104, 1], [0, 345, 108, 1], [2, 404, 102, 1]].forEach(([k, x, zs, flip]) => {
    const c = onCoast(x, zs); namBlocks.push({ u0: NAM[k][0] / 1472, u1: NAM[k][1] / 1472, flip: !!flip, x: c.x, z: c.z, rot: c.rot, d: 14, y: PROM.y });
  });
  buildShopBlocks({ image: TEX('namcheon', 'webp'), mPerPx: NMPP, srcW: NSRC, blocks: namBlocks, seed: 31, frontTint: 0xf2e6e4, selfLit: 0.45 })      /* 역광이라 그림 속 저녁빛을 조금 살린다 */.then((r) => scene.add(r.group)).catch(() => {});
  const fishMat = std(0xffffff, { map: windowTexture('office', { wall: '#d9dde0', glass: '#3f5262', band: '#b8bec4' }), roughness: 0.8 });
  const townMat = std(0xffffff, { map: windowTexture('office', { wall: '#e7dccb', glass: '#4f5a64', band: '#cdbfa8', seed: 6 }), roughness: 0.9 });
  const fish = onCoast(-262, 72);      // R09: 앞줄을 횟집 줄에 내주고 한 줄 뒤에서 높게 솟는다
  ends.add(boxBuilding({ w: 42, h: 38, d: 30, x: fish.x, z: fish.z, rot: fish.rot - Math.PI, y: PROM.y, mat: fishMat, cellW: 8, floorH: 3.4 }));
  const endSigns = [];
  { const cs = Math.cos(fish.rot), sn = Math.sin(fish.rot), at = (lx, ly, lz) => ({ x: fish.x + lx * cs + lz * sn, y: PROM.y + ly, z: fish.z - lx * sn + lz * cs, rot: fish.rot });
    endSigns.push({ type: 'h', ...at(0, 34.5, 15.05), w: 18, h: 3.2, word: '회센터', c: 1 }, { type: 'v', ...at(-19, 24, 15), w: 2.2, h: 10, word: '회센터', c: 0 }, { type: 'v', ...at(19, 24, 15), w: 2.2, h: 10, word: '활어', c: 5 }); }
  /* 왼쪽 끝 민락 (R09): 받은 그림의 횟집·회센터 줄을 건물마다 부피 있는 상자로. 그림 속 간판 틀에 코드 간판(네온이 켜지기 시작), 세로 간판을 더 빽빽하게 */
  const MB = MINRAK.blocks, mTot = MB.reduce((s, b) => s + b.r[2] - b.r[0], 0), mpp = MINRAK.mPerPx;
  const minBlocks = [], minSigns = [];
  { let ux = 0, cx = -211;
    MB.forEach((b, i) => {
      const wpx = b.r[2] - b.r[0], w = wpx * mpp, back = [0.6, 0, 1.4, 0.2, 2.0, 0.5, 0][i];
      const c = onCoast(cx - w / 2, 35.6 + back);
      minBlocks.push({ u0: ux / mTot, u1: (ux + wpx) / mTot, x: c.x, z: c.z, rot: c.rot, d: 12 + (i % 3) * 3, y: PROM.y });
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot), at = (lx, ly, lz) => ({ x: c.x + lx * cs + lz * sn, y: PROM.y + ly, z: c.z - lx * sn + lz * cs, rot: c.rot });
      const mid = (b.r[0] + b.r[2]) / 2;
      for (const s of b.signs) minSigns.push({ type: 'h', ...at(((s.r[0] + s.r[2]) / 2 - mid) * mpp, (MINRAK.base - (s.r[1] + s.r[3]) / 2) * mpp, 0.05), w: (s.r[2] - s.r[0]) * mpp, h: (s.r[3] - s.r[1]) * mpp * 1.1, word: s.word, c: s.c });
      if (i % 2 === 0) minSigns.push({ type: 'v', ...at(w / 2 - 0.6, 9.5, 0), w: 0.9, h: 4.8, word: ['숙박', '횟집', '노래방', '회센터'][i / 2], c: [6, 1, 8, 0][i / 2] });
      ux += wpx; cx -= w + 0.8;
    });
  }
  buildShopBlocks({ image: TEX('minrak', 'webp'), mPerPx: mpp / 2, srcW: mTot * 2, blocks: minBlocks, seed: 41, selfLit: 0.3 }).then((r) => {
    scene.add(r.group);
    const s2 = buildSigns(minSigns, { glow: 0.95 }); scene.add(s2.mesh);      // 노을이라 민락 간판은 앞줄보다 밝게 (네온이 켜지는 때)
  }).catch(() => {});
  /* 민락수변공원 위 통유리 복합상가 (받은 그림): 광안대교를 보는 통창과 계단 좌석 */
  { const mk = onCoast(-392, 4.5);
    buildShopBlocks({ image: TEX('market', 'webp'), mPerPx: 0.04 / 2, srcW: 1472 * 2, blocks: [{ u0: 0, u1: 1, x: mk.x, z: mk.z, rot: mk.rot, d: 11, y: PROM.y }], seed: 51, selfLit: 0.35 }).then((r) => scene.add(r.group)).catch(() => {}); }
  /* 민락 너머 (수영강 쪽 동네): 걸어갈 수 없는 곳이라 부피 있는 상자만 */
  [[-372, 46, 22, 26], [-398, 40, 18, 18], [-430, 50, 26, 34], [-468, 44, 20, 22], [-505, 52, 30, 40], [-545, 46, 22, 28], [-590, 50, 28, 36]].forEach(([x, zs, w, h], i) => {
    const c = onCoast(x, zs); ends.add(boxBuilding({ w, h, d: 18, x: c.x, z: c.z, rot: c.rot - Math.PI, y: PROM.y, mat: i % 2 ? townMat : fishMat, cellW: 8, floorH: 3.2 }));
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot), at = (lx, ly, lz) => ({ x: c.x + lx * cs + lz * sn, y: PROM.y + ly, z: c.z - lx * sn + lz * cs, rot: c.rot });
    endSigns.push({ type: 'v', ...at(w / 2 - 1, h * 0.55, 9), w: 1.4, h: Math.min(9, h * 0.4), word: ['횟집', '숙박', '회센터', '노래방', '숙박', '횟집', '호프'][i], c: (i * 3) % 9 });      // 멀리서도 보이는 큰 세로 간판
  });
  add(ends);

  /* 더 뒤: 고층 그림 판 (멀어서 판이어도 된다) */
  const farRow = new THREE.Group();
  const panel = (file, w, h, x, z, flip = false, tint = 0xffffff) => {
    const t = loadTex(TEX(file, 'png'));
    if (flip) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: false, alphaTest: 0.5, color: tint, fog: true, side: THREE.FrontSide });
    const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    me.position.set(x, 1.6 + h / 2, z); me.rotation.y = Math.PI;      // 바다(-z)를 본다
    farRow.add(me);
  };
  const r2 = 1472 / 570;
  panel('front2', 96 * r2, 96, -30, 190, false, 0xdcc6cc);      // R08: 높이를 섞는다
  panel('front2', 80 * r2, 80, 205, 210, true, 0xd4bec6);
  panel('front2', 86 * r2, 86, -265, 205, true, 0xd4bec6);
  scene.add(farRow);

  /* ---------- 광안대교: 현수교 가운데가 약 0.8km 앞, 오른쪽 앞에서 왼쪽 뒤로 ---------- */
  const bridge = buildBridge({ approach: 1500 });
  bridge.position.set(95, WATER, -850);
  bridge.rotation.y = Math.atan2(0.26, 1);      // 다리 방향: 왼쪽으로 갈수록 멀어진다
  scene.add(bridge);

  /* ---------- 먼 풍경: 다리 너머 왼쪽 마린시티, 오른쪽 낮은 산 ---------- */
  scene.add(skyline());
  scene.add(igidae());      // R09: 오른쪽 먼 바다 = 이기대 곶과 용호동 초고층 (받은 그림). 예전 코드 산은 그 오른쪽 끝을 잇는 데만 낮게
  scene.add(farHills(0.5));
  scene.add(ships());

  /* ---------- 버스킹 무대 ---------- */
  for (const s of STAGES) makeStageFloor(scene, { x: s.x, z: s.z, y: sandY(s.z, s.x), r: 3, style: 'deck' });

  /* ---------- 택시 정류장 (이동 지점) ---------- */
  scene.add(taxiSign(62, PROM.y, 14.6, 0, { glow: 0.35 }));      // R12: 택시 그림 + '택시 TAXI' (모든 맵 같은 표지판)
  obstacles.push({ x: 62, z: 14.6, r: 0.4 });

  const batch = mergeStatic(scene, statics, 'gwangalli');
  const walkable = (x, z) => { const zs = z + bz(x); return x >= BEACH.x0 && x <= BEACH.x1 && zs >= -50.5 && zs <= PROM.z1 - 0.6; };
  /* R13: 앉을 곳 — 모래사장(바닥), 계단식 호안(높이 차로 알아본다), 데크 끝(1.6m 아래 모래, 걸터앉아 대교를 본다) */
  const ledges = DECKS.filter((d) => d.open).map((d) => ({ kind: 'edge', a: [d.x - d.w / 2 + 0.4, d.z0], b: [d.x + d.w / 2 - 0.4, d.z0], face: Math.PI, top: PROM.y }));
  /* ---------- R14 아지트: 옥상 카페 ----------
   * 해변 앞줄 건물(x 34.4, 폭 15.5m, 높이 17.1m)의 옥상 앞쪽 절반. 나무 데크, 전구 줄, 파라솔, 유리 난간. 정면에 광안대교와 해.
   * 뒤쪽 절반(물탱크 자리)과는 낮은 화분 칸막이로 나눈다. 산책로의 '옥상 카페 올라가기'로 오르내린다 (짧게 어두워진다 = 엘리베이터).
   * 앞줄 건물은 앞면(바다 쪽)이 z 36, 지붕은 바닥 1.6 + 17.1m */
  const RB = { x: 34.4, z: 36, w: 15.5, h: 17.1 };
  const RY = PROM.y + RB.h + 0.12;      // 데크 윗면
  const RF = { x0: RB.x - RB.w / 2 + 0.5, x1: RB.x + RB.w / 2 - 0.5, z0: RB.z + 0.35, z1: RB.z + 7.4 };      // 카페 바닥
  const roofG = new THREE.Group(); scene.add(roofG);
  const RK = hangoutKit(roofG, { y: RY });
  RK.box(RF.x1 - RF.x0 + 0.6, 0.12, RF.z1 - RF.z0 + 0.3, MAT.woodLight, (RF.x0 + RF.x1) / 2, -0.12, (RF.z0 + RF.z1) / 2);      // 나무 데크 (12cm)
  RK.glassRail(RF.x0 - 0.2, RF.z0 - 0.1, RF.x1 + 0.2, RF.z0 - 0.1);      // 바다 쪽
  RK.glassRail(RF.x0 - 0.2, RF.z0 - 0.1, RF.x0 - 0.2, RF.z1); RK.glassRail(RF.x1 + 0.2, RF.z0 - 0.1, RF.x1 + 0.2, RF.z1);
  RK.planter((RF.x0 + RF.x1) / 2 - 2.2, RF.z1 + 0.1, RF.x1 - RF.x0 - 4.6, 0);      // 뒤쪽 칸막이 (오른쪽 끝은 계단실 문 자리)
  // 계단실 (엘리베이터·계단이 나오는 작은 집): 두께 있는 벽, 처마, 문, 이름판
  const SH = { x: RF.x1 - 1.6, z: RF.z1 + 1.6, w: 3.0, d: 2.6, h: 2.7 };
  RK.box(SH.w, SH.h, SH.d, MAT.plaster, SH.x, 0, SH.z);
  RK.box(SH.w + 0.5, 0.12, SH.d + 0.6, MAT.woodDark, SH.x, SH.h, SH.z - 0.1);      // 처마
  RK.box(1.0, 2.1, 0.06, MAT.woodDark, SH.x, 0, SH.z - SH.d / 2 - 0.02);      // 문
  RK.label('옥상 카페', SH.x, 2.35, SH.z - SH.d / 2 - 0.05, Math.PI, { w: 0.9, h: 0.22 });
  RK.lamp(SH.x - 1.2, SH.z - SH.d / 2 - 0.4);
  // 전구 줄: 네 귀퉁이 기둥 사이로
  const PO = [[RF.x0, RF.z0 + 0.2], [RF.x1, RF.z0 + 0.2], [RF.x1, RF.z1 - 0.3], [RF.x0, RF.z1 - 0.3]];
  for (const [x, z] of PO) RK.box(0.08, 2.7, 0.08, MAT.steel, x, 0, z);
  RK.lights([[PO[0][0], 2.6, PO[0][1]], [PO[1][0], 2.6, PO[1][1]], [PO[2][0], 2.6, PO[2][1]], [PO[3][0], 2.6, PO[3][1]], [PO[0][0], 2.6, PO[0][1]]], { sag: 0.35 });
  RK.lights([[PO[0][0], 2.6, PO[0][1]], [(RF.x0 + RF.x1) / 2, 2.4, (RF.z0 + RF.z1) / 2], [PO[2][0], 2.6, PO[2][1]]], { sag: 0.2 });
  // 난간 쪽 바 선반 + 높은 바 의자 넷 (대교를 정면으로)
  RK.bar(RF.x0 + 1.0, RF.z0 + 0.35, RF.x0 + 6.6, RF.z0 + 0.35);
  for (let i = 0; i < 4; i++) RK.stool(RF.x0 + 1.6 + i * 1.4, RF.z0 + 0.95, Math.PI);
  // 카페 탁자 셋 (파라솔 둘)
  for (const [tx, tz] of [[RF.x0 + 9.0, RF.z0 + 2.0], [RF.x0 + 11.6, RF.z0 + 3.6], [RF.x0 + 3.2, RF.z0 + 4.4]]) {
    RK.table(tx, tz); RK.chair(tx, tz + 0.62, Math.PI); RK.chair(tx - 0.62, tz, Math.PI / 2); RK.chair(tx + 0.62, tz, -Math.PI / 2);
  }
  RK.parasol(RF.x0 + 9.0, RF.z0 + 2.0, { color: 0xe9e1cf }); RK.parasol(RF.x0 + 3.2, RF.z0 + 4.4, { color: 0xd88a6a });
  const ROOF_ZONE = { x: (RF.x0 + RF.x1) / 2, z: (RF.z0 + RF.z1 + 1.5) / 2, w: RF.x1 - RF.x0 + 0.6, d: RF.z1 - RF.z0 + 2.0, y0: RY - 2, y1: RY + 6 };
  const ROOF = { id: 'rooftop', name: '옥상 카페', zone: ROOF_ZONE, seats: RK.seats, tables: RK.tables, on: false, root: roofG };
  const onRoofArea = (x, z) => x > RF.x0 - 0.05 && x < RF.x1 + 0.05 && z > RF.z0 + 0.1 && z < RF.z1 + 0.05;
  const UP = { x: RB.x, z: PROM.z1 - 1.6 }, DOWN = { x: SH.x - 1.2, z: SH.z - SH.d / 2 - 0.9 };
  const roofUp = (api) => fadeThrough(() => { ROOF.on = true; api.player.pos.set(RB.x - 1, RY, RF.z0 + 2.8); api.player.face = Math.PI; api.player.target = null; api.cam.yaw = 0.2; api.cam.pitch = 0.12; api.cam.dist = 6; });
  const roofDown = (api) => fadeThrough(() => { ROOF.on = false; api.player.pos.set(UP.x, PROM.y, UP.z - 0.8); api.player.face = Math.PI; api.player.target = null; api.cam.yaw = 0; });
  const M = {
    hangouts: [ROOF],
    spots: {
      rooftop: { name: '광안리 옥상 카페', x: RB.x - 1.2, y: RY, z: RF.z0 + 2.6, face: Math.PI - 0.15, enter: () => { ROOF.on = true; }, cam: { yaw: -0.4, pitch: 0.1, dist: 5.2 } },
      deck: { name: '광안리 데크 끝', x: 22.2, y: PROM.y, z: DECKS[2].z0 + 0.5, face: Math.PI, cam: { yaw: 0.3, pitch: 0.12, dist: 5 } },
    },
    stationLabel: (st) => st.label,
    ledges,
    noSit: (x, z) => !ROOF.on && (z + bz(x) > ROAD.z0 - 0.2 || sandY(z, x) < WATER + 0.1),      // 해안도로·물 속
    sitFace: (x, z) => (z + bz(x) < PROM.z1 ? Math.PI : null),      // 해변·산책로에서는 바다를 본다
    groundKind: (x, z) => (inDeck(x, z + bz(x)) ? 'wood' : z + bz(x) < STEP.z0 ? 'sand' : 'stone'),
    visitors: [
      { place: { type: 'list', members: membersFrom(RK, [4, 5, 6]) }, names: ['유자차', '보름', '레몬청'],      // R14: 옥상 카페로 옮긴 무리 (계단식 호안 둘에 한 명 더)
        lines: [[0, '여기서 보니까 대교가 정면이다'], [1, '해 지는 거 보면서 커피 마시는 거 최고야'], [2, '아래 모래사장에서 버스킹하는 소리 들린다'], [0, '옥상 전구 켜지면 사진 찍자'], [1, '다음엔 그림 도구 챙겨 와서 여기서 그릴래'], [2, '바람 좀 분다, 그래도 좋다']],
        welcome: '어서 와요, 여기 대교 잘 보여요' },
      { place: { type: 'row', x: 20, z: DECKS[2].z0 + 0.12, face: Math.PI, gap: 0.85, mode: 'sitedge', y: PROM.y }, names: ['파도소리', '모래시계'],
        lines: [[0, '다리에 불 들어오기 시작했다'], [1, '여기 걸터앉아 있으면 시간 가는 줄 모르겠어'], [0, '이 장면은 사진으로 남겨야 해'], [1, '아까 그 대금 소리, 바다랑 너무 잘 맞았어'], [0, '다음엔 우리도 무대에서 해 볼까']],
        welcome: '어서 와요, 여기 노을 잘 보여요' },
      { place: { type: 'circle', x: -25, z: -28, r: 1.1, modes: ['sitcross', 'sithug', 'sitlean'], a0: 0.3 }, names: ['노란우산', '별다방', '바다유리'],      // 모래사장 (R14: 자리 사이 1.1m 이상)
        lines: [[0, '모래가 아직 따뜻하다'], [1, '게시판에서 본 광안리 영상이랑 똑같네'], [2, '다음엔 크레파스 챙겨 와서 하늘 그릴래'], [0, '난 녹음해서 여기 남겨 놓을 거야'], [1, '해 지기 전에 사진 한 장 찍자']],
        welcome: '어서 와요, 모래 따뜻해요' },
    ],
    taxiCars: () => traffic.vehicles.map((v) => v.g),      // R12: 택시가 설 때 겹치는 차만 잠깐 숨긴다
    env, obstacles, stages: STAGES,
    stations: [{ id: 'roofUp', pos: new THREE.Vector3(UP.x, PROM.y, UP.z), r: 1.8, label: '옥상 카페 올라가기' }, { id: 'roofDown', pos: new THREE.Vector3(DOWN.x, RY, DOWN.z), r: 1.4, label: '내려가기' }],
    actions: { roofUp: () => roofUp(api), roofDown: () => roofDown(api) }, benches: [], walls: [], columns: [],
    spawn: new THREE.Vector3(ARRIVE_AT.x, 0, ARRIVE_AT.z),      // 처음 들어와도 물가에서 (바다와 다리가 주인공)
    walkable: (x, z) => (ROOF.on ? onRoofArea(x, z) : walkable(x, z)),      // R14: 옥상에 있는 동안은 카페 바닥 안만
    groundY: (x, z) => (ROOF.on && onRoofArea(x, z) ? RY : groundY(x, z)),
    busk: [0, 1],
    markerDisc: false,
    stageLight: { color: 0xffb27a, k: 0.32, r: 3.4 },
    portal: { pos: { x: 58, z: 12.6 }, face: Math.PI, arrive: ARRIVE_AT, arriveDist: 6.4, arrivePitch: 0.13, taxi: { path: [[100, 17.6], [10, 17.6]], stop: 41.5, y: 1.5 } },      // R12: 바다 쪽 차로(-x 로)에서 들어와 정류장 앞에 선다      // 택시 정류장은 산책로에, 도착은 물가 젖은 모래 (바다가 화면 아래쪽을 채우고 다리가 보이게)
    photoText: { title: '노을 앞에서', place: '광안리 해변', file: 'gwangalli-beach' },
    enterToast: '모래사장에 섰습니다. 저 앞이 광안대교입니다',
    outFace: () => 0,                    // 입장 화면: 카메라(육지 쪽)를 보고, 뒤로 바다와 다리
    enterFace: () => ARRIVE_AT.face,      // 들어가면 바다(조금 오른쪽, 해 쪽)를 본다
    clickTarget(hit) {
      if (Math.abs(hit.x) > 400 || hit.z < -200 || hit.z > 100) return false;
      hit.x = Math.max(BEACH.x0, Math.min(BEACH.x1, hit.x)); const b = bz(hit.x); hit.z = Math.max(-50.5, Math.min(PROM.z1 - 0.6, hit.z + b)) - b;
      return true;
    },
    camClamp(vA, vB) {
      if (ROOF.on) { vB.y = Math.max(vB.y, RY + 0.6); vB.z = Math.min(vB.z, RF.z1 + 1.2); return; }      // R14: 옥상에서는 옥상 위에서 (계단실 뒤까지만)
      vB.y = Math.max(vB.y, groundY(vB.x, vB.z) + 0.5, WATER + 0.6); if (vB.z + bz(vB.x) > 30) vB.z = 30 - bz(vB.x);
    },
    clampDrop: (x, z) => { const cx2 = Math.max(BEACH.x0 + 1, Math.min(BEACH.x1 - 1, x)), b = bz(cx2); return [cx2, Math.max(-40, Math.min(1, z + b)) - b]; },
    timeUpdate: (dt, instant) => { if (instant) document.getElementById('clock').textContent = '노을'; },
    introCam: (cam, camera) => { cam.pos.set(-30, 9, 10); cam.look.set(60, 30, -1100); camera.position.copy(cam.pos); camera.lookAt(cam.look); },
    update(dt) { env.follow(api.player.pos); sea.update(dt); foam.update(dt); traffic.update(dt); updateBuildings(api.camera ? api.camera.position : api.player.pos); },
    debug: { batch, env, bridge, sea, traffic, instCars, get signs() { return signs; }, blocks: allBlocks },
  };
  if (Q.has('debug')) console.log('gwangalli batch', batch);
  return M;
}

/** 광안리 고층 그림(front2)에서 벽을 네모나게 잘라 외벽 그림으로 (뒷줄 모델에 입힌다). 0: 회색 유리 타워, 1: 회색·흰 아파트, 2: 유리 타워 아래층, 3: 흰 아파트 (노을이 붉게 비친 곳은 반복되면 얼룩져 보여 뺐다) */
function facadeCrops() {
  const S = QUALITY.light ? 0.5 : 1, CROPS = [[40, 150, 330], [1236, 130, 280], [866, 400, 180], [1650, 120, 330]];
  const img = new Image(); img.src = TEX('front2', 'png');
  return CROPS.map(([x, y, s]) => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    const draw = () => { c.getContext('2d').drawImage(img, x * S, y * S, s * S, s * S, 0, 0, 512, 512); t.needsUpdate = true; };
    if (img.complete && img.naturalWidth) draw(); else img.addEventListener('load', draw);
    return t;
  });
}

/** 파라솔 줄 (파랑·주황 두 색을 번갈아, 줄무늬 천) + 공원 쪽 선베드. 종류마다 한 번에 그린다 */
function buildParasols() {
  const g = new THREE.Group();
  const stripe = (a, b) => { const c = document.createElement('canvas'); c.width = 256; c.height = 8; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 16, 0, 16, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const canopy = new THREE.ConeGeometry(1.3, 0.45, 16, 1, true).translate(0, 2.05, 0);
  const pole = new THREE.CylinderGeometry(0.022, 0.022, 2.25, 5).translate(0, 1.0, 0);      // 모래에 25cm 박는다
  const spots = [[], []];
  for (const zr of PARASOL.rows) for (const [a, b] of PARASOL.spans) {
    for (let x = a, k = 0; x <= b; x += PARASOL.step, k++) {
      if (STAGES.some((s) => Math.hypot(x - s.x, zr - s.z) < 8)) continue;
      spots[(k + (zr < -15 ? 1 : 0)) % 2].push([x + ((x * 13.7) % 0.6), zr + ((x * 5.3) % 0.5)]);
    }
  }
  const mats = [stripe('#2f6cb0', '#f4f1ea'), stripe('#e0782e', '#f6efe2')].map((t) => new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
  const m4 = new THREE.Matrix4(), all = [];
  spots.forEach((list, i) => {
    const im = new THREE.InstancedMesh(canopy, mats[i], list.length);
    list.forEach(([x, z], j) => { im.setMatrixAt(j, m4.makeRotationY(x).setPosition(x, sandY(z, x), z)); all.push([x, z]); });
    im.castShadow = true; im.receiveShadow = true; g.add(im);
  });
  const pm = new THREE.InstancedMesh(pole, std(0x8e8780, { roughness: 0.6 }), all.length);
  all.forEach(([x, z], j) => pm.setMatrixAt(j, m4.makeTranslation(x, sandY(z, x), z)));
  pm.castShadow = true; g.add(pm);
  /* 선베드: 해변 양 끝 공원 쪽 (흰 틀, 등받이를 세운 것) — 두 개씩 짝지어 바다를 본다 */
  const bed = mergeGeometries([new THREE.BoxGeometry(0.7, 0.08, 1.4).translate(0, 0.32, 0.25), new THREE.BoxGeometry(0.7, 0.08, 0.75).rotateX(0.95).translate(0, 0.58, -0.62)]
    .concat([[-0.3, 0.75], [0.3, 0.75], [-0.3, -0.4], [0.3, -0.4]].map(([x, z]) => new THREE.BoxGeometry(0.05, 0.3, 0.05).translate(x, 0.15, z))));
  const beds = [];
  for (const [x0, x1] of [[-128, -110], [108, 126]]) for (const z of [-26, -29.5]) for (let x = x0; x <= x1; x += 1.9) beds.push([x, z]);
  const bm = new THREE.InstancedMesh(bed, std(0xf2efe8, { roughness: 0.7 }), beds.length);
  beds.forEach(([x, z], j) => bm.setMatrixAt(j, m4.makeRotationY(Math.PI).setPosition(x, sandY(z, x), z)));      // 등받이가 육지 쪽, 다리를 바다 쪽으로
  bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
  return g;
}

/** 경계: 전망 데크(나무 바닥·강철 기둥·유리 난간), 경사로(돌 경사판·옆벽·손잡이), 경사로 아래 발 씻는 곳, 경사로 위 안내판 */
function buildEdge(obstacles) {
  const g = new THREE.Group();
  const plankC = document.createElement('canvas'); plankC.width = 256; plankC.height = 256;
  { const x = plankC.getContext('2d'); let s = 13; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 16; i++) { const v = 150 + r() * 40 | 0; x.fillStyle = `rgb(${v},${v * 0.72 | 0},${v * 0.5 | 0})`; x.fillRect(0, i * 16, 256, 15); x.fillStyle = 'rgba(40,24,14,0.5)'; x.fillRect(0, i * 16 + 15, 256, 1); } }
  const plankT = new THREE.CanvasTexture(plankC); plankT.colorSpace = THREE.SRGBColorSpace; plankT.wrapS = plankT.wrapT = THREE.RepeatWrapping; plankT.repeat.set(2, 2);
  const wood = std(0xffffff, { map: plankT, roughness: 0.8 }), steel = std(0x9aa0a6, { metalness: 0.6, roughness: 0.35 }), glass = new THREE.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2, depthWrite: false });
  const stone = std(0xc9bba8, { roughness: 0.9 });
  const put = (geo, m, x, y, z, rot, cast = true) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.y = rot; me.castShadow = cast; me.receiveShadow = true; g.add(me); return me; };
  for (const d of DECKS) {
    const L = PROM.z0 - d.z0, c = onCoast(d.x, (PROM.z0 + d.z0) / 2), rot = c.rot - Math.PI;
    const deck = new THREE.Group(); deck.position.set(c.x, 0, c.z); deck.rotation.y = rot; g.add(deck);
    const add2 = (geo, m, x, y, z, cast = true) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = cast; me.receiveShadow = true; deck.add(me); };
    add2(new THREE.BoxGeometry(d.w, 0.25, L), wood, 0, PROM.y - 0.12, 0);      // 나무 바닥 (산책로와 같은 높이)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add2(new THREE.BoxGeometry(0.22, PROM.y, 0.22), steel, sx * (d.w / 2 - 0.4), PROM.y / 2 - 0.2, sz * (L / 2 - 0.5));      // 강철 기둥
    // 난간: 앞·양옆 (높이 1.1m, 유리판 + 윗난간)
    const rail = (len, x, z, ry) => { const r = new THREE.Group(); r.position.set(x, PROM.y, z); r.rotation.y = ry; deck.add(r);
      const gp = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.03), glass); gp.position.y = 0.5; r.add(gp);
      const tr = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), steel); tr.position.y = 1.08; tr.castShadow = true; r.add(tr);
      for (let k = -len / 2; k <= len / 2 + 0.01; k += len / Math.max(1, Math.round(len / 1.6))) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), steel); p.position.set(k, 0.55, 0); r.add(p); } };
    if (d.open) add2(new THREE.BoxGeometry(d.w, 0.08, 0.16), steel, 0, PROM.y + 0.04, L / 2 - 0.08);      // 앞 끝: 난간 대신 낮은 금속 테두리
    else rail(d.w, 0, L / 2, 0);
    rail(L, -d.w / 2, 0, Math.PI / 2); rail(L, d.w / 2, 0, Math.PI / 2);
    // 난간을 넘어 떨어지지 않게 (걷는 몸이 부딪히는 자리)
    for (let k = -d.w / 2; k <= d.w / 2; k += 0.9) { const p = onCoast(d.x + k, d.z0 - 0.1); obstacles.push({ x: p.x, z: p.z, r: 0.5 }); }
    for (const sx of [-1, 1]) for (let zz = d.z0; zz < PROM.z0 - 0.5; zz += 0.9) { const p = onCoast(d.x + sx * (d.w / 2 + 0.1), zz); obstacles.push({ x: p.x, z: p.z, r: 0.5 }); }
  }
  for (const r of RAMPS) {
    const L = r.z1 - r.z0, c = onCoast(r.x, (r.z0 + r.z1) / 2), rot = c.rot - Math.PI;
    const ramp = new THREE.Group(); ramp.position.set(c.x, 0, c.z); ramp.rotation.y = rot; g.add(ramp);
    // 경사판: 바다 쪽(지역 +z) 끝이 낮다. 쐐기 모양 (아래는 땅까지 채움)
    const sh = new THREE.Shape(); sh.moveTo(-L / 2, 0); sh.lineTo(L / 2, 0); sh.lineTo(L / 2, 0.06); sh.lineTo(-L / 2, PROM.y); sh.lineTo(-L / 2, 0);
    const wedge = new THREE.ExtrudeGeometry(sh, { depth: r.w, bevelEnabled: false }); wedge.rotateY(Math.PI / 2); wedge.translate(-r.w / 2, -0.02, 0);
    const wm = new THREE.Mesh(wedge, stone); wm.receiveShadow = true; wm.castShadow = true; ramp.add(wm);
    for (const sx of [-1, 1]) {      // 손잡이 (기울기를 따라)
      const hr = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(L, PROM.y), 6), steel);
      hr.rotation.x = Math.PI / 2 + Math.atan2(PROM.y, L); hr.position.set(sx * (r.w / 2 - 0.05), PROM.y / 2 + 0.95, 0); ramp.add(hr);
      for (let k = 0; k <= 4; k++) { const z = -L / 2 + L * k / 4, y = PROM.y * (1 - k / 4); const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, 0.04), steel); p.position.set(sx * (r.w / 2 - 0.05), y + 0.47, z); ramp.add(p); }
    }
    // 경사로 아래: 발 씻는 곳 (기둥 + 꼭지 + 바닥 배수판)
    const ft = onCoast(r.x + 2.6, r.z0 + 0.8);
    put(new THREE.BoxGeometry(0.16, 1.1, 0.16), steel, ft.x, sandY(ft.z, ft.x) + 0.55, ft.z, 0);
    put(new THREE.BoxGeometry(1.2, 0.08, 1.2), std(0x6a6c70, { roughness: 0.6 }), ft.x, sandY(ft.z, ft.x) + 0.04, ft.z, 0, false);
    put(new THREE.BoxGeometry(0.06, 0.06, 0.3), steel, ft.x, sandY(ft.z, ft.x) + 1.0, ft.z - 0.15, 0, false);
    obstacles.push({ x: ft.x, z: ft.z, r: 0.4 });
  }
  // 안내판: 왼쪽 경사로 위 산책로 (해변 그림과 '해변 안내')
  { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const x = cv.getContext('2d');
    x.fillStyle = '#1f4a6e'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#f2ead6'; x.fillRect(14, 50, 228, 128);
    x.strokeStyle = '#2f7fb0'; x.lineWidth = 6; x.beginPath(); x.arc(128, 330, 250, Math.PI * 1.28, Math.PI * 1.72); x.stroke();      // 반달 해변
    x.fillStyle = '#fff'; x.font = '34px "Jua", sans-serif'; x.textAlign = 'center'; x.fillText('해변 안내', 128, 36);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const p = onCoast(RAMPS[0].x + 2.4, PROM.z0 + 1.2), rot = p.rot;
    put(new THREE.BoxGeometry(0.1, 1.6, 0.1), steel, p.x, PROM.y + 0.8, p.z, rot);
    const board = put(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }), p.x, PROM.y + 1.75, p.z, rot, false);
    void board; obstacles.push({ x: p.x, z: p.z, r: 0.4 }); }
  return g;
}

/** 오른쪽 먼 바다: 이기대 곶과 용호동 초고층 (받은 그림, 하늘은 뺐다). 광안대교 남천동 끝 너머, 해 지는 쪽 */
function igidae() {
  const t = loadTex(TEX('igidae', 'webp')); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;      // 원기둥 안쪽에서 보면 좌우가 뒤집혀서
  const R = 2150, arc = 0.46, H = (R * arc) / (1472 / 442);
  const me = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 24, 1, true, 0, arc), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: 0xe8c4bc }));      // 노을 안개빛으로 조금 물들인다
  me.rotation.y = 2.16 + 0.05 - arc / 2;      // 가운데가 해 바로 왼쪽 — 다리 남천동 끝 너머, 해가 초고층 사이로 진다
  me.position.y = H / 2 + WATER - 4;
  me.renderOrder = -0.84;
  return me;
}
/** 다리 사이 먼 바다의 배 두 척 (작은 실루엣) */
function ships() {
  const g = new THREE.Group(), hull = std(0x3a3640, { roughness: 0.8 }), cab = std(0xd8d0cc, { roughness: 0.7 });
  for (const [x, z, s, ry] of [[-260, -1900, 1, 0.3], [320, -2300, 0.8, -0.2]]) {
    const sh = new THREE.Group(); sh.position.set(x, WATER, z); sh.rotation.y = ry; sh.scale.setScalar(s);
    const h = new THREE.Mesh(new THREE.BoxGeometry(46, 5, 9), hull); h.position.y = 2; sh.add(h);
    const c = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 7), cab); c.position.set(-14, 7, 0); sh.add(c);
    const k = new THREE.Mesh(new THREE.BoxGeometry(24, 3, 7.5), std(0x8a3c34)); k.position.set(6, 5.5, 0); sh.add(k);      // 짐칸
    g.add(sh);
  }
  return g;
}

/** 바닥 블록 그림. clay: 산책로 점토 블록(붉은 갈색, 엇갈려 깔기), grey: 건너편 인도 회색 블록, color: 수변공원 색 블록. 한 장 = 4m */
function paverTex(kind) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const pal = kind === 'clay' ? ['#9c8476', '#8e7a6e', '#a8968a', '#86766c', '#a3887a', '#8c8680', '#99918b']      /* 노을빛을 받으면 붉어 보여서 회갈색 쪽으로 */ : kind === 'grey' ? ['#9a958e', '#8f8a84', '#a7a29a', '#86827c'] : ['#c9a77e', '#b9806a', '#9fa4a0', '#d0bfa2', '#a98f7a'];
  let s = kind.length * 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#7a6c62'; g.fillRect(0, 0, S, S);      // 줄눈
  const bw = kind === 'color' ? 64 : 26, bh = kind === 'color' ? 64 : 13;      // 벽돌 크기 (px): 점토 블록 약 20×10cm
  if (kind === 'clay') {
    // 헤링본: 가로·세로 벽돌을 번갈아
    for (let y = -2 * bw; y < S + bw; y += bh) for (let x = -2 * bw; x < S + bw; x += 2 * bh) {
      const ox = ((y / bh) % 2) * bh;
      g.fillStyle = pal[(r() * pal.length) | 0]; g.fillRect(x + ox + 1, y + 1, bw - 2, bh - 2);
      g.fillStyle = pal[(r() * pal.length) | 0]; g.fillRect(x + ox + bw - bh + 1, y + bh + 1, bh - 2, bw - 2);
    }
  } else {
    for (let y = 0; y < S; y += bh) for (let x = -bw; x < S; x += bw) {
      const ox = ((y / bh) % 2) * bw / 2;
      g.fillStyle = pal[(r() * pal.length) | 0]; g.fillRect(x + ox + 1, y + 1, bw - 2, bh - 2);
    }
  }
  const img = g.getImageData(0, 0, S, S), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 16; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** 호안 계단 돌 그림. top: 밝은 윗면 (안쪽 끝이 다음 단 그늘로 살짝 어둡다), front: 어두운 앞면 (위 모서리는 노을빛 받는 밝은 선, 아래는 접한 그늘) */
function stoneTex(kind) {
  const W = 512, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = kind === 'top' ? '#e6d8c4' : '#9c8c80'; g.fillRect(0, 0, W, H);
  let sd = kind === 'top' ? 17 : 29; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < W; x += 64 + (r() * 3 | 0)) { g.fillStyle = 'rgba(60,40,30,0.28)'; g.fillRect(x, 0, 1.5, H); }      // 돌 블록 이음매
  const img = g.getImageData(0, 0, W, H), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * (kind === 'top' ? 26 : 20); p[i] += n; p[i + 1] += n * 0.95; p[i + 2] += n * 0.9; }      // 화강암 알갱이
  g.putImageData(img, 0, 0);
  if (kind === 'top') {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,226,180,0.55)'); gr.addColorStop(0.08, 'rgba(255,230,190,0)'); gr.addColorStop(0.7, 'rgba(60,36,30,0)'); gr.addColorStop(1, 'rgba(60,36,30,0.22)');      // 그림 위쪽 = 바다 쪽 모서리
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  } else {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,214,160,0.75)'); gr.addColorStop(0.09, 'rgba(255,214,160,0)'); gr.addColorStop(0.6, 'rgba(40,24,28,0)'); gr.addColorStop(1, 'rgba(40,24,28,0.5)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 284 / 8; t.anisotropy = 8;
  return t;
}

/** 노을 구름: 하늘 아래쪽 띠에 결 있는 구름. 해 쪽 가장자리가 금빛으로, 먼 쪽은 분홍·보라로 물든다 (코드로 만든 무늬, 한 번에 그린다) */
function clouds() {
  const U = { uSun: { value: SUN.clone() } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vD;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);      // 부드러운 보간 (네모 무늬가 보이지 않게)
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 R = mat2(0.8, 0.6, -0.6, 0.8); for (int i = 0; i < 5; i++) { v += a * noise(p); p = R * p * 2.03 + 17.0; a *= 0.5; } return v; }
      void main() {
        float h = vD.y; if (h < 0.0) discard;
        vec2 uv = vD.xz / (h + 0.18) * 2.2;                       // 하늘 반구에 펼친 좌표 (지평선 쪽으로 납작하게)
        uv.x *= 0.55;                                             // 가로로 길게 늘어진 결
        vec2 wq = vec2(fbm(uv * 0.7), fbm(uv * 0.7 + 5.2));      // 결을 한 번 흔들어 자연스럽게
        float n = fbm(uv + wq * 1.3 + vec2(3.0, 1.0)) * 0.75 + fbm(uv * 2.7) * 0.25;
        float cov = smoothstep(0.52, 0.72, n) * smoothstep(0.015, 0.08, h) * (1.0 - smoothstep(0.32, 0.55, h));
        if (cov < 0.01) discard;
        float s = max(dot(normalize(vD.xz), normalize(uSun.xz)), 0.0);
        float rim = pow(s, 6.0) * smoothstep(0.35, 0.0, h);
        vec3 lit = mix(vec3(0.62, 0.36, 0.52), vec3(1.0, 0.56, 0.42), smoothstep(-0.2, 0.9, s));
        lit = mix(lit, vec3(1.6, 1.05, 0.62), rim * smoothstep(0.55, 0.75, n));      // 해 쪽 구름 가장자리가 금빛으로 탄다
        lit *= mix(0.75, 1.0, smoothstep(0.5, 0.8, n));
        gl_FragColor = vec4(lit, cov * 0.88);
      }`,
  });
  const me = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), m);
  me.renderOrder = -0.95;
  return me;
}

/** 다리 너머 왼쪽 멀리 마린시티 (받은 파노라마). 아래 물선이 수평선에 닿게 둔다 */
function skyline() {
  const t = loadTex(TEX('skyline', 'png'));
  const R = 2300, arc = 0.48, H = (R * arc) / (1472 / 428);
  const geo = new THREE.CylinderGeometry(R, R, H, 24, 1, true, 0, arc);
  const fade = document.createElement('canvas'); fade.width = 4; fade.height = 64; const fg = fade.getContext('2d'); const gr = fg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(0.35, '#fff'); gr.addColorStop(1, '#fff'); fg.fillStyle = gr; fg.fillRect(0, 0, 4, 64);
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: 0xe2c2b8 });      // 하늘은 그림에서 뺐다 (투명)
  const me = new THREE.Mesh(geo, m);
  // 원기둥 조각의 가운데가 왼쪽 앞(-x, -z, 약 -150도 방향)을 보게 돌린다
  me.rotation.y = Math.PI + 0.66;
  me.position.y = H / 2 + WATER - 6;
  me.renderOrder = -0.8;
  return me;
}

/** 오른쪽 해 지는 쪽의 낮은 산과 동네 실루엣 (코드로 그린 그림, 역광이라 어둡다) */
function farHills(k = 1) {
  const W = 1024, Hh = 128, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'); g.clearRect(0, 0, W, Hh);
  g.fillStyle = '#86607a';
  g.beginPath(); g.moveTo(0, Hh);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, Hh * (0.55 - 0.28 * Math.sin(x / W * Math.PI) - 0.06 * Math.sin(x * 0.021) - 0.03 * Math.sin(x * 0.07)));
  g.lineTo(W, Hh); g.fill();
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,${190 + r() * 50 | 0},120,${0.4 + r() * 0.5})`; g.fillRect(r() * W, Hh * (0.6 + r() * 0.38), 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const R = 2100, arc = 1.0, H = 200;
  const me = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 24, 1, true, 0, arc), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: 0xf0c8c0, opacity: 0.85 }));
  me.rotation.y = 1.66 - (k < 1 ? 0.6 : 0);      // 가운데가 해 지는 쪽(오른쪽 앞, +x -z)을 보게 (R09: 이기대 그림 오른쪽으로 비켜 낮게)
  me.scale.y = k < 1 ? 0.55 : 1;
  me.position.y = H / 2 + WATER - 30;
  me.renderOrder = -0.85;
  return me;
}

export default {
  id: 'gwangalli',
  name: '광안리 해변',
  brand: '광안리 해변',
  floorY: 0,
  text: '광안리해변TAXI',
  crowd: CROWD,
  crowdSeed: 31,
  entry: {
    brand: '화혜목 / GWANGALLI',
    title: '광안리 해변',
    era: '노을',
    caption: '인디 · 거리예술 / 1인용 3D 체험',
    note: '광안리 해변을 바탕으로 다시 그린 가상 공간입니다.\n남긴 작품은 이 브라우저에만 저장됩니다.',
    loading: '노을 진 해변을 준비하고 있습니다…',
    ready: '해변이 준비되었습니다. 나만의 캐릭터로 들어가세요.',
    start: '해변으로 들어가기 →',
    emblem: null,
  },
  copy: {
    gateLead: '노을 진 모래사장과 해변 계단이 무대입니다. 나중에 언제든 바꿀 수 있습니다.',
    gateNote: '광안리 해변을 바탕으로 다시 그린 상상의 공간입니다. 실제 배치와 다른 곳이 있습니다. 로그인도 채팅도 없습니다.',
    helpIntro: '광안대교가 보이는 노을 해변입니다. 로그인도 채팅도 없고, 남긴 것은 이 기기에만 저장됩니다.',
    helpLook: '둘러봅니다. 위로 끌면 노을 하늘까지 올려다봅니다',
    helpE: '눈앞의 행동 (버스킹 무대, 이동 지점, 종이 줍기 등)',
    helpPlace: '모래사장과 계단, 산책로를 걸을 수 있습니다. 바다에는 들어가지 않습니다.',
    helpTime: '이 해변은 늘 해가 지는 노을입니다.',
    stamp: ['광안리', '해변'],
  },
  build,
};
