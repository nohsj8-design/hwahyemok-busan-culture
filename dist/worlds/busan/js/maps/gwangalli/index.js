import * as THREE from 'three';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { makeStageFloor } from '../../stage.js';
import { buildBridge } from './bridge.js';
import { buildSea, buildFoam, buildSand, buildFootprints } from '../../beach.js';

/*
 * 광안리 해변 (노을, 고정).
 *
 * 배치 (게임 좌표: -z = 바다, +z = 육지, +x = 해 지는 쪽(서·남서))
 *  - 실제: 광안리 해변은 남동쪽 만을 향해 반달 모양으로 1.4km, 모래사장 폭 25~110m(가운데 약 48m로 넓힘). 광안대교가 만 입구를 가로지른다.
 *    해는 오른쪽(서·남서, 남천동·이기대 쪽)으로 진다. 다리 너머 왼쪽 멀리 해운대 마린시티 초고층.
 *  - 모래사장 z -52(물가) ~ 2, 폭 약 50m. 마른 모래는 평평(높이 0), 물가 12m는 바다 쪽으로 낮아진다
 *  - 계단식 호안 z 2~8 (네 단, 한 단 0.4m), 산책로 z 8~16 (높이 1.6), 해변 도로 z 16~30, 건물 줄 z 34~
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
const ARRIVE_AT = { x: -6, z: -48.6, face: Math.PI - 0.42 };      // 도착 자리: 물가. 바다를 보되 조금 오른쪽(해·다리 사이)
const STAGES = [{ x: -22, z: -2.6, a: 0 }, { x: 34, z: -24, a: 0 }];

/** 모래 높이: 마른 모래는 0, 물가 쪽으로 내려간다 (z -40 → -52 에서 -0.75) */
export const sandY = (z) => (z >= -40 ? 0 : z >= -52 ? -0.75 * ((-40 - z) / 12) ** 1.3 : -0.75 - (-52 - z) * 0.08);
function groundY(x, z) {
  if (z < STEP.z0) { const st = STAGES.find((s) => Math.hypot(x - s.x, z - s.z) < 2.9); return st ? 0.08 : sandY(z); }
  if (z < PROM.z0) return Math.min(STEP.n, Math.floor((z - STEP.z0) / STEP.d) + 1) * STEP.h;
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
    if (w.zone === 'sit') return { x: w.sx, z: STEP.z0 + (w.sk - 0.5) * STEP.d + 0.3 };
    if (w.zone === 'shore') return { x: BEACH.x0 + 10 + rand() * (BEACH.x1 - BEACH.x0 - 20), z: -47 + rand() * 4 };
    if (w.zone === 'prom') return { x: BEACH.x0 + 6 + rand() * (BEACH.x1 - BEACH.x0 - 12), z: 10 + rand() * 4 };
    return { x: BEACH.x0 + 15 + rand() * (BEACH.x1 - BEACH.x0 - 30), z: -36 + rand() * 30 };
  },
  gathers: (w) => w.zone !== 'prom',      // 계단에 앉은 사람도 일어나 모인다 (가까워서)
  pauseFace: (w) => (w.zone === 'sit' || w.zone === 'shore' ? Math.PI : null),      // 앉은 사람·물가 사람은 바다(노을)를 본다
  arrive(w) {
    if (w.zone === 'sit') return { pause: 1e9, mode: 'sit' };
    if (w.zone === 'shore') return { pause: 2 + Math.random() * 6, mode: Math.random() < 0.4 ? 'watch' : null };
    return { pause: 1 + Math.random() * 4 };
  },
  keep(w) { w.x = Math.max(BEACH.x0 + 2, Math.min(BEACH.x1 - 2, w.x)); },
  walkable: (x, z) => x > BEACH.x0 + 4 && x < BEACH.x1 - 4 && z > -49 && z < -1,      // 관객을 무대 쪽으로 옮겨 놓아도 되는 곳 (모래사장)
  longShadow: { dir: [-SUN.x, -SUN.z], len: 6.5 },      // 해가 낮아 사람 그림자가 육지 쪽으로 길게
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
function loadTex(url, srgb = true) { const t = new THREE.TextureLoader().load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function box(g, w, h, d, m, x, y, z, o = {}) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = !!o.cast; me.receiveShadow = o.recv !== false; g.add(me); return me; }

function build(api) {
  const { scene, quality } = api;
  const env = buildSky(scene, TOD, { shadowSize: quality.shadowSize, span: 70 });
  env.sun.shadow.bias = -0.0006;
  const statics = [], obstacles = [];
  const add = (o) => { scene.add(o); statics.push(o); return o; };

  /* ---------- 해 ---------- */
  const sunTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,250,230,1)'); rg.addColorStop(0.16, 'rgba(255,226,170,1)'); rg.addColorStop(0.3, 'rgba(255,170,90,0.45)'); rg.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: new THREE.Color(1.8, 1.5, 1.2), fog: false, depthWrite: false, transparent: true }));
  sun.position.copy(SUN).multiplyScalar(1100); sun.scale.setScalar(170); sun.renderOrder = -0.9;
  scene.add(sun);
  scene.add(clouds());

  /* ---------- 바다 + 거품 ---------- */
  const sea = buildSea({ level: WATER, sunDir: SUN, sky: { top: TOD.top, mid: TOD.mid, bot: TOD.bot, glow: 0xff9a50, sun: 0xffd2a0, deep: 0x3a3a5c }, fog: { color: TOD.fog, far: 2600 }, shore: { z: -50.1, w: 4.5 } });      // 엔진 공용 js/beach.js (R04 에 옮김, 값은 그대로)
  scene.add(sea.mesh);
  const foam = buildFoam({ x0: -200, x1: 200, z0: -57, z1: -42, yAt: sandY });
  scene.add(foam.mesh);

  /* ---------- 모래: 마른 모래(밝은 금빛) → 분명한 경계 → 젖은 모래(어둡게 노을을 비춤, 얕은 물웅덩이) ---------- */
  const sand = buildSand({ yAt: sandY, wetZ: -43.6, tint: 0xfff0c4, base: '#f2daa8', wetMul: 0.55, wetTint: [0.92, 0.8, 0.88], reflect: 0.3, specWet: 0.14,      /* R05: 젖은 모래에 비친 해가 하얗게 번지지 않게 (반사는 남김) */ sky: { hor: TOD.bot, mid: TOD.mid, glow: 0xff9a50, sunDir: SUN } });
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

  /* ---------- 계단식 호안 · 산책로 · 해변 도로 ---------- */
  const deck = std(0xc8b8a4, { roughness: 0.8 }), asphalt = std(0x3a363c, { roughness: 0.92 });
  const shore = new THREE.Group();
  /* 계단식 호안 (R04): 단마다 밝은 윗면 / 어두운 앞면 / 노을빛 받는 모서리. 돌 결은 코드로 그린 그림 한 장, 단은 서로 겹치지 않게 쌓는다 */
  const stepTop = std(0xffffff, { map: stoneTex('top'), roughness: 0.88 });
  const stepFront = std(0xffffff, { map: stoneTex('front'), roughness: 0.92 });
  const SW = BEACH.x1 - BEACH.x0 + 20;
  for (let k = 0; k < STEP.n; k++) {
    const z0 = STEP.z0 + k * STEP.d, z1 = k === STEP.n - 1 ? PROM.z0 : z0 + STEP.d;
    const geo = new THREE.BoxGeometry(SW, STEP.h, z1 - z0);
    const me = new THREE.Mesh(geo, [stepFront, stepFront, stepTop, stepTop, stepFront, stepFront]);
    me.position.set(0, k * STEP.h + STEP.h / 2, (z0 + z1) / 2); me.receiveShadow = true; me.castShadow = true; shore.add(me);
    if (k) box(shore, SW, k * STEP.h, z1 - z0, stepFront, 0, k * STEP.h / 2, (z0 + z1) / 2);      // 단 아래 채움 (옆에서 비지 않게)
  }
  box(shore, BEACH.x1 - BEACH.x0 + 20, PROM.y, PROM.z1 - PROM.z0, deck, 0, PROM.y / 2, (PROM.z0 + PROM.z1) / 2);
  box(shore, 400, 1.5, 14, asphalt, 0, 0.75, 23);
  box(shore, 400, 1.62, 4, std(0x8a8279), 0, 0.81, 32);      // 건너편 인도
  const lane = std(0xd8d2c0, { emissive: 0x201c14 });
  for (let x = -190; x < 190; x += 10) box(shore, 4.5, 0.02, 0.18, lane, x, 1.51, 23);
  box(shore, BEACH.x1 - BEACH.x0 + 20, 0.55, 0.35, std(0xd8cab6, { roughness: 0.85 }), 0, PROM.y + 0.275, PROM.z1 - 0.2, { cast: true });      // 산책로 뒤 낮은 돌 턱 (예전 어두운 띠 대신 밝은 돌)
  add(shore);
  // 산책로 가로등 (막 켜지는 때): 전구만 은은하게
  const poleM = std(0x2f2d32, { metalness: 0.5, roughness: 0.5 }), bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(1.3) });
  const lamps = new THREE.Group();
  for (let x = BEACH.x0 + 8; x < BEACH.x1; x += 22) {
    box(lamps, 0.14, 5, 0.14, poleM, x, PROM.y + 2.5, PROM.z1 - 1, { cast: true });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), bulbM); b.position.set(x, PROM.y + 5.1, PROM.z1 - 1); lamps.add(b);
  }
  add(lamps);

  /* ---------- 건물 줄: 받은 그림 세 장을 얇은 판으로 이어 세운다 (같은 그림이 붙지 않게 뒤집어 섞는다) ---------- */
  const front = new THREE.Group();
  const panel = (file, w, h, x, z, flip = false, tint = 0xffffff) => {
    const t = loadTex(TEX(file, 'png'));
    if (flip) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: false, alphaTest: 0.5, color: tint, fog: true, side: THREE.FrontSide });
    const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    me.position.set(x, 1.6 + h / 2, z); me.rotation.y = Math.PI;      // 바다(-z)를 본다
    front.add(me);
  };
  const r1 = 1395 / 243, r2 = 1472 / 570, r3 = 1472 / 512;
  panel('front3', 17 * r3, 17, -103, 34.5, false, 0xeed8d6);          // 파스텔 낮은 줄 (왼쪽)
  panel('front1', 26 * r1, 26, -0.5, 34.2, false, 0xf4dcd2);          // 카페 줄 (가운데)
  panel('front3', 17 * r3, 17, 99, 34.5, true, 0xeed8d6);             // 파스텔 (오른쪽, 뒤집음)
  panel('front2', 78 * r2, 78, -30, 150, false, 0xdcc6cc);            // 뒤줄 고층 유리 (한 블록 뒤, 옅게)
  panel('front2', 78 * r2, 78, 175, 160, true, 0xd4bec6);
  panel('front2', 78 * r2, 78, -235, 160, true, 0xd4bec6);
  scene.add(front);

  /* ---------- 광안대교: 현수교 가운데가 약 1.15km 앞, 오른쪽 앞에서 왼쪽 뒤로 ---------- */
  const bridge = buildBridge({ approach: 1500 });
  bridge.position.set(95, WATER, -850);
  bridge.rotation.y = Math.atan2(0.26, 1);      // 다리 방향: 왼쪽으로 갈수록 멀어진다
  scene.add(bridge);

  /* ---------- 먼 풍경: 다리 너머 왼쪽 마린시티, 오른쪽 낮은 산 ---------- */
  scene.add(skyline());
  scene.add(farHills());

  /* ---------- 버스킹 무대 ---------- */
  for (const s of STAGES) makeStageFloor(scene, { x: s.x, z: s.z, y: sandY(s.z), r: 3, style: 'deck' });

  /* ---------- 택시 정류장 (이동 지점) ---------- */
  const taxi = new THREE.Group();
  box(taxi, 0.12, 2.8, 0.12, poleM, 62, PROM.y + 1.4, 14.6, { cast: true });
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const cg = c.getContext('2d');
  cg.fillStyle = '#f2c230'; cg.fillRect(0, 0, 256, 128); cg.fillStyle = '#1b1b1f'; cg.font = '64px "Jua", sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText('TAXI', 128, 70);
  const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshStandardMaterial({ map: tt, emissiveMap: tt, emissive: 0xffffff, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  sign.position.set(62, PROM.y + 2.6, 14.6); taxi.add(sign);
  scene.add(taxi);
  obstacles.push({ x: 62, z: 14.6, r: 0.4 });

  const batch = mergeStatic(scene, statics, 'gwangalli');
  const walkable = (x, z) => x >= BEACH.x0 && x <= BEACH.x1 && z >= -50.5 && z <= PROM.z1 - 0.6;
  const M = {
    env, obstacles, stations: [], stages: STAGES, benches: [], walls: [], columns: [],
    spawn: new THREE.Vector3(ARRIVE_AT.x, 0, ARRIVE_AT.z),      // 처음 들어와도 물가에서 (바다와 다리가 주인공)
    walkable, groundY,
    busk: [0, 1],
    markerDisc: false,
    stageLight: { color: 0xffb27a, k: 0.32, r: 3.4 },
    portal: { pos: { x: 58, z: 12.6 }, face: Math.PI, arrive: ARRIVE_AT, arriveDist: 6.4, arrivePitch: 0.13 },      // 택시 정류장은 산책로에, 도착은 물가 젖은 모래 (바다가 화면 아래쪽을 채우고 다리가 보이게)
    photoText: { title: '노을 앞에서', place: '광안리 해변', file: 'gwangalli-beach' },
    enterToast: '모래사장에 섰습니다. 저 앞이 광안대교입니다',
    outFace: () => 0,                    // 입장 화면: 카메라(육지 쪽)를 보고, 뒤로 바다와 다리
    enterFace: () => ARRIVE_AT.face,      // 들어가면 바다(조금 오른쪽, 해 쪽)를 본다
    clickTarget(hit) {
      if (Math.abs(hit.x) > 400 || hit.z < -200 || hit.z > 100) return false;
      hit.x = Math.max(BEACH.x0, Math.min(BEACH.x1, hit.x)); hit.z = Math.max(-50.5, Math.min(PROM.z1 - 0.6, hit.z));
      return true;
    },
    camClamp(vA, vB) { vB.y = Math.max(vB.y, groundY(vB.x, vB.z) + 0.5, WATER + 0.6); if (vB.z > 30) vB.z = 30; },
    clampDrop: (x, z) => [Math.max(BEACH.x0 + 1, Math.min(BEACH.x1 - 1, x)), Math.max(-40, Math.min(1, z))],
    timeUpdate: (dt, instant) => { if (instant) document.getElementById('clock').textContent = '노을'; },
    introCam: (cam, camera) => { cam.pos.set(-30, 9, 10); cam.look.set(60, 30, -1100); camera.position.copy(cam.pos); camera.lookAt(cam.look); },
    update(dt) { env.follow(api.player.pos); sea.update(dt); foam.update(dt); },
    debug: { batch, env, bridge, sea },
  };
  if (Q.has('debug')) console.log('gwangalli batch', batch);
  return M;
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
function farHills() {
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
  me.rotation.y = 1.66;      // 가운데가 해 지는 쪽(오른쪽 앞, +x -z)을 보게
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
