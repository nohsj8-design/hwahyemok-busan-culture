import * as THREE from 'three';
import { TAU, clamp, angDiff, rng, deg, polar } from '../../util.js';
import { mergeStatic } from '../../batch.js';
import { instanceMirror } from '../../instance.js';
import { R, ROADS, FACTS, IF_STORY, MAP_TEXT } from './geo.js';
import { CROWD } from './crowd.js';
import { getBillboard } from './feeds.js';
import { buildWorld } from './world.js';
import { buildTower } from './tower.js';
import { buildProps } from './props.js';
import { buildTraffic } from './traffic.js';
import { taxiSign } from '../../taxi.js';
import { hangoutKit, membersFrom, toWorld, MAT } from '../../hangout.js';
import { buildBirds } from './birds.js';
import { buildLights } from './lights.js';
import { buildXmas } from './xmas.js';
import { buildStreets } from './streets.js';
import { applyModels, updateModels, skylineParts } from './models.js';   // 3D 건물·소품
import { applyFloor, bakeLamps } from './floor.js';
import { applyTrees } from './trees.js';
import { applyCars } from './cars.js';
import { applyMood } from './mood.js';
import { applyNightV2 } from './nightlight.js';      // 밤 조명 2판 (기본, ?night=v1 이면 예전)
import { applyPhotos } from './photos.js';      // 사진 자료 (기본, ?art=v1 이면 예전)
import { captureEnv } from './reflect.js';
import { READY_ON } from '../../ready.js';
import { PANO_ON, buildSkyline } from './skyline.js';

/*
 * 서면 광장 (밤). 엔진(js/main.js)에 넘기는 맵 모듈.
 * 예전 main.js 에 있던 서면 전용 부분(지형, 부산탑, 로터리·차·전차, 다섯 갈래 길, 빌딩, 성탄 장식, 탑돌이, 사진 자리)을 그대로 옮겼다.
 * 맵 모듈이 채우는 것은 js/maps/README.md 에 있다.
 */
const Q = new URLSearchParams(location.search);

/* ---------- 걸을 수 있는 곳: 광장 + 둘레 찻길 + 길 건너 인도 + 다섯 갈래 거리 ---------- */
const RING_OUT = 80.5;                         // 둘레 인도 바깥 끝 (그 너머는 건물)
const STREET = { from: 70, to: 212, half: 18.4 };   // 갈래 길 (찻길 12.5 + 인도)
const ROAD_DIR = ROADS.map((r) => ({ c: Math.cos(deg(r.a)), s: Math.sin(deg(r.a)) }));
function streetOf(x, z) {
  for (const d of ROAD_DIR) {
    const al = x * d.c + z * d.s, lt = -x * d.s + z * d.c;
    if (al > STREET.from && al < STREET.to && Math.abs(lt) < STREET.half) return { al, lt };
  }
  return null;
}
function walkable(x, z) { return Math.hypot(x, z) <= RING_OUT || !!streetOf(x, z); }
/** 발밑 높이: 광장 단, 찻길, 인도가 서로 다르다 */
function groundY(x, z) {
  const r = Math.hypot(x, z);
  if (r < R.plaza) return R.y;
  const st = r > 82 ? streetOf(x, z) : null;
  if (st) return Math.abs(st.lt) > 12.6 ? 0.29 : 0.15;
  if (r < R.roadOut) return 0.02;
  return 0.14;
}

const TOWER_FRONT_YAW = Math.PI / 2 - 137.5 * Math.PI / 180;      // 부산탑 정면(넓은 면)이 보는 방향 = 서면역 출구 137.5도 (게임 배치, 실제 방위 주장 아님)
const FEST = { night: 1, sunset: 0.6, dawn: 0.35, day: 0 };

function build(api) {
  const { scene, renderer, quality, DEBUG, ui, sfx, save, persist } = api;
  const $ = (id) => document.getElementById(id);

  /* ---------- 세계 (1단계: 엔진이 효과·시민을 만들기 전) ---------- */
  const world = buildWorld(scene, quality);
  const tower = buildTower(scene);
  const props = buildProps(scene, world);
  const lights = buildLights(scene);
  const nXmas = scene.children.length;
  const xmas = buildXmas(scene);
  const xmasRoots = scene.children.slice(nXmas);          // 성탄 장식 (전구만 움직이고 그건 따로 그린다)
  const nStreets = scene.children.length;
  const streets = buildStreets(scene, world);
  const streetRoots = scene.children.slice(nStreets).filter((o) => !(streets.speaker && o === streets.speaker.cones));      // 포장마차·카페·안내판 (음악에 맞춰 움직이는 스피커는 뺀다)
  world.obstacles.push({ x: 0, z: 0, r: R.towerBlock });
  props.stations.push({ id: 'tower', pos: tower.plaquePos, r: 3, label: '탑 표석 읽기 · 소원 빌기' });
  const traffic = buildTraffic(scene, props.tramStopA);
  /* R12: 택시 승강장. 서면역 출구 쪽(325도) 로터리 바깥 인도의 차도 가장자리. 택시는 바깥 차로를 로터리 방향(반시계)으로 돌아와 선다 */
  const TX_A = deg(325), TX_R = R.lanes[2] + 0.4;
  { const sp = polar(73.6, TX_A + deg(2.2)); scene.add(taxiSign(sp.x, 0, sp.z, Math.atan2(-sp.x, -sp.z), { glow: 0.6 })); }      // 판이 차도(로터리 안쪽)를 본다
  const taxiPath = Array.from({ length: 21 }, (_, i) => { const a = TX_A + deg(24) - deg(48) * i / 20; return [Math.cos(a) * TX_R, Math.sin(a) * TX_R]; });
  const birds = buildBirds(scene, []);

  let instCars = null, instBirds = null, photos = null, night2 = null, skyline = null, batchStats = null;
  /* R13: 앉을 곳 — 광장 벤치, 탑 화단 둘레 돌 턱(0.42m, 새로), 광장 단 끝(차도보다 0.28m 높다, 발은 아래로).
   * 부산탑 아래 기단은 화단 안쪽이라 걸어 들어가지 않는다 (화단 턱이 그 자리를 맡는다) */
  const CURB_R = 11.05;
  { const ring = new THREE.Mesh(new THREE.RingGeometry(CURB_R - 0.27, CURB_R + 0.27, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8e8a84, roughness: 0.75 }));
    ring.position.y = R.y + 0.42; ring.receiveShadow = true; scene.add(ring);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(CURB_R + 0.27, CURB_R + 0.27, 0.42, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x6f6b66, roughness: 0.85 }));
    side.position.y = R.y + 0.21; side.receiveShadow = true; scene.add(side); }
  const ledges = [
    { kind: 'seat', circle: { x: 0, z: 0, r: CURB_R + 0.2 }, h: 0.42 },
    { kind: 'step', circle: { x: 0, z: 0, r: R.plaza }, h: R.y - 0.02 },
  ];
  /* ---------- R14 아지트: 예술방 ----------
   * 광장 가장자리(245도, 탑에서 41.5m)의 단층 정자형 공간. 폭 8m · 깊이 5m · 높이 3.2m, 앞면(탑 쪽)은 활짝 열려 부산탑이 보인다.
   * 나무 기둥, 유리 천창이 난 지붕(두께 0.22m, 처마 0.4m), 두께 0.3m 의 뒤·옆벽(바깥은 나무 살). 안쪽 벽에 액자 여섯:
   * 뒤벽 넷은 사이트의 예시 예술가 그림, 오른쪽 벽 둘은 이용자가 화실에서 '예술방에 걸기'로 남긴 그림 자리.
   * 낮은 탁자와 방석 넷, 왼쪽 벽 긴 소파, 오른쪽 작업 탁자. 불빛은 펜던트·전구 줄 (빛나는 재질) */
  const AR_A = deg(245), AR = { x: Math.cos(AR_A) * 41.5, z: Math.sin(AR_A) * 41.5 };
  const AR_ROT = Math.atan2(-AR.x, -AR.z);      // 지역 +z = 탑 쪽 (열린 앞면)
  const artroom = new THREE.Group(); artroom.position.set(AR.x, R.y, AR.z); artroom.rotation.y = AR_ROT; scene.add(artroom);
  const AK = hangoutKit(artroom, { y: 0 });
  const W = 8, D = 5, HT = 3.2, T = 0.3;
  AK.box(W, 0.07, D, MAT.woodLight, 0, 0, 0, { cast: false });      // 나무 바닥 (잔디 위로 조금 올라온다)
  AK.box(W + T, HT, T, MAT.plaster, 0, 0, -D / 2);      // 뒤벽
  for (const sx of [-1, 1]) AK.box(T, HT, 3.0, MAT.plaster, sx * W / 2, 0, -D / 2 + 1.5);      // 옆벽 (뒤에서 3m 까지, 그 앞은 열림)
  AK.box(W + T, 0.14, 0.06, MAT.woodDark, 0, 0, -D / 2 + T / 2 + 0.03); for (const sx of [-1, 1]) AK.box(0.06, 0.14, 3.0, MAT.woodDark, sx * (W / 2 - T / 2 - 0.03), 0, -D / 2 + 1.5);      // 걸레받이
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += 0.42) AK.box(0.07, HT - 0.1, 0.05, MAT.wood, x, 0.05, -D / 2 - T / 2 - 0.03);      // 뒤벽 바깥 나무 살 (빈 면이 보이지 않게)
  for (const sx of [-1, 1]) for (let z = -D / 2; z <= -D / 2 + 3.0 + 1e-6; z += 0.42) AK.box(0.05, HT - 0.1, 0.07, MAT.wood, sx * (W / 2 + T / 2 + 0.03), 0.05, z);
  for (const [x, z] of [[-W / 2 + 0.1, D / 2 - 0.15], [W / 2 - 0.1, D / 2 - 0.15], [-W / 2 + 0.1, -D / 2 + 3.0], [W / 2 - 0.1, -D / 2 + 3.0]]) AK.box(0.24, HT, 0.24, MAT.woodDark, x, 0, z);      // 나무 기둥
  // 지붕: 천창(3 × 1.8m) 둘레 네 판 + 천창 유리 + 처마 띠
  const RW = W + 0.8, RD = D + 0.8, SKW = 3, SKD = 1.8, RT = 0.22;
  AK.box(RW, RT, (RD - SKD) / 2, MAT.woodDark, 0, HT, -RD / 2 + (RD - SKD) / 4 + 0.2); AK.box(RW, RT, (RD - SKD) / 2, MAT.woodDark, 0, HT, RD / 2 - (RD - SKD) / 4 + 0.2);
  for (const sx of [-1, 1]) AK.box((RW - SKW) / 2, RT, SKD, MAT.woodDark, sx * (SKW / 2 + (RW - SKW) / 4), HT, 0.2);
  AK.box(SKW, 0.04, SKD, MAT.glass, 0, HT + 0.12, 0.2, { cast: false });
  for (const x of [-SKW / 2, 0, SKW / 2]) AK.box(0.06, 0.08, SKD, MAT.wood, x, HT + 0.1, 0.2);
  AK.box(RW, 0.3, 0.06, MAT.wood, 0, HT - 0.08, RD / 2 + 0.2);      // 앞 처마 띠
  // 불빛
  for (const x of [-2.2, 0, 2.2]) AK.pendant(x, HT, -0.3, 0.75);
  AK.lights([[-W / 2 + 0.1, HT - 0.12, D / 2 - 0.15], [0, HT - 0.12, D / 2 - 0.15], [W / 2 - 0.1, HT - 0.12, D / 2 - 0.15]], { sag: 0.22 });
  AK.lamp(-W / 2 + 0.6, -D / 2 + 0.6);
  // 앉을 곳: 낮은 탁자 + 방석 넷 / 왼쪽 벽 긴 소파 / 오른쪽 작업 탁자 + 의자 둘
  AK.lowTable(-0.6, 0.5, 1.3, 0.75);
  AK.cushion(-0.6, -0.35, 0); AK.cushion(-0.6, 1.35, Math.PI); AK.cushion(-1.75, 0.5, Math.PI / 2); AK.cushion(0.55, 0.5, -Math.PI / 2);
  AK.sofa(-W / 2 + 0.6, -0.4, Math.PI / 2, 2.4, { m: MAT.fabric });
  AK.box(1.6, 0.05, 0.8, MAT.woodLight, 2.5, 0.72, -0.35); for (const [dx, dz] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]]) AK.box(0.05, 0.72, 0.05, MAT.woodDark, 2.5 + dx, 0, -0.35 + dz, { cast: false });      // 작업 탁자 (앉으면 탑과 방 안을 본다)
  AK.tables.push({ x: 2.5, z: -0.35, h: 0.77 }, { x: 2.1, z: -0.35, h: 0.77 }, { x: 2.9, z: -0.35, h: 0.77 });
  AK.chair(2.1, -1.0, 0); AK.chair(2.9, -1.0, 0);
  // 액자: 뒤벽 넷 = 예시 예술가 (사이트_에셋 그림), 오른쪽 벽 둘 = 이용자 그림 자리
  const texL = new THREE.TextureLoader();
  const ART = [['noeul', '노을', '음악'], ['chaea', '채아', '그림'], ['ian', '이안', '공예'], ['hangyeol', '한결', '음악']];
  ART.forEach(([id, nm, field], i) => {
    const t = texL.load('assets/artroom/artist_' + id + '.webp'); t.colorSpace = THREE.SRGBColorSpace;
    const x = -2.85 + i * 1.9;
    AK.frame(x, 1.8, -D / 2 + T / 2 + 0.04, 0, 1.45, 0.81, t);
    AK.label('예시 · ' + nm + ' · ' + field, x, 1.18, -D / 2 + T / 2 + 0.04, 0, { w: 1.1, h: 0.2, size: 52 });
  });
  const mine = [0, 1].map((k) => AK.frame(W / 2 - T / 2 - 0.04, 1.75, -1.85 + k * 1.5, -Math.PI / 2, 1.0, 1.0, null));
  const blankTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f3eee4'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#c9bca4'; g.lineWidth = 4; g.setLineDash([10, 8]); g.strokeRect(18, 18, 220, 220); g.fillStyle = '#7a6e5c'; g.font = '500 24px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.fillText('여기에 당신의', 128, 118); g.fillText('그림이 걸립니다', 128, 152); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const refreshArtroom = () => {      // 이용자가 '예술방에 걸기'로 남긴 그림 (최근 둘, 이 브라우저에만 저장)
    const hung = (api.save.items || []).filter((it) => it.state === 'artroom').slice(-2);
    mine.forEach((f, k) => {
      const it = hung[k], m = f.pic.material;
      if (!it) { m.map = blankTex; m.emissiveMap = blankTex; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.12; m.needsUpdate = true; return; }
      const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; m.map = t; m.emissiveMap = t; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.25; m.needsUpdate = true; }; img.src = it.data;
    });
  };
  refreshArtroom();
  AK.label('예술방', -W / 2 + 0.1, 2.3, D / 2 - 0.02, 0, { w: 0.7, h: 0.2 });      // 앞 왼쪽 기둥의 작은 판
  toWorld(AK, artroom);
  const toW = (lx, lz) => ({ x: AR.x + lx * Math.cos(AR_ROT) + lz * Math.sin(AR_ROT), z: AR.z - lx * Math.sin(AR_ROT) + lz * Math.cos(AR_ROT) });
  for (let lx = -W / 2; lx <= W / 2; lx += 0.8) { const q = toW(lx, -D / 2); world.obstacles.push({ x: q.x, z: q.z, r: 0.45 }); }
  for (const sx of [-1, 1]) for (let lz = -D / 2; lz <= -D / 2 + 3; lz += 0.8) { const q = toW(sx * W / 2, lz); world.obstacles.push({ x: q.x, z: q.z, r: 0.45 }); }
  const ARTROOM = { id: 'artroom', name: '예술방', root: artroom, zone: { x: AR.x, z: AR.z, w: W + 0.6, d: D + 0.6, rot: AR_ROT }, seats: AK.seats, tables: AK.tables };
  const arSpot = toW(0.9, 1.5);

  const towardTower = (x, z) => Math.atan2(-x, -z);
  const arcAt = (deg0) => Math.PI / 2 - deg(deg0);      // 광장 각도(도) → 그 자리에서 바깥을 보는 방향
  const M = {
    hangouts: [ARTROOM],
    refreshArtroom,
    spots: { artroom: { name: '서면 예술방', x: arSpot.x, y: R.y, z: arSpot.z, face: AR_ROT + 0.3, cam: { yaw: AR_ROT + Math.PI + 0.7, pitch: 0.02, dist: 3.6 } } },
    ledges,
    noSit: (x, z) => { const r = Math.hypot(x, z); if (r >= R.plaza && r < R.roadOut) return true; const st = streetOf(x, z); return !!st && r > 82 && Math.abs(st.lt) <= 12.6; },      // 전차 길·찻길
    sitFace: (x, z) => (Math.hypot(x, z) < R.plaza ? towardTower(x, z) : null),      // 광장에서는 탑을 본다
    groundKind: () => 'stone',
    visitors: [
      { place: { type: 'list', members: membersFrom(AK, [0, 1, 2, 3]) }, names: ['종이배', '달무리', '귤껍질', '자전거'],      // R14: 예술방으로 옮긴 무리 (방석 넷)
        lines: [[0, '여기서 보니까 탑이 액자 같아'], [1, '뒤에 걸린 노을 그림, 서면 광장이네'], [2, '나도 그림 하나 그려서 저기 걸어 볼까'], [3, '오른쪽 빈 액자에 걸 수 있대'], [0, '천창으로 별 보인다'], [1, '다음엔 각자 작품 들고 와서 보여 주자']],
        welcome: '어서 와요, 방석 하나 비어 있어요' },
      { place: { type: 'arc', x: 0, z: 0, r: CURB_R + 0.2, a0: arcAt(196), da: -0.075, mode: 'sit', seatH: 0.42, out: 0.1, y: R.y }, names: ['연필깎이', '초록불', '은박'],
        lines: [[0, '방금 그 기타 버스킹 들었어? 끝 소절 좋더라'], [1, '응, 탑 불빛이랑 잘 어울렸어'], [2, '게시판에 그 사람 영상 올라왔던데, 링크 봤어요?'], [0, '아직! 이따 같이 보자'], [1, '자유 벽에 누가 그림 걸어 놨더라'], [2, '밤에 보니까 색이 더 진해 보여']],
        welcome: '어서 와요, 여기 탑 잘 보여요' },
      { place: { type: 'arc', x: 0, z: 0, r: R.plaza, a0: arcAt(168), da: -0.018, mode: 'sitstep', seatH: R.y - 0.02, out: 0.3, y: 0.02 }, names: ['해무', '낮달'],
        lines: [[0, '차 소리 들으면서 앉아 있는 것도 나쁘지 않네'], [1, '서면은 밤이 제일 예쁜 것 같아'], [0, '내일 공연 영상 게시판에 추천해 둘게'], [1, '전차 지나간다, 저거 타 봤어?']],
        welcome: '어서 와요, 여기 앉아요' },
    ],
    world, tower, props, traffic, birds,
    env: world,                                  // env.cur: { bloom, exp, night } 를 엔진이 읽는다
    obstacles: world.obstacles, stations: props.stations, stages: props.stages, benches: world.benches,
    walls: props.walls, columns: props.columns,
    spawn: props.spawn,
    walkable, groundY,
    photo: props.photo,
    photoText: { title: '탑 밑에서 보자', place: '서면 로터리 광장', file: 'seomyeon-plaza' },
    story: { ifText: IF_STORY, facts: FACTS, note: '부산탑(원작 박칠성, 1963)을 모티프로 재창작한 가상 공간입니다.' },
    enterToast: '광장에 올라왔습니다. 저 앞이 부산탑입니다',
    /** 버스킹 무대로 쓸 공연 자리 (나머지는 지금처럼 풍경 속 연주자). 60도 자리 = 광장 가운데에서 잘 보이는 곳 */
    busk: [0],
    /** 이동 지점 (맵마다 하나): 반대편 서면역 출구(325도) 앞 */
    portal: { pos: polar(72.8, deg(325)), face: Math.atan2(-polar(1, deg(325)).x, -polar(1, deg(325)).z),      // R12: 승강장은 로터리 바깥 인도로. 도착 자리는 예전 그대로 (광장 안 서면역 출구 앞)
      arrive: { ...polar(33.4, deg(325)), face: Math.atan2(-polar(1, deg(325)).x, -polar(1, deg(325)).z) },
      taxi: { path: taxiPath, stop: TX_R * deg(24) } },
    taxiCars: () => traffic.vehicles.filter((v) => !v.ridden).map((v) => v.g),
  };

  /** 엔진이 효과(fx)와 시민(crowd)을 만든 뒤 부른다. 예전 main.js 의 순서를 그대로 지킨다 */
  M.decorate = () => {
    applyModels(scene, world, props, renderer);
    applyFloor(scene);      // 바닥 돌 포장·아스팔트 무늬
    if (Q.get('lamps') === 'baked') bakeLamps(world.lampLights);      // 시험: 가로등 점조명을 끄고 바닥에서 직접 계산 (js/floor.js)
    photos = applyPhotos(scene);      // 사진 밤하늘·바닥 포장 (js/photos.js)
    night2 = applyNightV2(scene, world, traffic);      // 바닥 빛 지도 굽기 (소품을 합치기 전에 빛나는 것들의 자리를 모은다)
    applyTrees(scene);      // 가로수 잎 뭉치를 나무답게
    applyCars(traffic);     // 승용차·택시·버스의 몸통을 둥근 차체로
    batchStats = mergeStatic(scene, [...xmasRoots, ...streetRoots], 'streets');      // 움직이지 않는 소품을 재질별로 합쳐 그린다 (js/batch.js)
    // 차와 갈매기: 같은 조각을 대수와 상관없이 한 번에 그린다 (js/instance.js, ?inst=off 로 끄면 예전처럼 차 한 대 안에서만 합친다)
    instCars = instanceMirror(scene, traffic.vehicles.map((v) => v.g), 'car');
    // 갈매기는 5마리만, 더 높고 넓게 돌아 머리 위를 가리지 않게. 과자 던지기는 남은 5마리가 한다
    for (const b of birds.gulls.splice(5)) b.g.visible = false;
    { const gr = rng(9); for (const b of birds.gulls) { b.or = 24 + gr() * 22; b.oy = 26 + gr() * 9; b.os *= 0.8; } }
    instBirds = instanceMirror(scene, birds.gulls.map((b) => b.g), 'gull');
    if (!instCars) for (const v of traffic.vehicles) { const s = mergeStatic(scene, [v.g], 'car', v.g); batchStats.meshes += s.meshes; batchStats.groups += s.groups; }      // 차 한 대 안의 조각도 재질별로 (차와 함께 움직인다)
    const moodFx = applyMood(scene, world, api.composer);
    if (night2) night2.afterMood(scene);
    M.vignette = moodFx && moodFx.vignette;      // 엔진의 선명하게 키우기 단계가 화면 가장자리 어둡게 하기를 함께 맡는다
    if (!READY_ON) { for (const ms of [6000, 15000]) setTimeout(() => captureEnv(renderer, scene), ms); setTimeout(makeSkyline, 9000); }
    getBillboard().then((items) => { world.news = items; }).catch(() => {});
    M.debug = { batchStats, captureEnv, get skyline() { return skyline; }, night2, photos, instCars, instBirds, birds, world, tower, traffic, props };
  };
  // 먼 스카이라인 파노라마 (js/skyline.js): 건물이 다 읽힌 뒤 한 번 찍는다
  const makeSkyline = () => { if (!PANO_ON || skyline) return; skyline = buildSkyline(renderer, scene, skylineParts()); if (night2) night2.hazeSkyline(skyline); if (DEBUG) console.log('skyline', skyline); };
  // 대기 화면 안에서 모델이 다 읽힌 뒤 한 번: 유리창 반사용 주변 사진 + 먼 스카이라인 (js/ready.js)
  M.prepareHeavy = () => { captureEnv(renderer, scene); makeSkyline(); };

  /** 주인공이 선 뒤 (예전 순서): 남긴 소원 불빛, 횃불 */
  M.afterHero = () => { save.wishes.forEach((w, i) => api.fx.addWish(null, i)); tower.setFlame(Math.min(3, save.laps)); };
  M.setTicker = (t) => { world.ticker = t; };

  /* ---------- 시간: 이 광장은 늘 밤 (빛 축제가 꺼지지 않는다) ---------- */
  let clockT = 0;
  M.timeUpdate = (dt, instant) => {
    const S = api.S;
    if (!S.timeOverride) { world.setTime('night', instant); S.fest = 1; if (clockT <= 0) { clockT = 1e9; $('clock').textContent = '빛 축제의 밤'; } return; }
    world.setTime(S.timeOverride, instant); S.fest = FEST[S.timeOverride];
  };

  /* ---------- 카메라 ---------- */
  M.outFace = (p) => Math.atan2(p.x, p.z);      // 입장 화면에서 아바타가 보는 쪽 (카메라 쪽)
  M.enterFace = (p) => Math.atan2(-p.x, -p.z);  // 들어가면 탑을 본다
  M.introCam = (cam, camera) => {               // 사이트 입장 화면이 덮고 있는 동안: 부산탑 정면을 멀리서 비춘다
    const distance = window.innerWidth < 700 ? 47 : 43;
    cam.pos.set(Math.sin(TOWER_FRONT_YAW) * distance, 14.5, Math.cos(TOWER_FRONT_YAW) * distance);
    cam.look.set(0, 11.5, 0); camera.position.copy(cam.pos); camera.lookAt(cam.look);
  };
  /** 카메라가 건물 속으로 들어가지 않게: 둘레 인도나 거리 안쪽에 머문다 */
  M.camClamp = (vA, vB) => {
    const rr = Math.hypot(vB.x, vB.z);
    if (rr > RING_OUT + 4 && !streetOf(vB.x, vB.z)) { const k = (RING_OUT + 4) / rr; if (!streetOf(vA.x, vA.z)) { vB.x *= k; vB.z *= k; } else { vB.lerp(vA, 0.5); } }
    if (rr > 48.5 && rr < R.roadOut + 1) vB.y = Math.max(vB.y, 6.5);
  };
  /** 땅을 누른 곳 → 걸어갈 곳. 건물 쪽을 누르면 그 앞 인도까지. 갈 수 없으면 false */
  M.clickTarget = (hit) => {
    const d = Math.hypot(hit.x, hit.z);
    if (d > 240) return false;
    if (!walkable(hit.x, hit.z)) {
      if (d > RING_OUT) { hit.x *= RING_OUT / d; hit.z *= RING_OUT / d; }
      if (!walkable(hit.x, hit.z)) return false;
    }
    return true;
  };
  /** 종이를 내려놓을 수 있는 곳: 탑 화단과 광장 밖은 피한다 */
  M.clampDrop = (x, z) => { const d = Math.hypot(x, z), k = d > 45.5 ? 45.5 / d : d < 12 ? 12 / Math.max(d, 0.1) : 1; return [x * k, z * k]; };
  M.photoCam = (cam, camera, dt) => {
    cam.pos.lerp(props.photo.cam, 1 - Math.exp(-dt * 5));
    cam.look.lerp(vT.set(0, 11.5, 0), 1 - Math.exp(-dt * 5));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
  };
  const vT = new THREE.Vector3(), vT2 = new THREE.Vector3();

  /* ---------- 탈것: 전차, 지나가는 차 ---------- */
  M.cameraOverride = (dt, cam, camera) => {
    const S = api.S;
    if (S.car) {                            // 차를 중심으로 끌어서 둘러본다 (차 방향을 기준으로)
      const v = S.car, back = (v.kind === 'bus' ? 1.45 : 1) * cam.dist;
      const yaw = v.h + Math.PI + cam.carOff, pc = clamp(cam.pitch, -0.5, 1.2);
      const cp = Math.cos(pc), up = Math.max(1.2, v.roof + 1.4 + Math.sin(pc) * back);
      vT2.set(v.x + Math.sin(yaw) * cp * back, up, v.z + Math.cos(yaw) * cp * back);
      vT.set(v.x, v.roof + 0.8 + (pc < 0 ? -pc * 9 : 0), v.z);
      cam.pos.lerp(vT2, 1 - Math.exp(-dt * 3.5));
      cam.look.lerp(vT, 1 - Math.exp(-dt * 6));
      camera.position.copy(cam.pos); camera.lookAt(cam.look);
      return true;
    }
    if (S.riding) {
      traffic.tram.seat(vT); vT.y = 4;
      const a = traffic.tram.midAngle() + 0.33;
      vT2.set(Math.cos(a) * 61, 13, Math.sin(a) * 61);
      cam.pos.lerp(vT2, 1 - Math.exp(-dt * 3));
      cam.look.lerp(vT.lerp(vC.set(0, 9, 0), 0.25), 1 - Math.exp(-dt * 6));
      camera.position.copy(cam.pos); camera.lookAt(cam.look);
      return true;
    }
    return false;
  };
  const vC = new THREE.Vector3();
  M.playerOverride = () => {
    const S = api.S, player = api.player;
    if (S.riding) { traffic.tram.seat(player.pos); api.avatar.group.visible = false; return true; }
    if (S.car) { player.pos.set(S.car.x, S.car.roof - 1.75, S.car.z); player.moving = false; return true; }
    return false;
  };

  function boardTram() {
    const t = traffic.tram, { S, player, marker, music } = api;
    if (!t.near(player.pos)) { ui.toast('전차가 가까이 오면 탈 수 있습니다. 선로 곁에 서 있으면 전차가 멈춰 줍니다'); return; }
    if (music.open) music.close();
    api.setLie(false); api.setDance(false);
    t.board();
    S.riding = true;
    player.target = null; marker.visible = false;
    sfx.ding();
    ui.toast('전차에 탔습니다. 광장 둘레를 돕니다. 내리고 싶을 때 내리기를 누르세요');
  }
  traffic.tram.onArrive = () => { ui.toast('전차 타는 곳입니다. 잠시 섰다가 다시 출발합니다'); };
  function leaveTram() {
    const { S, player } = api;
    const a = traffic.tram.midAngle();
    traffic.tram.leave();
    S.riding = false;
    player.pos.set(Math.cos(a) * (R.walk - 0.6), R.y, Math.sin(a) * (R.walk - 0.6));   // 광장 쪽으로 내린다
    player.face = Math.atan2(-player.pos.x, -player.pos.z);
    api.avatar.group.visible = true;
    sfx.ding();
  }
  traffic.tram.onDing = () => { if (api.S.started && Math.hypot(api.player.pos.x - props.tramStand.x, api.player.pos.z - props.tramStand.z) < 40) sfx.ding(); };
  birds.onCry = () => { if (api.S.started && Math.random() < 0.5) sfx.gull(); };

  /* ---------- 지나가는 차 타기: 지붕 위에 앉아 간다 ---------- */
  function boardCar(v) {
    const { S, player, marker, music, avatar, cam } = api;
    if (music.open) music.close();
    if (S.sitting) api.standUp();
    api.setLie(false); api.setDance(false);
    player.target = null; marker.visible = false;
    S.car = v; v.ridden = true; cam.carOff = 0; cam.pitch = 0.3;
    v.g.add(avatar.group);
    // 지붕 윗면 가운데에 앞을 보고 앉는다 (승용차 지붕은 앞뒤 -1.1~0.4m, 버스는 둥근 몸통 위 3.08m)
    avatar.group.position.set(0, v.roof + (v.kind === 'bus' ? 0.08 : 0.01), v.kind === 'bus' ? 0.6 : -0.36);
    avatar.group.rotation.set(0, 0, 0);
    avatar.setMode('sitroof');
    sfx.honk();
    ui.toast((v.kind === 'bus' ? '버스' : v.kind === 'taxi' ? '택시' : '차') + ' 지붕 위에 올라탔습니다. 로터리를 계속 돕니다. 화면을 끌어 둘러보고, ‘내리기’로 내립니다');
  }
  function leaveCar(note) {
    const { S, player, avatar, cam } = api;
    const v = S.car;
    if (!v) return;
    traffic.releaseCar(v);
    S.car = null;
    scene.add(avatar.group);
    avatar.group.position.set(0, 0, 0);
    // 차 옆의 걸을 수 있는 자리에 내린다
    const rx = Math.cos(v.h), rz = -Math.sin(v.h);
    let spot = null;
    for (const o of [4, -4, 7, -7, 11, -11, 15, -15]) {
      const x = v.x + rx * o, z = v.z + rz * o;
      if (walkable(x, z) && !world.obstacles.some((ob) => Math.hypot(ob.x - x, ob.z - z) < ob.r + 0.5)) { spot = { x, z }; break; }
    }
    if (!spot) { const r = Math.hypot(v.x, v.z), k = Math.min(1, 46 / r); spot = { x: v.x * k, z: v.z * k }; }
    player.pos.set(spot.x, groundY(spot.x, spot.z), spot.z);
    player.face = v.h;
    cam.yaw = v.h + Math.PI; cam.pitch = api.CAM0.pitch;
    ui.toast(note || '내렸습니다');
  }
  traffic.onRideEnd = (v) => { if (api.S.car === v) leaveCar('거리 끝에 닿아 내렸습니다. 걸어서 광장으로 돌아갈 수 있습니다'); };

  /** 행동 버튼: 탈것에 타 있을 때 (앉기보다 먼저) */
  M.stationFirst = () => {
    const S = api.S;
    if (S.car) { ui.setAction('내리기', () => leaveCar()); return true; }
    if (S.riding) { ui.setAction('전차에서 내리기', () => leaveTram()); return true; }
    return false;
  };
  /** 행동 버튼: 전차가 곁에 있거나 찻길에 서 있을 때 (종이 줍기보다 먼저) */
  M.stationMid = () => {
    const player = api.player;
    if (traffic.tram.near(player.pos)) { ui.setAction('전차 타기', () => boardTram()); return true; }
    // 찻길에 서 있으면 가까운 차를 탈 수 있다
    const pr = Math.hypot(player.pos.x, player.pos.z);
    if (pr > R.plaza - 0.5) {
      const v = traffic.nearest(player.pos);
      if (v) { ui.setAction(v.kind === 'bus' ? '버스 타기' : v.kind === 'taxi' ? '택시 타기' : '차 타기', () => boardCar(v)); return true; }
    }
    return false;
  };
  M.stationLabel = (st) => (st.id === 'tram' ? '전차 타는 곳 · 전차가 오면 탈 수 있습니다' : null);

  /* ---------- 장소별 행동 (서면 전용) ---------- */
  M.actions = {
    tower() {
      const { fx, player } = api;
      sfx.open();
      ui.openPanel('부산탑', [
        ui.el('p', { text: '높이 23m. 옆에 선 사람 키의 열세 배쯤 됩니다. 네 다리가 아치를 이루고, 그 위로 두 장의 판이 솟습니다. 1968년까지는 이 아치 아래로 전차가 다녔습니다.' }),
        ui.el('p', { text: '화면을 위로 끌면 꼭대기까지 올려다볼 수 있습니다. 둘레를 한 바퀴 돌 때마다 등불이 하나씩 켜지고, 세 바퀴를 채우면 횃불이 타오릅니다.' }),
        ui.el('p', { class: 'muted', text: `지금까지 ${save.laps}바퀴 돌았습니다. 실제 역사는 서면역 출구 옆 이야기판에 있습니다.` }),
        ui.el('p', { text: '소원 한 줄을 남기면 작은 불빛이 되어 탑 둘레를 돕니다.' }),
        ui.noteEditor({
          list: save.wishes, placeholder: '소원 한 줄 (24자)', button: '빌기', hint: '이 기기에만 저장됩니다. 이름이나 연락처는 쓰지 마세요.',
          onAdd: () => { fx.addWish(player.pos.clone().setY(1.8), save.wishes.length - 1); sfx.wish(); },
        }),
      ]);
    },
    tram() { boardTram(); },
  };

  /* ---------- 탑돌이 ---------- */
  const lap = { start: null, acc: 0, last: null, lit: 0, out: 0 };
  function lapUpdate(dt) {
    const L = lap, { S, player, fx } = api;
    const r = Math.hypot(player.pos.x, player.pos.z);
    const inBand = !S.riding && !S.photo && r > R.lapIn && r < R.lapOut;
    if (!inBand) {
      L.last = null; L.out += dt;
      if (L.out > 10 && L.start !== null) { L.start = null; L.acc = 0; L.lit = 0; tower.setProgress(0, 0); }
      ui.setLap(0, null, false);
      return;
    }
    L.out = 0;
    const a = Math.atan2(player.pos.z, player.pos.x);
    if (L.start === null) { L.start = a; L.acc = 0; }
    if (L.last !== null) L.acc += angDiff(a, L.last);
    L.last = a;
    const lit = tower.setProgress(L.start, L.acc);
    if (lit > L.lit && lit <= 12) {
      sfx.chime(lit - 1);
      const idx = tower.lanterns.findIndex((x) => Math.abs(angDiff(x.a, a)) < TAU / 24 + 0.01);
      if (idx >= 0) fx.sparkle(vT.copy(tower.lanternPos(idx)));
    }
    L.lit = lit;
    if (Math.abs(L.acc) >= TAU - 0.03) {
      save.laps++; persist();
      L.start = a; L.acc = 0; L.lit = 0;
      tower.flash(); tower.setFlame(Math.min(3, save.laps));
      sfx.lap();
      fx.burst(vT.set(0, 25, 0), { n: 70, speed: 9, life: 1.7, size: 0.6, color: [2.4, 1.7, 0.5] });
      ui.toast(`탑돌이 ${save.laps}바퀴`, true);
      if (save.laps % 3 === 0) setTimeout(() => { fx.show(10); if (save.laps === 3) ui.toast('횃불이 활활 타오릅니다', false, 3500); }, 900);
    }
    const left = Math.max(0, 3 - save.laps);
    ui.setLap(lit, left > 0 ? `탑돌이 · 횃불까지 ${left}바퀴` : `탑돌이 ${save.laps}바퀴째`, true);
  }

  /* ---------- 매 프레임 ---------- */
  M.update = (dt) => {
    const { S, player, music, camera } = api;
    if (S.started) lapUpdate(dt);
    world.update(dt, music);
    lights.update(dt, S.fest, music.level);
    xmas.update(dt, S.fest, music.level);
    streets.speaker.ring.emissiveIntensity = 0.3 + music.bedLevel * 2.2 + world.cur.night * 0.5;
    tower.update(dt, music.level);
    traffic.update(dt, S.started && !S.riding && !S.car ? player.pos : null);
    birds.update(dt);
    void camera;
  };
  /** 카메라 위치가 정해진 뒤 (가까운 모델만 자세히, 먼 스카이라인 다시 찍기) */
  M.lateUpdate = (camPos) => {
    updateModels(camPos);
    if (skyline && skyline.update && api.S.started) skyline.update(api.player.pos);      // 거리 따라 멀리 가면 그 자리에서 먼 스카이라인을 다시 찍는다 (js/skyline.js)
  };
  M.viewUpdate = (camPos) => updateModels(camPos);
  /** 그리기 직전 */
  M.beforeRender = (camera) => {
    if (instCars) instCars.update();
    if (instBirds) instBirds.update();
    if (photos && photos.trees && photos.trees.update) photos.trees.update(camera.position);      // 가까운 가로수만 3D 줄기로 (js/impostor.js)
  };
  return M;
}

export default {
  id: 'seomyeon',
  name: '서면 광장',
  floorY: R.y,
  text: MAP_TEXT,
  crowd: CROWD,
  crowdSeed: 5,
  build,
};
