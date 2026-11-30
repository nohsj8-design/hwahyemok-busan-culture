import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { buildImpostorTrees } from '../../trees.js';
import { makeStageFloor } from '../../stage.js';
import { buildSea, buildFoam, buildSand, buildFootprints } from '../../beach.js';
import { SHOPS } from './shops.js';

/*
 * 해운대 구남로 (맑은 오후, 고정).
 *
 * 실제 (R04 조사): 구남로는 해운대역에서 해운대 해수욕장까지 길이 약 490m, 폭 30m. 가운데 13m 는 차 없는 보행 광장이고
 *  버스킹 구역 3곳(음악 2, 공연 1)이 있다. 거리는 북서(해운대역) → 남동(바다)으로 곧게 뻗어 해수욕장 가운데쯤에서 바다와 만난다.
 *  해변 끝에서 바다를 보면 왼쪽(동쪽, 미포 쪽)에 엘시티 초고층 세 동, 오른쪽(서쪽) 끝은 동백섬·마린시티.
 *
 * 게임 좌표: -z = 바다(남남동), +z = 해운대역 쪽, +x = 서쪽(오른쪽). 오후 해는 오른쪽 앞(서남서) 위.
 *  - 걷는 거리: 바다가 보이는 마지막 200m 만 (z 92 → -108). 폭 30m 전체를 걷는다 (가운데 13m 무늬 포장 광장 + 양옆 인도)
 *  - 양옆 가게: 받은 가게 앞면 그림 6장을 얇은 판으로 이어 세운다 (한 장의 그림 묶음 + 한 번에 그리기). 판 뒤에 옅은 건물 덩어리
 *  - 가로수 두 줄 (엔진 trees.js), 화단·벤치, 가게 앞 소품은 몇 곳만
 *  - 거리 끝: 해변 산책로(z -108 ~ -122) → 모래사장(-122 ~ 물가 -170) → 바다 (엔진 beach.js, 광안리와 같은 코드)
 *  - 먼 풍경: 바다를 보고 왼쪽 앞에 엘시티가 있는 파노라마 (받은 그림)
 *  - 버스킹 무대 3: 거리 위쪽(기타), 가운데(건반), 해변 쪽(타악) — 실제 구역 수와 같다
 *  - 이동 지점: 거리 시작 쪽 택시 정류장
 */
const Q = new URLSearchParams(location.search);
const TEX = (n, ext = 'webp') => `assets/gunamro/${n}${QUALITY.light ? '_2k' : ''}.${ext}`;
const ST = { x: 15, z0: -108, z1: 92 };            // 거리: 가게 앞면 x = ±15, 걷는 구간 z
const PLAZA = 6.5;                                  // 가운데 보행 광장 반폭 (13m)
const PROM = { z0: -122, z1: -108 };                // 해변 산책로
const WATER = -0.6, SHORE = -170;                   // 바다 높이, 물가
const BEACH = { x0: -75, x1: 75 };                  // 모래사장에서 걸을 수 있는 폭
const SUN = new THREE.Vector3(0.62, 0.62, -0.48).normalize();      // 오후 해: 오른쪽(서) 앞, 높이 약 38도
const STAGES = [{ x: -3.2, z: 64, a: 0 }, { x: 3.2, z: 8, a: 0 }, { x: -2.6, z: -62, a: 0 }];
const TAXI = { x: 11.5, z: -44 };                  // R06: 모래사장에서 약 75m (R05 110m). 오른쪽 인도, 화분(z -50)·가로등(z -40)과 떨어지게
const FAR_Z = 240;                                  // 가게 줄·바닥은 여기까지 (걷지는 못하지만 돌아보면 거리가 이어진다)
const TREE_END = -46;                               // 가로수는 여기까지: 거리 끝 60m 는 탁 트인 광장 (실제 구남로 끝 해운대광장처럼, 바다가 거리 끝에 열린다)

/** 모래 높이: 산책로 끝(z -122)에서 0, 물가(z -170) 쪽으로 낮아져 물 밑으로 */
const sandY = (z) => (z >= -150 ? 0 : z >= SHORE ? -0.62 * ((-150 - z) / 20) ** 1.3 : -0.62 - (SHORE - z) * 0.08);
function groundY(x, z) {
  if (z > PROM.z0) { const st = STAGES.find((s) => Math.hypot(x - s.x, z - s.z) < 2.9); return st ? 0.08 : 0; }
  return sandY(z);
}
const inStreet = (x, z) => Math.abs(x) <= ST.x - 0.6 && z >= PROM.z1 && z <= ST.z1;
const inProm = (x, z) => x >= BEACH.x0 && x <= BEACH.x1 && z >= PROM.z0 && z < PROM.z1;
const inSand = (x, z) => x >= BEACH.x0 && x <= BEACH.x1 && z >= SHORE + 1.5 && z < PROM.z0;
const walkable = (x, z) => inStreet(x, z) || inProm(x, z) || inSand(x, z);

/* 맑은 오후: 위는 짙은 파랑, 지평선 쪽 옅은 하늘색. 해 쪽 하늘만 살짝 밝다 */
const TOD = {
  top: 0x2f6fc4, mid: 0x86b6e6, bot: 0xd2e4f2,
  glow: { dir: [SUN.x, SUN.z], color: 0xfff0d8, power: 3, k: 0.25 },
  sun: 0xfff2de, sunI: 2.5, dir: [SUN.x, SUN.y, SUN.z],
  hemiS: 0xc4dcf4, hemiG: 0xbfae94, hemiI: 1.15,
  fog: 0xcfe0ee, fogNear: 160, fogFar: 1800,
  exp: 1.0, bloom: 0.22, night: 0,
};

/* ---------- 시민 23명: 낮이라 서면·부산역보다 많다 ---------- */
const CROWD = {
  walkers: [
    // 바다 쪽으로 걸어가고 돌아오는 사람
    { type: '01', variant: 0, zone: 'sea' }, { type: '02', variant: 1, zone: 'sea' }, { type: '06', variant: 0, zone: 'sea' },
    { type: '03', variant: 2, zone: 'sea' }, { type: '07', variant: 1, zone: 'sea' }, { type: '04', variant: 0, zone: 'sea', slow: true },
    // 가게 앞 구경
    { type: '05', variant: 1, zone: 'shop' }, { type: '02', variant: 2, zone: 'shop' }, { type: '06', variant: 2, zone: 'shop' }, { type: '01', variant: 1, zone: 'shop' }, { type: '04', variant: 2, zone: 'shop', slow: true },
    // 무대 관객 (무대마다 셋: 박수·춤)
    { type: '03', variant: 0, zone: 'st0' }, { type: '07', variant: 0, zone: 'st0' }, { type: '05', variant: 2, zone: 'st0' },
    { type: '01', variant: 2, zone: 'st1' }, { type: '06', variant: 1, zone: 'st1' }, { type: '04', variant: 1, zone: 'st1', slow: true },
    { type: '02', variant: 0, zone: 'st2' }, { type: '03', variant: 1, zone: 'st2' }, { type: '07', variant: 2, zone: 'st2' },
    // 해변을 거니는 사람
    { type: '05', variant: 1, zone: 'beach' }, { type: '06', variant: 0, zone: 'beach' }, { type: '02', variant: 1, zone: 'beach', slow: true },
  ],
  players: [{ type: '05', variant: 0, gear: 'guitar' }, { type: '07', variant: 2, gear: 'keys' }, { type: '02', variant: 2, gear: 'stick' }],
  y: 0,
  yAt: (x, z) => groundY(x, z),
  pick(w, ring, rand) {
    if (w.zone === 'sea') {      // 거리 위쪽 ↔ 해변 산책로·물가를 오간다
      w.leg = !w.leg;
      return w.leg ? { x: -11 + rand() * 22, z: -112 - rand() * (rand() < 0.4 ? 40 : 8) } : { x: -11 + rand() * 22, z: 40 + rand() * 50 };
    }
    if (w.zone === 'shop') { const s = rand() < 0.5 ? -1 : 1; w.side = s; return { x: s * (ST.x - 2.8 - rand() * 0.6), z: ST.z0 + 10 + rand() * (ST.z1 - ST.z0 - 20) }; }
    if (w.zone === 'beach') return { x: BEACH.x0 + 8 + rand() * (BEACH.x1 - BEACH.x0 - 16), z: SHORE + 4 + rand() * 30 };
    const st = STAGES[+w.zone[2]], a = Math.atan2(-st.z, -st.x) + (rand() - 0.5) * 2.2, r = 4 + rand() * 2;      // 무대 앞쪽 반원 (연주자가 보는 쪽)
    return { x: st.x + Math.cos(a) * r, z: st.z + Math.sin(a) * r };
  },
  gathers: () => true,
  pauseFace(w) {
    if (w.zone === 'shop') return w.side > 0 ? Math.PI / 2 : -Math.PI / 2;      // 가게 진열창을 본다
    if (w.zone[0] === 's' && w.zone[1] === 't') { const st = STAGES[+w.zone[2]]; return Math.atan2(st.x - w.x, st.z - w.z); }
    if (w.zone === 'beach') return Math.PI;
    return null;
  },
  arrive(w) {
    if (w.zone[0] === 's' && w.zone[1] === 't') return { pause: 14 + Math.random() * 20, mode: Math.random() < 0.45 ? 'dance' : 'watch' };      // 저마다 즐겁게
    if (w.zone === 'shop') return { pause: 3 + Math.random() * 6 };
    if (w.zone === 'beach') return { pause: 3 + Math.random() * 7, mode: Math.random() < 0.4 ? 'watch' : null };
    return { pause: 0.5 + Math.random() * 2 };
  },
  keep(w) {
    if (walkable(w.x, w.z)) return;
    if (w.z >= PROM.z1) w.x = Math.max(-ST.x + 0.8, Math.min(ST.x - 0.8, w.x));
    else w.x = Math.max(BEACH.x0 + 1, Math.min(BEACH.x1 - 1, w.x));
  },
  walkable: (x, z) => walkable(x, z) && z > PROM.z0 - 30,
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
function loadTex(url, srgb = true) { const t = new THREE.TextureLoader().load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function box(g, w, h, d, m, x, y, z, o = {}) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); if (o.ry) me.rotation.y = o.ry; me.castShadow = !!o.cast; me.receiveShadow = o.recv !== false; g.add(me); return me; }
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

const SIDE = [0xe6e0d6, 0xeceae4, 0xa65c46, 0xb9b7b1, 0x34302c, 0xe2d4be];      // 가게마다 옆벽 색 (흰 타일, 흰 벽, 붉은 벽돌, 콘크리트, 검은 나무, 베이지 회벽)

/* ---------- 가게 줄 배치: 같은 가게가 붙지 않게 섞고, 뒤집고, 색을 조금씩 바꾼다 ---------- */
function shopRow(rand, z1, z0, prevAvoid = -1) {
  const out = []; let z = z1, last = prevAvoid, last2 = -1;
  while (z > z0) {
    let k, tries = 0;
    do { k = Math.floor(rand() * SHOPS.length); tries++; } while (tries < 30 && (k === last || k === last2 || (SHOPS[k].dark && last >= 0 && SHOPS[last].dark)));
    const s = SHOPS[k], h = s.h * (0.92 + rand() * 0.16), w = h * s.aspect;
    const gap = rand() < 0.22 ? 1.2 + rand() * 1.2 : 0;      // 가끔 좁은 골목 틈
    out.push({ k, h, w, z: z - w / 2, flip: rand() < 0.5, tint: 0.9 + rand() * 0.12, warm: (rand() - 0.5) * 0.06 });
    z -= w + gap; last2 = last; last = k;
  }
  const over = (z1 - z0) / (z1 - z);      // 끝을 맞추려고 전체를 조금 늘이거나 줄인다
  for (const p of out) { p.z = z1 - (z1 - p.z) * over; p.w *= over; }
  return out;
}

function build(api) {
  const { scene, quality } = api;
  const env = buildSky(scene, TOD, { shadowSize: quality.shadowSize, span: 48 });
  env.sun.shadow.bias = -0.0005;
  const statics = [], obstacles = [];
  const add = (o) => { scene.add(o); statics.push(o); return o; };
  const rand = rng(4417);

  scene.add(clouds());

  /* ---------- 가게 줄 ---------- */
  const rowL = shopRow(rand, FAR_Z, ST.z0), rowR = shopRow(rand, FAR_Z, ST.z0, rowL[0].k);      // 걷는 구간 뒤(해운대역 쪽)로도 거리가 이어져 보이게
  // 해변 산책로를 따라 바다를 보는 줄 (거리 끝 모퉁이에서 양옆으로)
  const beachL = shopRow(rand, -ST.x - 0.5, -ST.x - 70), beachR = shopRow(rand, 70, ST.x + 0.5);
  const atlas = loadTex(TEX('shops'));
  atlas.anisotropy = 8;
  const panels = [], masses = [];
  const col = new THREE.Color();
  const panel = (p, x, z, ry) => {
    const s = SHOPS[p.k], g = new THREE.PlaneGeometry(p.w, p.h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { let u = uv.getX(i); if (p.flip) u = 1 - u; uv.setXY(i, s.u0 + (s.u1 - s.u0) * u, s.v0 + (s.v1 - s.v0) * uv.getY(i)); }
    col.setRGB(p.tint + p.warm, p.tint, p.tint - p.warm);
    const c = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.rotateY(ry); g.translate(x, p.h / 2, z);
    panels.push(g);
    // 판 뒤의 건물 덩어리: 옆에서·틈으로 봐도 판이 종이처럼 보이지 않게 (판보다 조금 낮게, 옅은 콘크리트색)
    const d = 7, mh = p.h * 0.78, mg = new THREE.BoxGeometry(p.w - 0.3, mh, d);
    mg.translate(0, mh / 2, -d / 2 - 0.08); mg.rotateY(ry); mg.translate(x, 0, z);
    const mc = new Float32Array(mg.attributes.position.count * 3); col.setHex(SIDE[p.k]).multiplyScalar(0.92 * p.tint); for (let i = 0; i < mc.length / 3; i++) col.toArray(mc, i * 3);      // 옆벽 색은 그 가게 앞면의 벽색
    mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
    masses.push(mg);
  };
  for (const p of rowL) panel(p, -ST.x, p.z, Math.PI / 2);      // 왼쪽 줄: 오른쪽(+x)을 본다
  for (const p of rowR) panel(p, ST.x, p.z, -Math.PI / 2);      // 오른쪽 줄: 왼쪽(-x)을 본다
  for (const p of beachL) panel(p, p.z, PROM.z1 + 6, Math.PI);      // 해변 줄: 바다(-z)를 본다 (shopRow 의 z 를 x 로 쓴다)
  for (const p of beachR) panel(p, p.z, PROM.z1 + 6, Math.PI);
  const shopM = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5, side: THREE.FrontSide });
  const shops = new THREE.Mesh(mergeGeometries(panels), shopM);
  shops.receiveShadow = true;
  scene.add(shops);
  const massM = new THREE.MeshLambertMaterial({ vertexColors: true });
  const massMesh = new THREE.Mesh(mergeGeometries(masses), massM);
  massMesh.receiveShadow = true;
  scene.add(massMesh);
  /* 가게 줄 뒤의 땅: 지붕 너머 지평선에 바다가 비치지 않게 (거리 끝 해변 쪽은 비운다). 멀리는 안개에 녹아 도시 너머처럼 */
  const land = new THREE.Mesh(new THREE.PlaneGeometry(5000, 2600).rotateX(-Math.PI / 2), lam(0x9a9890));
  land.position.set(0, -0.05, PROM.z1 + 7 + 1300); scene.add(land);
  // 먼 동네 덩어리: 가게 줄 너머로 낮게 보이는 건물 윤곽 (색 상자, 안개에 녹는다)
  const far = [];
  const fr = rng(808);
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1, x = side * (40 + fr() * 260), z = PROM.z1 + 20 + fr() * 420, w = 14 + fr() * 26, h = 14 + fr() * (Math.abs(x) < 90 ? 22 : 46);
    const g = new THREE.BoxGeometry(w, h, 10 + fr() * 20); g.translate(x, h / 2, z);
    const c = new Float32Array(g.attributes.position.count * 3); col.setHSL(0.08 + fr() * 0.05, 0.08, 0.72 + fr() * 0.12); for (let k = 0; k < c.length / 3; k++) col.toArray(c, k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); far.push(g);
  }
  scene.add(new THREE.Mesh(mergeGeometries(far), new THREE.MeshLambertMaterial({ vertexColors: true })));

  /* ---------- 바닥: 가운데 무늬 포장 광장 + 양옆 인도 + 미리 구운 오후 그늘 ---------- */
  const shade = bakeShade(rowR);
  const plazaTex = paveTexture('plaza'), walkTex = paveTexture('walk');
  const shadeOn = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShade = { value: shade };
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vGW;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vGW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uShade; varying vec2 vGW;\nvoid main() {')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec2 suv = vec2((vGW.x + ${SH.x}.0) / ${SH.w}.0, (vGW.y - ${SH.z0}.0) / ${SH.d}.0);
          float lit = (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) ? 1.0 : texture2D(uShade, suv).r;
          reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit;      // 건물·가로수 그늘 (해가 고정이라 미리 구웠다)`);
    };
    m.customProgramCacheKey = () => 'gunamro-shade';
    return m;
  };
  const floorM = shadeOn(std(0xffffff, { map: plazaTex, roughness: 0.82 }));
  const walkM = shadeOn(std(0xffffff, { map: walkTex, roughness: 0.86 }));
  const plane = (x0, x1, z0, z1, m, rp) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / rp, -p.getZ(i) / rp);
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; scene.add(me); return me;
  };
  plane(-PLAZA, PLAZA, PROM.z1, FAR_Z, floorM, 4);
  plane(-ST.x - 0.5, -PLAZA, PROM.z1, FAR_Z, walkM, 3);
  plane(PLAZA, ST.x + 0.5, PROM.z1, FAR_Z, walkM, 3);
  // 광장과 인도 사이 낮은 경계석 줄 (눈에 띄는 선)
  const curbM = std(0xcfc6b8, { roughness: 0.7 });
  const curbs = new THREE.Group();
  for (const sx of [-1, 1]) box(curbs, 0.3, 0.05, FAR_Z - PROM.z1, curbM, sx * PLAZA, 0.025, (FAR_Z + PROM.z1) / 2);
  add(curbs);
  // 해변 산책로: 나무 데크 (거리 끝 모퉁이 건물 앞까지)
  const deckM = shadeOn(std(0xffffff, { map: paveTexture('deck'), roughness: 0.8 }));
  plane(-800, 800, PROM.z0, PROM.z1, deckM, 4);
  plane(-800, -ST.x - 0.5, PROM.z1, PROM.z1 + 7, deckM, 4);
  plane(ST.x + 0.5, 800, PROM.z1, PROM.z1 + 7, deckM, 4);
  // 산책로 끝 낮은 턱 (모래와 경계)
  add((() => { const g = new THREE.Group(); box(g, 1600, 0.35, 0.4, std(0xe2d8c8), 0, 0.12, PROM.z0 + 0.2); return g; })());

  /* ---------- 모래사장 · 바다 ---------- */
  const skyRef = { top: TOD.top, mid: TOD.mid, bot: 0xa8cce8, glow: 0xfff0d0, sun: 0xfff6e8, deep: 0x1d4e76 };      // 바다가 비추는 지평선은 조금 더 파랗게 (거리 끝에서 바다가 하얗게 바래지 않게)
  const sea = buildSea({ level: WATER, sunDir: SUN, sky: skyRef, fog: { color: TOD.fog, far: 5200 }, shore: { z: SHORE + 0.5, w: 5 } });      // 안개를 멀리: 거리 끝에서 바다가 하얗게 바래지 않고 파랗게
  scene.add(sea.mesh);
  const foam = buildFoam({ x0: -800, x1: 800, z0: SHORE - 6, z1: SHORE + 8, yAt: sandY, color: [1, 1, 1], bright: 1.0 });
  scene.add(foam.mesh);
  const sand = buildSand({ w: 1600, z0: -240, z1: PROM.z0, yAt: sandY, wetZ: SHORE + 8, tint: 0xfff2dc, base: '#eedcbc', repeat: [64, 12], wetMul: 0.6, wetTint: [0.88, 0.88, 0.94], reflect: 0.22, puddles: false,      /* 낮에는 물웅덩이가 회색 얼룩처럼 보여 뺐다 */ sky: { hor: TOD.bot, mid: TOD.mid, glow: 0xfff0d0, sunDir: SUN } });
  scene.add(sand.mesh);
  const prints = buildFootprints({
    yAt: (x, z) => groundY(x, z),
    trails: [
      { pts: [[-4, -122.5], [-2, -135], [3, -150], [6, -162], [4, -166]] },
      { pts: [[-60, SHORE + 6], [-30, SHORE + 5], [0, SHORE + 6.5], [30, SHORE + 5.4], [60, SHORE + 6.2]] },
    ],
    spots: [{ x: 0, z: -124, r0: 0.5, r1: 6, n: 50 }],
    color: 0x8a7258, opacity: 0.45,
  });
  if (prints) scene.add(prints);

  /* ---------- 먼 풍경: 바다를 보고 왼쪽 앞 엘시티 ---------- */
  scene.add(skyline());

  /* ---------- 가로수 두 줄 + 화단·벤치 ---------- */
  const treeSpots = [];
  for (let z = FAR_Z - 8; z > TREE_END; z -= 12) for (const s of [-1, 1]) treeSpots.push([s * 9.4, 0.4, z + (s > 0 ? 6 : 0)]);
  const planterM = std(0xbdb2a2, { roughness: 0.8 }), soilM = std(0x3a3226, { roughness: 1 });
  const woodM = std(0x8a6444, { roughness: 0.7 }), ironM = std(0x34363c, { metalness: 0.4, roughness: 0.5 });
  const furn = new THREE.Group();
  for (const [x, , z] of treeSpots) {
    box(furn, 2.2, 0.4, 2.2, planterM, x, 0.2, z, { cast: true });      // 나무 밑 네모 화단 (앉을 수 있는 높이는 아니다)
    box(furn, 1.9, 0.04, 1.9, soilM, x, 0.41, z);
    obstacles.push({ x, z, r: 1.3 });
  }
  const benches = [];
  for (const [x, , z] of treeSpots.filter((_, i) => i % 3 === 1)) {      // 세 그루에 하나꼴로 나무 곁 벤치 (광장을 보고 앉는다)
    const bx = x - Math.sign(x) * 0.2, bz = z + 2.6;
    benches.push(bench(furn, bx, bz, x > 0 ? -Math.PI / 2 : Math.PI / 2, woodM, ironM));      // 엔진이 앉는 자리를 만든다 (벤치 묶음을 넘긴다)
    obstacles.push({ x: bx, z: bz, r: 0.9 });
  }
  // 가로등 (낮이라 켜지지 않는다): 인도 쪽에 드문드문
  for (let z = FAR_Z - 4; z > ST.z0; z -= 24) for (const s of [-1, 1]) { box(furn, 0.14, 5.6, 0.14, ironM, s * 12.6, 2.8, z - (s > 0 ? 12 : 0), { cast: true }); box(furn, 0.9, 0.16, 0.3, ironM, s * 12.2, 5.6, z - (s > 0 ? 12 : 0)); obstacles.push({ x: s * 12.6, z: z - (s > 0 ? 12 : 0), r: 0.3 }); }
  // 가게 앞 소품은 몇 곳만: 카페 의자·탁자, 큰 화분
  const potM = std(0xb06a48, { roughness: 0.9 });
  const potSpots = [];      // 화분 나무: 가로수와 같은 사진 질감 나무를 작게 (둥근 덩어리 대신)
  const pot = (x, z) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.8, 12), potM); p.position.set(x, 0.4, z); p.castShadow = true; furn.add(p); box(furn, 0.7, 0.04, 0.7, soilM, x, 0.79, z); potSpots.push([x, 0.62, z]); obstacles.push({ x, z, r: 0.5 }); };
  const cafe = (x, z, s) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16), woodM); t.position.set(x, 0.74, z); t.castShadow = true; furn.add(t);
    box(furn, 0.06, 0.72, 0.06, ironM, x, 0.36, z);
    for (const dz of [-0.62, 0.62]) { box(furn, 0.42, 0.04, 0.42, woodM, x, 0.45, z + dz, { cast: true }); box(furn, 0.42, 0.42, 0.04, woodM, x - s * 0.0, 0.68, z + dz * 1.45, { cast: true }); }
    obstacles.push({ x, z, r: 1.0 });
  };
  for (const [z, s] of [[52, -1], [21, 1], [-28, -1], [-80, 1]]) { cafe(s * 13.2, z, s); cafe(s * 13.2, z - 2.4, s); pot(s * 14.1, z + 2.2); }
  for (const [z, s] of [[73, 1], [-4, -1], [-50, 1]]) { pot(s * 14.1, z); pot(s * 14.1, z - 5); }
  add(furn);
  let trees = null;
  buildImpostorTrees(scene, treeSpots, { aut: 0.12, scale: 0.36, seed: 77 }).then((t) => { trees = t; }).catch((e) => console.warn('trees', e));
  buildImpostorTrees(scene, potSpots, { aut: 0.05, scale: 0.085, seed: 91 }).catch((e) => console.warn('pots', e));      // 화분 나무는 늘 판 그대로

  /* ---------- 버스킹 무대 3곳 (+ 타악 무대의 북) ---------- */
  for (const s of STAGES) makeStageFloor(scene, { x: s.x, z: s.z, r: 3, style: 'deck', glow: 0xffd6a0 });
  {
    const s = STAGES[2], ry = Math.atan2(-s.x, -s.z);
    const drum = new THREE.Group();
    const shell = std(0xb4332e, { roughness: 0.45, metalness: 0.1 }), head = std(0xeee8dc, { roughness: 0.6 });
    const d1 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 20), [shell, head, head]); d1.position.set(0, 0.55, 0); drum.add(d1);
    for (const a of [0, 2.1, 4.2]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4), ironM); l.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3); drum.add(l); }
    drum.position.set(s.x + Math.sin(ry) * 0.62, 0.08, s.z + Math.cos(ry) * 0.62); drum.traverse((o) => { o.castShadow = true; });
    scene.add(drum);
  }

  /* ---------- 택시 정류장 (이동 지점) ---------- */
  const taxi = new THREE.Group();
  box(taxi, 0.12, 2.8, 0.12, ironM, TAXI.x + 1.2, 1.4, TAXI.z, { cast: true });
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const cg = c.getContext('2d');
  cg.fillStyle = '#f2c230'; cg.fillRect(0, 0, 256, 128); cg.fillStyle = '#1b1b1f'; cg.font = '64px "Jua", sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText('TAXI', 128, 70);
  const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshStandardMaterial({ map: tt, side: THREE.DoubleSide, roughness: 0.6 }));
  sign.position.set(TAXI.x + 1.2, 2.6, TAXI.z); sign.rotation.y = Math.PI / 2; taxi.add(sign);
  scene.add(taxi);
  obstacles.push({ x: TAXI.x + 1.2, z: TAXI.z, r: 0.4 });

  const batch = mergeStatic(scene, statics, 'gunamro');
  const M = {
    env, obstacles, stations: [], stages: STAGES, benches, walls: [], columns: [],
    spawn: new THREE.Vector3(1, 0, -46),
    walkable, groundY,
    busk: [0, 1, 2],
    markerDisc: false,
    stageLight: { color: 0xfff0dc, k: 0.12, r: 3.4 },
    portal: { pos: { x: TAXI.x, z: TAXI.z }, face: Math.PI, arrive: { x: 2.5, z: -48, face: Math.PI }, arriveDist: 7, arrivePitch: 0.07 },      // 택시에서 내려 거리 가운데로: 양옆 가게 사이로 바다가 열린다
    photoText: { title: '바다로 가는 길', place: '해운대 구남로', file: 'gunamro-street' },
    enterToast: '구남로입니다. 이 길 끝이 해운대 바다입니다',
    outFace: () => 0,
    enterFace: () => Math.PI,
    clickTarget(hit) {
      if (Math.abs(hit.x) > 300 || hit.z < -260 || hit.z > 160) return false;
      if (walkable(hit.x, hit.z)) return true;
      if (hit.z >= PROM.z1) { hit.x = Math.max(-ST.x + 0.7, Math.min(ST.x - 0.7, hit.x)); hit.z = Math.min(ST.z1, hit.z); return true; }
      hit.x = Math.max(BEACH.x0, Math.min(BEACH.x1, hit.x)); hit.z = Math.max(SHORE + 1.6, hit.z);
      return true;
    },
    camClamp(vA, vB) {      // 카메라가 가게 판 뒤로 나가지 않게
      if (vB.z > PROM.z1 - 1) vB.x = Math.max(-ST.x + 0.6, Math.min(ST.x - 0.6, vB.x));
      else if (Math.abs(vB.x) > ST.x && vB.z > PROM.z1 + 5) vB.z = PROM.z1 + 5;      // 해변 줄 가게 판 뒤로도 나가지 않게
      vB.y = Math.max(vB.y, groundY(vB.x, vB.z) + 0.5, WATER + 0.6);
    },
    clampDrop: (x, z) => (walkable(x, z) ? [x, z] : [Math.max(-ST.x + 1, Math.min(ST.x - 1, x)), Math.max(PROM.z0, Math.min(ST.z1 - 1, z))]),
    timeUpdate: (dt, instant) => { if (instant) document.getElementById('clock').textContent = '오후'; },
    introCam: (cam, camera) => { cam.pos.set(4, 14, 110); cam.look.set(-2, 4, -150); camera.position.copy(cam.pos); camera.lookAt(cam.look); },
    update(dt) { env.follow(api.player.pos); sea.update(dt); foam.update(dt); },
    beforeRender(camera) { if (trees) trees.update(camera.position); },
    debug: { batch, env, sea, shops },
  };
  if (Q.has('debug')) console.log('gunamro batch', batch, 'panels', panels.length);
  return M;
}

function bench(g, x, z, ry, wood, iron) {
  const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry;
  box(b, 2.0, 0.08, 0.46, wood, 0, 0.45, 0, { cast: true });
  box(b, 2.0, 0.34, 0.06, wood, 0, 0.7, -0.22, { cast: true });
  for (const s of [-0.85, 0.85]) box(b, 0.08, 0.45, 0.42, iron, s, 0.22, 0, { cast: true });
  g.add(b);
  return b;
}

/* ---------- 미리 구운 그늘: 오른쪽(해 쪽) 가게 줄과 가로수가 오후 해에 드리우는 그림자 ----------
 * 해가 고정이라 한 번 그려 둔다. 바닥 재질이 이 그림으로 직사광만 줄인다 (하늘빛은 그대로 → 그늘이 검지 않고 푸르스름) */
const SH = { x: 20, w: 40, z0: -125, d: 370 };
function bakeShade(rowR) {
  const PX = 7, W = SH.w * PX, H = SH.d * PX;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const P = (x, z) => [(x + SH.x) * PX, (z - SH.z0) * PX];
  const k = 1 / Math.tan(Math.asin(SUN.y)), hx = -SUN.x / Math.hypot(SUN.x, SUN.z), hz = -SUN.z / Math.hypot(SUN.x, SUN.z);      // 높이 1m 당 그림자가 뻗는 방향·길이
  g.filter = 'blur(2px)';
  g.fillStyle = 'rgba(0,0,0,1)';
  for (const p of rowR) {
    const h = p.h * 0.94, za = p.z + p.w / 2, zb = p.z - p.w / 2, dx = hx * k * h, dz = hz * k * h;
    g.beginPath();
    g.moveTo(...P(ST.x, za)); g.lineTo(...P(ST.x, zb)); g.lineTo(...P(ST.x + dx, zb + dz)); g.lineTo(...P(ST.x + dx, za + dz)); g.closePath(); g.fill();
  }
  g.filter = 'blur(6px)';
  g.fillStyle = 'rgba(0,0,0,0.55)';      // 가로수 그늘: 나무 높이 약 7m 의 그림자 자리에 성긴 둥근 그늘
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let z = FAR_Z - 8; z > TREE_END; z -= 12) for (const sx of [-1, 1]) {
    const tx = sx * 9.4 + hx * k * 5.5, tz = z + (sx > 0 ? 6 : 0) + hz * k * 5.5;
    for (let i = 0; i < 7; i++) { const [px, pz] = P(tx + (r() - 0.5) * 4, tz + (r() - 0.5) * 4); g.beginPath(); g.arc(px, pz, (1 + r() * 1.3) * PX, 0, Math.PI * 2); g.fill(); }
  }
  g.filter = 'none';
  // 그늘이 너무 깊지 않게: 그늘 = 직사광 22% 만 남김
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = 0.22 + 0.78 * d[i] / 255; d[i] = d[i + 1] = d[i + 2] = v * 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** 바닥 포장 그림 (코드로 그림). plaza: 4m 칸마다 짙은 가로 띠가 있는 세 가지 색 판석, walk: 회색 작은 블록, deck: 해변 나무 데크 */
function paveTexture(kind) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let sd = kind === 'plaza' ? 21 : kind === 'walk' ? 33 : 45; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  if (kind === 'plaza') {      // 그림 한 장 = 4m. 판석 60×30cm 엇갈려 깔기, 1m 마다 가로 줄 색이 바뀌고 4m 마다 짙은 띠
    const tones = ['#e4d6c2', '#d8c8b2', '#ece2d2', '#cdbba4'];
    const pw = S / 4 * 0.6, ph = S / 4 * 0.3;
    for (let y = 0, row = 0; y < S; y += ph, row++) {
      const off = (row % 2) * pw / 2;
      for (let x = -pw; x < S + pw; x += pw) { g.fillStyle = row % 13 === 0 ? '#9f8a74' : tones[(r() * tones.length) | 0]; g.fillRect(x + off, y, pw - 3, ph - 3); }
    }
    g.fillStyle = 'rgba(80,60,44,0.35)'; for (let y = 0; y < S; y += ph) g.fillRect(0, y + ph - 3, S, 3);
  } else if (kind === 'walk') {      // 그림 한 장 = 3m. 회색 블록 20×10cm 헤링본 비슷하게 (작게 반복)
    g.fillStyle = '#b9b4ab'; g.fillRect(0, 0, S, S);
    const bw = S / 15, bh = S / 30;
    for (let y = 0, row = 0; y < S; y += bh, row++) for (let x = (row % 2) * bw / 2 - bw; x < S; x += bw) { const v = 170 + (r() * 30) | 0; g.fillStyle = `rgb(${v + 6},${v + 2},${v - 6})`; g.fillRect(x + 1, y + 1, bw - 2, bh - 2); }
  } else {      // 나무 데크: 길게 이어진 널판 (그림 한 장 = 4m)
    g.fillStyle = '#a07a58'; g.fillRect(0, 0, S, S);
    const n = 28, bh = S / n;
    for (let i = 0; i < n; i++) { const v = (r() - 0.5) * 30; g.fillStyle = `rgb(${172 + v | 0},${132 + v | 0},${96 + v | 0})`; g.fillRect(0, i * bh + 1.5, S, bh - 3); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(60,40,24,0.4)'; g.fillRect(r() * S, ((r() * n) | 0) * bh, 2, bh); }
  }
  const img = g.getImageData(0, 0, S, S), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 14; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** 옅은 뭉게구름 (코드 무늬, 하늘에 한 번에 그린다) */
function clouds() {
  const U = { uSun: { value: SUN.clone() } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vD;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 R = mat2(0.8, 0.6, -0.6, 0.8); for (int i = 0; i < 5; i++) { v += a * noise(p); p = R * p * 2.03 + 17.0; a *= 0.5; } return v; }
      void main() {
        float h = vD.y; if (h < 0.0) discard;
        vec2 uv = vD.xz / (h + 0.22) * 1.6;
        float n = fbm(uv + vec2(5.0, 2.0)) * 0.7 + fbm(uv * 2.4 + 9.0) * 0.3;
        float cov = smoothstep(0.58, 0.74, n) * smoothstep(0.03, 0.12, h) * (1.0 - smoothstep(0.45, 0.8, h));
        if (cov < 0.01) discard;
        float s = max(dot(normalize(vD), uSun), 0.0);
        vec3 lit = mix(vec3(0.82, 0.86, 0.93), vec3(1.0, 0.99, 0.96), smoothstep(0.55, 0.8, n));      // 아래는 옅은 회청, 위는 흰색
        lit += vec3(0.08, 0.06, 0.03) * pow(s, 4.0);
        gl_FragColor = vec4(lit, cov * 0.85);
      }`,
  });
  const me = new THREE.Mesh(new THREE.SphereGeometry(1650, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), m);
  me.renderOrder = -0.95;
  return me;
}

/** 엘시티 파노라마: 바다를 보고 왼쪽 앞(동쪽, 미포 쪽). 하늘은 그림에서 뺐다 (투명).
 * 실제 해운대 해변은 동쪽 끝(미포)에서 바다 쪽으로 굽어, 해변 가운데서 보면 엘시티가 왼쪽 앞 물 건너에 선다.
 * → 원기둥 조각을 그 방향에 세우고, 앞에 '먼 해안선' 띠(모래 줄 + 낮은 동네, 안개빛)를 왼쪽 해변에서 엘시티 밑동까지 이어 붙인다 */
const PANO = { R: 1500, H: 560, dir: Math.atan2(-0.59, -0.81) };      // dir: 원기둥 각 (점 = (sin, cos))
function fadeX(ends = 0.12) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 4; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#000'); gr.addColorStop(ends, '#fff'); gr.addColorStop(1 - ends, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 4);
  return new THREE.CanvasTexture(c);
}
function skyline() {
  const g = new THREE.Group();
  const t = loadTex(TEX('skyline'));
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;      // 원기둥 안쪽에서 보면 좌우가 뒤집혀 보이므로 되돌린다
  const { R, H } = PANO, arc = (H * (1472 / 640)) / R;
  const m = new THREE.MeshBasicMaterial({ map: t, alphaMap: fadeX(0.1), transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.BackSide, fog: false });
  // 1.5km 의 대기: 하늘 지평선색으로 옅고 푸르게 (밑동 쪽일수록 더 짙은 안개 → 해안선 띠와 같은 옅은 빛으로 이어진다)
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float hz = 0.2 + 0.26 * (1.0 - smoothstep(0.02, 0.3, vMapUv.y));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.80, 0.88, 0.95), hz);`);
  };
  const me = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 32, 1, true, 0, arc), m);
  me.rotation.y = PANO.dir - arc / 2;
  me.position.set(0, H / 2 + WATER - 30, -150);      // 밑동은 먼 해안선 띠 뒤로 조금 숨긴다
  me.renderOrder = -0.8;
  g.add(me);
  // 먼 해안선 띠: 왼쪽(해변이 이어지는 쪽, 약 -95도)에서 엘시티 오른쪽 끝(미포 언덕)까지
  const W = 1024, Hh = 64, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const cg = c.getContext('2d');
  let sd = 13; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < W; x += 3 + r() * 6) { const h = 8 + r() * 30 * (0.55 + 0.45 * Math.sin(x / W * 9)); const v = 168 + r() * 50; cg.fillStyle = `rgb(${v},${v - 4},${v - 12})`; cg.fillRect(x, Hh - 12 - h, 3 + r() * 7, h); }      // 낮은 동네 (밝은 벽, 옅은 안개빛)
  cg.fillStyle = '#6f8a6a'; for (let x = 0; x < W; x += 2) { const h = 3 + r() * 6; cg.fillRect(x, Hh - 13 - h, 2, h); }      // 소나무 띠
  cg.fillStyle = '#efe0c2'; cg.fillRect(0, Hh - 12, W, 8);       // 모래 줄
  cg.fillStyle = '#f6f8fa'; cg.fillRect(0, Hh - 4, W, 2);        // 물가 흰 거품 줄
  const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace;
  const a0 = -Math.PI / 2 - 0.08, a1 = PANO.dir - arc / 2 + 0.04;      // 각 범위: a0 = 왼쪽 해변이 이어지는 쪽(-x), a1 = 엘시티 오른쪽 끝(바다 쪽, 각 -π 에 가까운 끝)
  const lo = Math.min(a0, a1), sa = Math.abs(a1 - a0), SR = 1440, SH = 64;
  const strip = new THREE.Mesh(new THREE.CylinderGeometry(SR, SR, SH, 48, 1, true, lo, sa), new THREE.MeshBasicMaterial({ map: st, alphaMap: fadeX(0.06), transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, color: 0xd2dee6 }));
  st.wrapS = THREE.RepeatWrapping; st.repeat.x = -sa * SR / 900; st.offset.x = 0;
  strip.position.set(0, SH / 2 + WATER - 1.5, -150);
  strip.renderOrder = -0.79;
  g.add(strip);
  return g;
}

export default {
  id: 'gunamro',
  name: '해운대 구남로',
  brand: '해운대 구남로',
  floorY: 0,
  text: '해운대구남로TAXI',
  crowd: CROWD,
  crowdSeed: 52,
  entry: {
    brand: '화혜목 / HAEUNDAE',
    title: '해운대 구남로',
    era: '오후',
    caption: '인디 · 거리예술 / 1인용 3D 체험',
    note: '해운대 구남로를 바탕으로 다시 그린 가상 공간입니다.\n남긴 작품은 이 브라우저에만 저장됩니다.',
    loading: '바다로 열린 거리를 준비하고 있습니다…',
    ready: '거리가 준비되었습니다. 나만의 캐릭터로 들어가세요.',
    start: '거리로 들어가기 →',
    emblem: null,
  },
  copy: {
    gateLead: '바다로 이어지는 보행 거리와 무대 세 곳이 기다립니다. 나중에 언제든 바꿀 수 있습니다.',
    gateNote: '해운대 구남로를 바탕으로 다시 그린 상상의 공간입니다. 실제 배치와 다른 곳이 있습니다. 로그인도 채팅도 없습니다.',
    helpIntro: '해운대역에서 바다로 이어지는 거리입니다. 로그인도 채팅도 없고, 남긴 것은 이 기기에만 저장됩니다.',
    helpLook: '둘러봅니다. 위로 끌면 하늘까지 올려다봅니다',
    helpE: '눈앞의 행동 (버스킹 무대, 이동 지점, 종이 줍기 등)',
    helpPlace: '거리와 해변 산책로, 모래사장을 걸을 수 있습니다. 바다에는 들어가지 않습니다.',
    helpTime: '이 거리는 늘 맑은 오후입니다.',
    stamp: ['해운대', '구남로'],
  },
  build,
};
