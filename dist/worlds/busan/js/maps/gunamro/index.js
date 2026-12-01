import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from '../../batch.js';
import { QUALITY } from '../../quality.js';
import { buildSky } from '../../sky.js';
import { buildImpostorTrees } from '../../trees.js';
import { makeStageFloor } from '../../stage.js';
import { buildSea, buildFoam, buildSand, buildFootprints } from '../../beach.js';
import { SHOPS } from './shops.js';
import { applyNight } from '../../util.js';
import { place, setRenderer, updateBuildings } from '../../buildings.js';
import { buildLaneTraffic } from '../../vehicles.js';
import { taxiSign } from '../../taxi.js';
import { hangoutKit, membersFrom, MAT } from '../../hangout.js';
import { buildShopBlocks, buildSigns, signsForBlocks, windowTexture, boxBuilding } from '../../streetfront.js';

/*
 * 해운대 구남로 (맑은 오후, 고정).
 *
 * 실제 (R04 조사): 구남로는 해운대역에서 해운대 해수욕장까지 길이 약 490m, 폭 30m. 가운데 13m 는 차 없는 보행 광장이고
 *  버스킹 구역 3곳(음악 2, 공연 1)이 있다. 거리는 북서(해운대역) → 남동(바다)으로 곧게 뻗어 해수욕장 가운데쯤에서 바다와 만난다.
 *  해변 끝에서 바다를 보면 왼쪽(동쪽, 미포 쪽)에 엘시티 초고층 세 동, 오른쪽(서쪽) 끝은 동백섬·마린시티.
 *
 * 게임 좌표: -z = 바다(남남동), +z = 해운대역 쪽, +x = 서쪽(오른쪽). 오후 해는 오른쪽 앞(서남서) 위.
 *  - 걷는 거리: 바다가 보이는 마지막 200m 만 (z 92 → -108). 폭 30m 전체를 걷는다 (가운데 13m 무늬 포장 광장 + 양옆 인도)
 *  - R08 정합성: 폭 30m = 가운데 보행 광장 13m + 양옆 [경계 화단 0.5 + 차로 3.5 + 인도 4.5]. 오른쪽 차로는 바다 쪽으로, 왼쪽은 해운대역 쪽으로 (오른쪽 통행)
 *      거리 끝에서 차는 해변 도로로 우회전해 빠진다 (광장과 해변 사이를 차가 가로지르지 않는다). 건널목 셋 (차가 사람 앞에서 선다)
 *  - 양옆 가게: 받은 가게 앞면 그림 6장을 부피 있는 상자로 (엔진 streetfront.js) + 간판 1~3층·돌출 간판·차양. 뒤로 중·고층 (서면 모델 재사용)
 *  - 거리 끝 오른쪽: 큰 호텔(16층)과 대형 디지털 전광판 (옥외광고 자유표시구역 '해운대스퀘어'. 화면은 화혜목 안의 그림·공연 안내)
 *  - 음악분수: 보행 광장 가운데 바닥 분수 (길이 42m, 폭 8m). 오후 운영 시간이라 낮은 물줄기
 *  - 나무: 보행 광장 위 가로수 두 줄은 실제와 달라 뺐다. 광장 가장자리 화단 띠(낮은 관목), 띄엄띄엄 작은 나무 화분, 가게 앞 화분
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
/* R08 차로: 광장 가장자리(6.5) → 경계 화단(~7.0) → 차로(7.0~10.5, 가운데 8.75) → 인도(10.5~15). 거리 끝 해변 도로는 z -101 ~ -108 (|x| > 10.5) */
const LANE = { in: 7.0, out: 10.5, mid: 8.75 };
const BROAD = { z0: -108, z1: -101, zl: -104.5 };      // 해변 도로
const CROSS = [40, -16, -42];                          // 건널목 z (거리 위쪽, 가운데, 택시 정류장 앞)
const FOUNT = { x: 4, z0: 15, z1: 57 };                // 음악분수: 광장 가운데, 무대 1·2 사이 (길이 42m, 폭 8m)
const HOTEL = { x0: 15.5, x1: 47.5, z0: -100, z1: -58, h: 58 };      // 거리 끝 오른쪽 큰 호텔 (16층)

/** 모래 높이: 산책로 끝(z -122)에서 0, 물가(z -170) 쪽으로 낮아져 물 밑으로 */
const sandY = (z) => (z >= -150 ? 0 : z >= SHORE ? -0.62 * ((-150 - z) / 20) ** 1.3 : -0.62 - (SHORE - z) * 0.08);
function groundY(x, z) {
  if (z > PROM.z0) { const st = STAGES.find((s) => Math.hypot(x - s.x, z - s.z) < 2.9); return st ? 0.08 : 0; }
  return sandY(z);
}
const onCross = (x, z) => CROSS.some((c) => Math.abs(z - c) < 2.2) && Math.abs(x) <= ST.x - 0.6;
const inStreet = (x, z) => (Math.abs(x) <= PLAZA - 0.2 && z >= PROM.z1 && z <= ST.z1) || (Math.abs(x) >= LANE.out + 0.2 && Math.abs(x) <= ST.x - 0.6 && z >= BROAD.z1 + 1.2 && z <= ST.z1) || (onCross(x, z) && z <= ST.z1);      // 광장 + 양옆 인도 + 건널목 (차로는 못 들어간다)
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
    // 광장을 어슬렁거리는 구경꾼 (R09: 걷는 범위가 좁아 무대로 모일 사람이 적었다)
    { type: '06', variant: 2, zone: 'plaza' }, { type: '03', variant: 2, zone: 'plaza' }, { type: '01', variant: 0, zone: 'plaza' }, { type: '07', variant: 1, zone: 'plaza', slow: true },
    // 해변을 거니는 사람
    { type: '05', variant: 1, zone: 'beach' }, { type: '06', variant: 0, zone: 'beach' }, { type: '02', variant: 1, zone: 'beach', slow: true },
  ],
  players: [{ type: '05', variant: 0, gear: 'guitar' }, { type: '07', variant: 2, gear: 'keys' }, { type: '02', variant: 2, gear: 'stick' }],
  y: 0,
  yAt: (x, z) => groundY(x, z),
  pick(w, ring, rand) {
    if (w.zone === 'sea') {      // 거리 위쪽 ↔ 해변 산책로·물가를 오간다
      w.leg = !w.leg;
      return w.leg ? { x: -5.5 + rand() * 11, z: -112 - rand() * (rand() < 0.4 ? 40 : 8) } : { x: -5.5 + rand() * 11, z: 40 + rand() * 50 };      // 광장 안으로만 (차로를 건너지 않게)
    }
    if (w.zone === 'shop') { const s = w.side || (rand() < 0.5 ? -1 : 1); w.side = s; return { x: s * (ST.x - 2.4 - rand() * 0.6), z: -80 + rand() * (ST.z1 + 70) }; }      // 한쪽 인도에서만 오간다
    if (w.zone === 'beach') return { x: BEACH.x0 + 8 + rand() * (BEACH.x1 - BEACH.x0 - 16), z: SHORE + 4 + rand() * 30 };
    if (w.zone === 'plaza') { const st = STAGES[Math.floor(rand() * 3)]; return { x: -5 + rand() * 10, z: st.z - 14 + rand() * 28 }; }      // 무대 근처 광장을 오간다
    const st = STAGES[+w.zone[2]], a = Math.atan2(-st.z, -st.x) + (rand() - 0.5) * 2.2, r = 4 + rand() * 2;      // 무대 앞쪽 반원 (연주자가 보는 쪽)
    return { x: Math.max(-PLAZA + 0.6, Math.min(PLAZA - 0.6, st.x + Math.cos(a) * r)), z: st.z + Math.sin(a) * r };      // 관객도 광장 안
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
    if (w.z >= PROM.z1) w.x = w.zone === 'shop' ? w.side * Math.max(LANE.out + 0.4, Math.min(ST.x - 0.8, Math.abs(w.x))) : Math.max(-PLAZA + 0.4, Math.min(PLAZA - 0.4, w.x));
    else w.x = Math.max(BEACH.x0 + 1, Math.min(BEACH.x1 - 1, w.x));
  },
  walkable: (x, z) => walkable(x, z) && z > PROM.z0 - 30,
  reach: 34,      // 광장이 좁고 길어 조금 더 멀리 있는 사람도 부른다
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
  applyNight(0);      // 낮: 차 등·간판 밝기를 낮 값으로
  setRenderer(api.renderer, scene);
  const statics = [], obstacles = [];
  const add = (o) => { scene.add(o); statics.push(o); return o; };
  const rand = rng(4417);

  scene.add(clouds());

  /* ---------- 가게 줄: 받은 가게 그림 6장을 부피 있는 상자로 (R08) ----------
   * 왼쪽 줄은 오른쪽(+x)을, 오른쪽 줄은 왼쪽(-x)을 본다. 거리 끝 오른쪽은 호텔 자리라 오른쪽 줄은 그 앞에서 끝난다.
   * 해변을 보는 줄은 거리 끝 모퉁이에서 양옆으로 (오른쪽은 호텔 너머부터) */
  const rowL = shopRow(rand, FAR_Z, -86), rowR = shopRow(rand, FAR_Z, HOTEL.z1 - 0.5, rowL[0].k);
  const beachL = shopRow(rand, -ST.x - 0.5, -ST.x - 70), beachR = shopRow(rand, HOTEL.x1 + 60, HOTEL.x1 + 1);
  const col = new THREE.Color();
  const blockList = [];
  const toBlock = (p, x, z, rot) => { const s = SHOPS[p.k]; blockList.push({ u0: s.u0, u1: s.u1, v0: s.v0, v1: s.v1, h: p.h, flip: p.flip, x, z, rot, d: 9 + ((p.z * 7.3) % 1 + 1) % 1 * 7, y: 0 }); };
  for (const p of rowL) toBlock(p, -ST.x, p.z, Math.PI / 2);
  for (const p of rowR) toBlock(p, ST.x, p.z, -Math.PI / 2);
  for (const p of beachL) toBlock(p, p.z, BROAD.z1 + 0.5, Math.PI);      // 해변 줄 (shopRow 의 z 를 x 로 쓴다)
  for (const p of beachR) toBlock(p, p.z, BROAD.z1 + 0.5, Math.PI);
  const WORDS = ['카페', '치킨', '호프', '편의점', '노래방', '횟집', '돼지국밥', '밀면', '약국', '화장품', '기념품', '디저트', '브런치', '베이커리', '수제버거', '분식', '게스트하우스', '오락실', '아이스크림', '생맥주', '버블티', '꼼장어', '안경', '신발'];
  let signs = null, shops = null;
  buildShopBlocks({ image: TEX('shops'), mPerPx: 0.02, blocks: blockList, seed: 12 }).then((r) => {
    shops = r.group; scene.add(r.group);
    signs = buildSigns([...signsForBlocks(r.blocks, WORDS, { seed: 33, vEvery: 1, awnEvery: 2, upper: 0.85, third: 0.55 }), ...hotelSigns], { glow: 0.08 });      // 낮이라 간판 빛은 아주 약하게
    scene.add(signs.mesh);
  }).catch((err) => { if (Q.has('debug')) console.error('gunamro shops', err); });
  /* 뒤 중·고층: 서면 건물 모델 3종 (가게 줄 너머로 보이는 5~15층). 모델 그림 그대로, 크기·방향을 바꿔 섞는다 */
  const BACK = [[-34, 150, '03', 20, 34], [-36, 96, '05', 22, 46], [-33, 40, '09', 18, 30], [-38, -14, '03', 24, 40], [-35, -62, '05', 20, 28],
    [34, 168, '09', 22, 44], [36, 118, '03', 20, 30], [33, 62, '05', 24, 52], [37, 10, '09', 20, 36], [-60, 120, '05', 26, 60], [62, 90, '03', 26, 56]];
  for (const [x, z, m, w, h] of BACK) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ((x * 13 + z) % 4) * Math.PI / 2; scene.add(g);
    place(g, 'buildings/' + m, { fit: { w, h, d: w * 0.9 }, lod: 'near' });
  }
  /* 거리 끝 오른쪽 큰 호텔 (16층, 밝은 베이지) + 거리를 보는 면에 대형 디지털 전광판 */
  const hotelMat = std(0xffffff, { map: windowTexture('office', { wall: '#e6ddcf', glass: '#5b6b78', band: '#d2c6b2', seed: 3 }), roughness: 0.8 });
  const hotel = boxBuilding({ w: HOTEL.z1 - HOTEL.z0, h: HOTEL.h, d: HOTEL.x1 - HOTEL.x0, x: (HOTEL.x0 + HOTEL.x1) / 2, z: (HOTEL.z0 + HOTEL.z1) / 2, rot: Math.PI / 2, mat: hotelMat, cellW: 9, floorH: 3.4 });
  scene.add(hotel);
  const podium = boxBuilding({ w: HOTEL.z1 - HOTEL.z0 + 2, h: 7, d: HOTEL.x1 - HOTEL.x0 + 2, x: (HOTEL.x0 + HOTEL.x1) / 2, z: (HOTEL.z0 + HOTEL.z1) / 2, rot: Math.PI / 2, mat: std(0xffffff, { map: windowTexture('office', { wall: '#cfc6b8', glass: '#3f4b56', band: '#b9ae9c', seed: 9 }), roughness: 0.5 }), cellW: 6, floorH: 1.75 });      // 아래 두 층: 유리 로비 (창 띠가 촘촘하게)
  scene.add(podium);
  const hotelSigns = [{ type: 'h', x: HOTEL.x0 - 1.06, y: 5.6, z: -66, w: 9, h: 1.2, word: '호텔', c: 2, rot: -Math.PI / 2 }];
  const screen = bigScreen();
  screen.mesh.position.set(HOTEL.x0 - 1.1, 21, (HOTEL.z0 + HOTEL.z1) / 2); screen.mesh.rotation.y = -Math.PI / 2;
  scene.add(screen.mesh);

  /* 가게 줄 뒤의 땅: 지붕 너머 지평선에 바다가 비치지 않게 (거리 끝 해변 쪽은 비운다). 멀리는 안개에 녹아 도시 너머처럼 */
  const land = new THREE.Mesh(new THREE.PlaneGeometry(5000, 2600).rotateX(-Math.PI / 2), lam(0x9a9890));
  land.position.set(0, -0.05, PROM.z1 + 7 + 1300); scene.add(land);
  // 먼 동네 덩어리: 가게 줄 너머로 낮게 보이는 건물 윤곽 (색 상자, 안개에 녹는다)
  const far = [];
  const fr = rng(808);
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1, x = side * (40 + fr() * 260), z = PROM.z1 + 20 + fr() * 420, w = 14 + fr() * 26, h = 14 + fr() * (Math.abs(x) < 90 ? 22 : 46);
    const dd = 10 + fr() * 20, g = new THREE.BoxGeometry(w, h, dd);
    { const u = g.attributes.uv, n = g.attributes.normal; for (let k = 0; k < u.count; k++) { if (Math.abs(n.getY(k)) > 0.5) { u.setXY(k, 0.02, 0.98); continue; } const L = Math.abs(n.getX(k)) > 0.5 ? dd : w; u.setXY(k, u.getX(k) * L / 12, u.getY(k) * h / 12); } }      // R11: 창 무늬가 실제 크기(가로 12m × 4층)로 되풀이
    g.translate(x, h / 2, z);
    const c = new Float32Array(g.attributes.position.count * 3); col.setHSL(0.08 + fr() * 0.05, 0.08, 0.72 + fr() * 0.12); for (let k = 0; k < c.length / 3; k++) col.toArray(c, k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); far.push(g);
  }
  scene.add(new THREE.Mesh(mergeGeometries(far), new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTexture('office', { wall: '#f4efe6', glass: '#6f7f8e', band: '#dcd4c6', seed: 12 }) })));      // R11: 무늬 없는 흰 상자가 해변 끝에서 가까이 보였다 → 창 줄 벽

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
  plane(-ST.x - 0.5, -LANE.out, BROAD.z1, FAR_Z, walkM, 3);      // 양옆 인도
  plane(LANE.out, ST.x + 0.5, BROAD.z1, FAR_Z, walkM, 3);
  /* 차로: 아스팔트 (해변 도로로 꺾이는 모퉁이까지) + 흰 가장자리 선, 건널목 */
  const asph = shadeOn(std(0x4a4846, { roughness: 0.92 }));
  const road = new THREE.Group();
  const strip = (x0, x1, z0, z1, m, y = 0.012) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), m); g.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); g.receiveShadow = true; road.add(g); return g; };
  for (const s of [-1, 1]) strip(s > 0 ? LANE.in : -LANE.out, s > 0 ? LANE.out : -LANE.in, BROAD.z0, FAR_Z, asph);
  strip(-800, -LANE.in, BROAD.z0, BROAD.z1, asph); strip(LANE.in, 800, BROAD.z0, BROAD.z1, asph);      // 해변 도로 (광장 끝 앞은 비운다)
  const lineM = std(0xeeeae0, { roughness: 0.6 }), zebraM = std(0xf2efe8, { roughness: 0.6 }), yellowM = std(0xe0b23a, { roughness: 0.6 });
  for (const s of [-1, 1]) {
    strip(s * LANE.in + s * 0.25 - 0.06, s * LANE.in + s * 0.25 + 0.06, BROAD.z1, FAR_Z, yellowM, 0.02);      // 광장 쪽 노란 선 (서지 않는 곳)
    for (const c of CROSS) for (let x = LANE.in + 0.4; x < LANE.out - 0.3; x += 0.9) strip(s * x - 0.25, s * x + 0.25, c - 2, c + 2, zebraM, 0.022);      // 건널목 흰 줄무늬
  }
  for (let x = 20; x < 800; x += 9) { strip(x, x + 4, BROAD.zl - 0.06, BROAD.zl + 0.06, lineM, 0.02); strip(-x - 4, -x, BROAD.zl - 0.06, BROAD.zl + 0.06, lineM, 0.02); }
  add(road);
  /* 광장과 차로 사이: 낮은 화단 띠 (관목) + 볼라드. 건널목 자리는 비운다 */
  const curbM = std(0xcfc6b8, { roughness: 0.7 }), hedgeM = std(0x56703e, { roughness: 1 });
  const curbs = new THREE.Group();
  for (const sx of [-1, 1]) {
    let z = FAR_Z;
    const stops = [...CROSS.map((c) => [c + 2.4, c - 2.4]), [FOUNT.z1 + 0.1, FOUNT.z1 + 0.1]].sort((a, b) => b[0] - a[0]);
    for (const [a, b] of [...CROSS.map((c) => [c + 2.4, c - 2.4])].sort((p, q) => q[0] - p[0]).concat([[BROAD.z1 + 3, BROAD.z1 + 3]])) {
      const L = z - a; if (L > 1) { box(curbs, 0.55, 0.32, L, curbM, sx * (PLAZA + 0.27), 0.16, z - L / 2); box(curbs, 0.42, 0.28, L - 0.2, hedgeM, sx * (PLAZA + 0.27), 0.42, z - L / 2); }
      z = b;
    }
    void stops;
  }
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
  const foam = buildFoam({ x0: -800, x1: 800, z0: SHORE - 8.5, z1: SHORE + 1.5, breakup: [0.07, 0.05, 0.45],      /* R10: 끝선이 물가(물이 끝나는 곳) 바로 앞뒤에서 오가고, 길게 이어진다 */ yAt: sandY, color: [1, 1, 1], bright: 1.0 });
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

  /* ---------- 나무 정리 (R08): 보행 광장 위 가로수 두 줄은 실제와 달라 뺐다 ----------
   * 광장 가장자리 화단 띠(위)에 더해, 띄엄띄엄 작은 나무 화분과 그 곁 벤치만 (광장 쪽을 보고 앉는다) */
  const treeSpots = [];
  const planterM = std(0xbdb2a2, { roughness: 0.8 }), soilM = std(0x3a3226, { roughness: 1 });
  const woodM = std(0x8a6444, { roughness: 0.7 }), ironM = std(0x34363c, { metalness: 0.4, roughness: 0.5 });
  const furn = new THREE.Group();
  const benches = [];
  for (const [x, z] of [[-5.4, 84], [5.4, 30], [-5.4, -6], [5.4, -30], [-5.4, 26]]) {
    if (STAGES.some((s) => Math.hypot(s.x - x, s.z - z) < 6) || (Math.abs(x) <= FOUNT.x + 1 && z > FOUNT.z0 - 1 && z < FOUNT.z1 + 1)) continue;
    box(furn, 1.6, 0.45, 1.6, planterM, x, 0.225, z, { cast: true }); box(furn, 1.4, 0.04, 1.4, soilM, x, 0.46, z);
    treeSpots.push([x, 0.5, z]); obstacles.push({ x, z, r: 1.0 });
    const bz = z + 2.4; benches.push(bench(furn, x, bz, x > 0 ? -Math.PI / 2 : Math.PI / 2, woodM, ironM)); obstacles.push({ x, z: bz, r: 0.9 });
  }
  // 가로등 (낮이라 켜지지 않는다): 인도 쪽에 드문드문
  for (let z = FAR_Z - 4; z > BROAD.z1 + 4; z -= 24) for (const s of [-1, 1]) { const lz = z - (s > 0 ? 12 : 0); if (CROSS.some((c) => Math.abs(lz - c) < 3) || Math.abs(lz - TAXI.z) < 3) continue; box(furn, 0.14, 5.6, 0.14, ironM, s * 10.9, 2.8, lz, { cast: true }); box(furn, 0.9, 0.16, 0.3, ironM, s * 10.5, 5.6, lz); obstacles.push({ x: s * 10.9, z: lz, r: 0.3 }); }      // 인도 차로 쪽 가장자리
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
  for (const [z, s] of [[52, -1], [21, 1], [-28, -1], [-74, -1]]) { cafe(s * 13.2, z, s); cafe(s * 13.2, z - 2.4, s); pot(s * 14.1, z + 2.2); }
  for (const [z, s] of [[73, 1], [-4, -1], [-52, 1]]) { pot(s * 14.1, z); pot(s * 14.1, z - 5); }
  add(furn);
  let trees = null;
  buildImpostorTrees(scene, treeSpots, { aut: 0.1, scale: 0.2, seed: 77 }).then((t) => { trees = t; }).catch((e) => console.warn('trees', e));      // 작은 나무 (화분)

  /* ---------- 음악분수: 바닥에 묻힌 노즐 두 줄 + 젖은 돌판. 오후 운영 시간이라 낮은 물줄기가 천천히 오르내린다 ---------- */
  const fountain = buildFountain();
  scene.add(fountain.group);

  /* ---------- 차: 번화가답게 천천히, 택시·버스 섞기. 오른쪽 차로는 바다 쪽으로 내려가 해변 도로로 우회전, 왼쪽 차로는 해변 도로에서 우회전해 올라간다 ---------- */
  const arc = (cx, cz, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
  const R = 6.25;
  const laneR = [[LANE.mid, FAR_Z + 60], [LANE.mid, BROAD.zl + R], ...arc(LANE.mid + R, BROAD.zl + R, R, Math.PI, Math.PI * 1.5).slice(1), [420, BROAD.zl]];
  const laneL = [[-420, BROAD.zl], [-LANE.mid - R, BROAD.zl], ...arc(-LANE.mid - R, BROAD.zl + R, R, Math.PI * 1.5, Math.PI * 2).slice(1), [-LANE.mid, FAR_Z + 60]];
  const traffic = buildLaneTraffic(scene, { lanes: [{ path: laneR, y: 0.01 }, { path: laneL, y: 0.01 }], perLane: QUALITY.light ? 12 : 16, vmax: 6, jam: 0.55, busEvery: 6, taxiEvery: 3, routes: ['해운대역 ↔ 해수욕장', '해운대 ↔ 서면'], seed: 23 });
  const instCars = traffic.instance();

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
  scene.add(taxiSign(TAXI.x + 1.2, 0, TAXI.z, Math.PI / 2, { glow: 0.1, pole: 0x3a3d42 }));      // R12: 택시 그림 + '택시 TAXI' (모든 맵 같은 표지판)
  obstacles.push({ x: TAXI.x + 1.2, z: TAXI.z, r: 0.4 });

  /* R13: 분수 턱 — 음악분수(폭 8m) 왼쪽 가장자리에 낮은 돌 턱 하나 (앉아서 분수를 본다) */
  { const g = new THREE.Group(), stone = std(0xb9b2a6, { roughness: 0.8 }); box(g, 0.5, 0.4, FOUNT.z1 - FOUNT.z0 - 4, stone, -FOUNT.x - 0.35, 0.2, (FOUNT.z0 + FOUNT.z1) / 2, { cast: true }); add(g);
    for (let z = FOUNT.z0 + 3; z <= FOUNT.z1 - 3; z += 1.6) obstacles.push({ x: -FOUNT.x - 0.35, z, r: 0.42 }); }
  /* ---------- R14 아지트: 노천 탁자 모임 자리 ----------
   * 버스킹 무대 1(x -3.2, z 64) 맞은편, 왼쪽 인도 가게 앞 테라스 (x -15 ~ -10.8, z 55.5 ~ 66.5).
   * 줄무늬 차양(가게 앞면에서 3.6m), 화분 칸막이, 전구 줄. 카페 탁자 셋 + 가게 벽 쪽 긴 의자. 앉아서 버스킹을 본다 */
  const TER = { x0: -15, x1: -10.8, z0: 55.5, z1: 66.5 };
  const terrace = new THREE.Group(); scene.add(terrace);
  const TK = hangoutKit(terrace, { y: 0 });
  TK.box(TER.x1 - TER.x0 - 0.1, 0.06, TER.z1 - TER.z0, MAT.woodLight, (TER.x0 + TER.x1) / 2 + 0.05, 0, (TER.z0 + TER.z1) / 2);      // 나무 바닥 단 (6cm)
  TK.awning(TER.x0 + 0.02, 3.35, (TER.z0 + TER.z1) / 2, Math.PI / 2, TER.z1 - TER.z0 + 0.6, 3.6, ['#2f6b55', '#efe7d6']);      // 초록·크림 줄무늬
  for (const z of [TER.z0 - 0.2, TER.z1 + 0.2]) { TK.box(0.08, 2.75, 0.08, MAT.steel, TER.x1 + 0.1, 0, z); }      // 차양 앞 기둥 둘
  TK.box(0.06, 0.06, TER.z1 - TER.z0 + 0.5, MAT.steel, TER.x1 + 0.1, 2.72, (TER.z0 + TER.z1) / 2);      // 앞 보
  TK.lights([[TER.x1 + 0.1, 2.62, TER.z0 - 0.2], [TER.x1 + 0.1, 2.62, (TER.z0 + TER.z1) / 2], [TER.x1 + 0.1, 2.62, TER.z1 + 0.2]], { sag: 0.25 });
  TK.lights([[TER.x0 + 0.2, 2.95, TER.z0 + 0.6], [TER.x1 - 0.3, 2.62, TER.z0 + 3.5], [TER.x0 + 0.2, 2.95, TER.z0 + 6.5], [TER.x1 - 0.3, 2.62, TER.z1 - 1.2]], { sag: 0.18 });
  TK.planter(TER.x1, TER.z0 + 2.0, 3.6, Math.PI / 2); TK.planter(TER.x1, TER.z1 - 2.0, 3.6, Math.PI / 2);      // 차로 쪽 칸막이 (가운데는 드나드는 자리)
  TK.planter((TER.x0 + TER.x1) / 2 + 0.6, TER.z0 + 0.1, 2.6, 0); TK.planter((TER.x0 + TER.x1) / 2 + 0.6, TER.z1 - 0.1, 2.6, 0);
  for (const z of [TER.z0 + 2.0, TER.z1 - 2.0]) for (let k = -1.5; k <= 1.5; k += 1) obstacles.push({ x: TER.x1, z: z + k, r: 0.35 });
  // 가게 벽 쪽 긴 의자 (바다·무대 쪽을 본다) + 탁자 셋
  TK.sofa(TER.x0 + 0.5, 61, Math.PI / 2, 3.2, { m: MAT.fabric2 });
  for (const [tz, two] of [[58.2, true], [61, false], [63.8, true]]) {
    const tx = TER.x0 + 1.55;
    TK.table(tx, tz);
    TK.chair(tx + 0.62, tz, -Math.PI / 2);      // 긴 의자를 마주 보는 의자 (옆 의자는 무대를 옆으로 본다)
    if (two) TK.chair(tx, tz + (tz < 61 ? -0.62 : 0.62), tz < 61 ? 0 : Math.PI);
  }
  TK.label('노천 탁자', TER.x1 + 0.12, 2.35, (TER.z0 + TER.z1) / 2, Math.PI / 2, { w: 0.9, h: 0.22 });      // 앞 보에 단 작은 판
  const TERRACE = { id: 'terrace', name: '노천 탁자', root: terrace, zone: { x: (TER.x0 + TER.x1) / 2, z: (TER.z0 + TER.z1) / 2, w: TER.x1 - TER.x0 + 0.4, d: TER.z1 - TER.z0 + 0.4 }, seats: TK.seats, tables: TK.tables };
  const batch = mergeStatic(scene, statics, 'gunamro');
  /* R13: 앉을 곳 — 거리 벤치, 분수 턱(0.4m), 산책로 끝 턱(0.3m, 발은 모래), 끝의 모래사장(바닥) */
  const ledges = [
    { kind: "seat", a: [-FOUNT.x - 0.35, FOUNT.z0 + 2.2], b: [-FOUNT.x - 0.35, FOUNT.z1 - 2.2], face: Math.PI / 2, h: 0.4 },
    { kind: 'step', a: [BEACH.x0 + 1, PROM.z0 + 0.2], b: [BEACH.x1 - 1, PROM.z0 + 0.2], face: Math.PI, h: 0.3 },
  ];
  const M = {
    hangouts: [TERRACE],
    spots: { terrace: { name: '구남로 노천 탁자', x: TER.x1 - 0.7, z: 60.2, face: Math.PI / 2 + 0.25, cam: { yaw: -Math.PI / 2 + 0.95, pitch: -0.04, dist: 3.8 } } },
    ledges,
    noSit: (x, z) => (z > BROAD.z1 + 1 && Math.abs(x) > PLAZA + 0.3 && Math.abs(x) < LANE.out) || (z >= BROAD.z0 && z <= BROAD.z1 + 1 && Math.abs(x) > LANE.in) || sandY(z) < WATER + 0.1,      // 차로·해변 도로·물 속
    sitFace: (x, z) => (z < PROM.z1 ? Math.PI : null),      // 산책로·모래사장에서는 바다를 본다
    groundKind: (x, z) => (z < PROM.z0 ? 'sand' : 'stone'),
    visitors: [
      { place: { type: 'list', members: membersFrom(TK, [4, 5, 0]) }, names: ['솔방울', '연두', '비눗방울'],      // R14: 노천 탁자로 옮긴 무리
        lines: [[0, '여기 앉으면 무대가 딱 보여'], [1, '차양 아래라 오후에도 덜 덥다'], [2, '다음 곡 시작한다, 조용히 들어 보자'], [0, '저 사람 게시판에도 영상 올렸대'], [1, '끝나면 박수 크게 쳐 주자'], [2, '전구 켜지면 여기 분위기 더 좋아']],
        welcome: '어서 와요, 여기 앉아서 같이 들어요' },
      { place: { type: 'circle', x: -18, z: -140, r: 1.05, modes: ['sitlean', 'sitcross', 'sithug', 'sitcross'], a0: 0.2 }, names: ['수평선', '조약돌', '갈매기', '여름밤'],
        lines: [[0, '여기까지 오니까 바다 냄새 난다'], [1, '거리 끝에 바다가 열리는 게 좋아'], [2, '다음엔 서면 가 보자, 밤에 탑에 불 켜진대'], [3, '택시 타면 금방이야'], [0, '게시판에 오늘 본 공연 추천 남겨야지']],
        welcome: '어서 와요, 같이 바다 봐요' },
      { place: { type: 'row', x: 22, z: PROM.z0 - 0.15, face: Math.PI, gap: 0.8, mode: 'sitstep', seatH: 0.3, y: 0 }, names: ['파란지붕', '네잎'],
        lines: [[0, '턱에 앉아서 파도 보는 중'], [1, '게시판에 오늘 본 공연 추천 남길까?'], [0, '좋아, 나도 하나 남길게'], [1, '해 지기 전에 광안리도 가 보고 싶다']],
        welcome: '어서 와요, 여기 앉아요' },
    ],
    taxiCars: () => traffic.vehicles.map((v) => v.g),      // R12: 택시가 설 때 겹치는 차만 잠깐 숨긴다
    env, obstacles, stations: [], stages: STAGES, benches, walls: [], columns: [],
    spawn: new THREE.Vector3(1, 0, -46),
    walkable, groundY,
    busk: [0, 1, 2],
    markerDisc: false,
    stageLight: { color: 0xfff0dc, k: 0.12, r: 3.4 },
    portal: { pos: { x: TAXI.x, z: TAXI.z }, face: Math.PI, arrive: { x: 2.5, z: -48, face: Math.PI }, arriveDist: 7, arrivePitch: 0.07, taxi: { path: [[LANE.mid, -10], [LANE.mid, -90]], stop: 34.5, y: 0.01 } },      // R12: 바다 쪽으로 내려가는 차로에서 들어와 정류장 앞에 선다      // 택시에서 내려 거리 가운데로: 양옆 가게 사이로 바다가 열린다
    photoText: { title: '바다로 가는 길', place: '해운대 구남로', file: 'gunamro-street' },
    enterToast: '구남로입니다. 이 길 끝이 해운대 바다입니다',
    outFace: () => 0,
    enterFace: () => Math.PI,
    clickTarget(hit) {
      if (Math.abs(hit.x) > 300 || hit.z < -260 || hit.z > 160) return false;
      if (walkable(hit.x, hit.z)) return true;
      if (hit.z >= PROM.z1) { const ax = Math.abs(hit.x); hit.x = Math.sign(hit.x) * (ax < (PLAZA + LANE.out) / 2 ? Math.min(ax, PLAZA - 0.4) : Math.max(LANE.out + 0.4, Math.min(ST.x - 0.7, ax))); hit.z = Math.min(ST.z1, hit.z); return true; }      // 차로를 누르면 가까운 광장·인도로
      hit.x = Math.max(BEACH.x0, Math.min(BEACH.x1, hit.x)); hit.z = Math.max(SHORE + 1.6, hit.z);
      return true;
    },
    camClamp(vA, vB) {      // 카메라가 가게 판 뒤로 나가지 않게
      if (vB.z > PROM.z1 - 1) vB.x = Math.max(-ST.x + 0.6, Math.min(ST.x - 0.6, vB.x));
      else if (Math.abs(vB.x) > ST.x && vB.z > PROM.z1 + 5) vB.z = PROM.z1 + 5;      // 해변 줄 가게 판 뒤로도 나가지 않게
      vB.y = Math.max(vB.y, groundY(vB.x, vB.z) + 0.5, WATER + 0.6);
    },
    clampDrop: (x, z) => (walkable(x, z) ? [x, z] : [Math.max(-PLAZA + 0.6, Math.min(PLAZA - 0.6, x)), Math.max(PROM.z0, Math.min(ST.z1 - 1, z))]),
    timeUpdate: (dt, instant) => { if (instant) document.getElementById('clock').textContent = '오후'; },
    introCam: (cam, camera) => { cam.pos.set(4, 14, 110); cam.look.set(-2, 4, -150); camera.position.copy(cam.pos); camera.lookAt(cam.look); },
    update(dt) { env.follow(api.player.pos); sea.update(dt); foam.update(dt); traffic.update(dt, api.S && api.S.started ? api.player.pos : null); fountain.update(dt); screen.update(dt); updateBuildings(api.camera ? api.camera.position : api.player.pos); },
    beforeRender(camera) { if (trees) trees.update(camera.position); },
    debug: { batch, env, sea, get shops() { return shops; }, get signs() { return signs; }, traffic, instCars, fountain, screen },
  };
  if (Q.has('debug')) console.log('gunamro batch', batch, 'blocks', blockList.length);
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
  g.fillStyle = 'rgba(0,0,0,1)';      // 호텔 그늘 (R08: 가로수 그늘은 가로수와 함께 뺐다)
  { const h = HOTEL.h, dx = hx * k * h, dz = hz * k * h; g.beginPath(); g.moveTo(...P(HOTEL.x0, HOTEL.z1)); g.lineTo(...P(HOTEL.x0, HOTEL.z0)); g.lineTo(...P(HOTEL.x0 + dx, HOTEL.z0 + dz)); g.lineTo(...P(HOTEL.x0 + dx, HOTEL.z1 + dz)); g.closePath(); g.fill(); }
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

/** 대형 디지털 전광판 (해운대스퀘어): 화혜목 안의 그림과 공연 안내를 천천히 돌린다. 실제 광고·상표 없음 */
function bigScreen() {
  const W = 1024, H = 576, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const FONT = '"Jua", "Noto Sans KR", sans-serif';
  const pages = [
    (k) => {      // 오늘의 그림: 코드로 그린 추상화
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#0f2440'); gr.addColorStop(1, '#2b5a7c'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) { g.strokeStyle = `hsl(${(190 + i * 19 + k * 40) % 360},80%,62%)`; g.lineWidth = 14; g.beginPath(); g.arc(W * 0.33, H * 0.5, 40 + i * 24, i * 0.5 + k, i * 0.5 + k + 4.0); g.stroke(); }
      g.fillStyle = '#fff'; g.font = `64px ${FONT}`; g.textAlign = 'left'; g.fillText('오늘의 그림', W * 0.6, H * 0.42);
      g.fillStyle = '#9fe3ff'; g.font = `40px ${FONT}`; g.fillText('거리의 화가가 남긴 작품', W * 0.6, H * 0.56);
    },
    () => {      // 공연 안내
      g.fillStyle = '#1b1430'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffcf5a'; g.font = `70px ${FONT}`; g.textAlign = 'center'; g.fillText('오늘의 버스킹', W / 2, 130);
      g.fillStyle = '#fff'; g.font = `46px ${FONT}`;
      ['거리 위쪽 무대 · 기타', '분수 옆 무대 · 건반', '해변 쪽 무대 · 타악'].forEach((s, i) => g.fillText(s, W / 2, 240 + i * 90));
      g.fillStyle = '#ff7ab6'; g.font = `36px ${FONT}`; g.fillText('누구나 연주할 수 있습니다', W / 2, 520);
    },
    (k) => {      // 바다 무늬
      g.fillStyle = '#e9f4fb'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(30,110,170,${0.25 + (i % 3) * 0.2})`; g.lineWidth = 10; g.beginPath(); for (let x = 0; x <= W; x += 16) { const y = 60 + i * 42 + Math.sin(x * 0.012 + i + k * 2) * 18; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
      g.fillStyle = '#123'; g.font = `72px ${FONT}`; g.textAlign = 'center'; g.fillText('바다로 가는 길', W / 2, H / 2 + 24);
    },
  ];
  let page = 0, tt = 0, k = 0;
  pages[0](0); t.needsUpdate = true;
  const grp = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(27, 16, 0.8), new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5 }));
  frame.position.z = -0.45; grp.add(frame);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(26, 14.6), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.4 }));
  grp.add(scr);
  return { mesh: grp, update(dt) { tt += dt; k += dt * 0.15; if (tt > 7) { tt = 0; page = (page + 1) % pages.length; } if (page !== 1 && Math.floor(k * 20) !== Math.floor((k - dt * 0.15) * 20)) { pages[page](k); t.needsUpdate = true; } else if (tt === 0) { pages[page](k); t.needsUpdate = true; } } };
}

/** 음악분수: 돌판 + 노즐 두 줄(14개씩) + 낮은 물줄기 (얇은 원기둥을 한 번에 그린다, 높이가 물결처럼 오르내린다) */
function buildFountain() {
  const group = new THREE.Group(), cx = 0, cz = (FOUNT.z0 + FOUNT.z1) / 2, L = FOUNT.z1 - FOUNT.z0;
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(FOUNT.x * 2, L).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: fountainTex(L), color: 0xffffff, roughness: 0.18, metalness: 0.05 }));      // 젖은 화강석 판 (1m 줄눈, 윤이 나고 하늘이 비친다)
  slab.position.set(cx, 0.008, cz); slab.receiveShadow = true; group.add(slab);
  const nz = [], N = 14;
  for (const xx of [-2.2, 2.2]) for (let i = 0; i < N; i++) nz.push([xx, FOUNT.z0 + 1.5 + i * (L - 3) / (N - 1)]);
  const ring = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0x2c2d30, metalness: 0.6, roughness: 0.3 }), nz.length);
  const jetMat = new THREE.MeshBasicMaterial({ map: jetTex(), transparent: true, depthWrite: false, color: 0xf4fbff, side: THREE.DoubleSide });
  const jetGeo = mergeGeometries([0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(0.34, 1).translate(0, 0.5, 0).rotateY(a)));      // 물줄기: 가는 물기둥 + 위쪽 물보라 그림 (십자 판 두 장)
  const jet = new THREE.InstancedMesh(jetGeo, jetMat, nz.length);
  const m = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
  nz.forEach(([x, z], i) => ring.setMatrixAt(i, m.makeTranslation(x, 0.012, z)));
  group.add(ring, jet); jet.frustumCulled = false;
  let t = 0;
  const update = (dt) => {
    t += dt;
    nz.forEach(([x, z], i) => { const h = 0.35 + 0.9 * (0.5 + 0.5 * Math.sin(t * 1.3 - z * 0.25 + (x > 0 ? 1.4 : 0))); sc.set(1, h, 1); p.set(x, 0.01, z); jet.setMatrixAt(i, m.compose(p, q, sc)); });
    jet.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, update };
}

/** 분수 돌판: 회색 화강석 1m 줄눈, 가장자리 밝은 띠 */
function fountainTex(L) {      // R09: 격자판 대신 젖은 화강석 결 (큰 판 2m, 얼룩진 물기), 노즐 둘레는 더 짙게 젖은 원
  const PX = 32, W = 8 * PX, H = Math.round(L * PX), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#7d8086'; g.fillRect(0, 0, W, H);
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y += 2 * PX) for (let x = 0; x < W; x += 2 * PX) { const v = 118 + (r() - 0.5) * 14 | 0; g.fillStyle = `rgb(${v},${v + 2},${v + 6})`; g.fillRect(x + 1, y + 1, 2 * PX - 2, 2 * PX - 2); }
  const img = g.getImageData(0, 0, W, H), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 26 + (r() < 0.04 ? 30 : 0); p[i] += n; p[i + 1] += n; p[i + 2] += n; }      // 화강석 알갱이 (흰 점 섞임)
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 40; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); const x = r() * W, y = r() * H, rr = (1 + r() * 2.5) * PX; g.save(); g.translate(x, y); g.scale(rr, rr * (0.5 + r())); gr.addColorStop(0, 'rgba(30,36,46,0.35)'); gr.addColorStop(1, 'rgba(30,36,46,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }      // 물기 얼룩
  const N = 14;
  for (const xx of [-2.2, 2.2]) for (let i = 0; i < N; i++) { const x = (xx + 4) * PX, y = (1.5 + i * (L - 3) / (N - 1)) * PX; const gr = g.createRadialGradient(x, y, 0, x, y, 0.9 * PX); gr.addColorStop(0, 'rgba(20,26,36,0.7)'); gr.addColorStop(0.6, 'rgba(20,26,36,0.35)'); gr.addColorStop(1, 'rgba(20,26,36,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 0.9 * PX, 0, Math.PI * 2); g.fill(); }      // 노즐 둘레 물기
  g.fillStyle = '#cfcac0'; g.fillRect(0, 0, 8, H); g.fillRect(W - 8, 0, 8, H); g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);      // 가장자리 밝은 돌 띠
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 물줄기 그림: 가운데 가는 흰 물기둥, 위로 갈수록 퍼지는 물보라 (가장자리는 투명) */
function jetTex() {
  const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  for (let y = 0; y < H; y++) { const t = 1 - y / H, w = 2 + t * t * 18, a = 0.75 - t * 0.35; const gr = g.createLinearGradient(W / 2 - w, 0, W / 2 + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(W / 2 - w, y, w * 2, 1); }
  let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) { const y = r() * H * 0.35, x = W / 2 + (r() - 0.5) * 44 * (1 - y / H); g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`; g.fillRect(x, y, 2, 2); }      // 위쪽 물방울
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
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
