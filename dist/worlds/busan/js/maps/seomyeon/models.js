import * as THREE from 'three';
import { QUALITY } from '../../quality.js';
import { ENV, ENV_K, SPOTS, SPOT_ALL, SPOT_GLSL } from './reflect.js';
import { rng, deg, faceCenter } from '../../util.js';
import { ROADS, R } from './geo.js';
import { place, skylineParts, updateBuildings, setRenderer, setReflect } from '../../buildings.js';

/**
 * 서면의 3D 건물과 소품 자리. 모델 불러오기·외벽 사진 입히기·먼 상자는 R07 에 엔진 js/buildings.js 로 옮겼다 (화면은 그대로).
 * 여기는 서면의 값(어느 자리에 어느 모델, 앞줄 외벽 사진 번호)만 정한다.
 * 맵에 원래 있던 도형 건물·벤치·가로등·역 출구는 지우지 않고 숨기기만 한다.
 */
export { skylineParts };

/* 광장을 둘러싼 앞줄 건물의 외벽 사진 (assets/facades/NN.jpg). 주소에 ?facade=off 를 붙이면 끄고 예전 모습으로 본다.
 * 모델별 [사진 번호, 사진 한 장이 덮는 크기(m), 창으로 볼 따뜻한 색의 기준 시작, 끝] */
const FACADE_ON = new URLSearchParams(location.search).get('facade') !== 'off';
const FACADES = {
  '02': ['21', 21, 0.06, 0.2], '03': ['08', 21, 0.06, 0.2], '04': ['12', 30, 0.06, 0.2], '05': ['04', 25, 0.16, 0.36], '06': ['20', 21, 0.06, 0.2],
  '07': ['01', 24, 0.06, 0.2], '08': ['03', 25, 0.06, 0.2], '09': ['07', 21, 0.08, 0.24], '10': ['00', 28, 0.06, 0.2],
};
const FACADE_ALT = ['16', 18, 0.16, 0.36];      // 창살만 있는 1번 타워 자리에는 5번 모델에 이 사진을 입혀 세운다 (1번은 멀리서 밋밋한 판으로 보였다)

/** 지금 그 자리의 바닥 높이 (인도·광장·찻길 높이가 서로 달라서 직접 잰다) */
function groundY(scene, x, z) {
  const hits = new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0), 0, 40).intersectObjects(scene.children, true);
  let y = 0;
  for (const h of hits) if (h.object.visible && h.point.y < 1 && h.point.y > y) y = h.point.y;      // 하늘·구름·나무는 건너뛰고 바닥 중 가장 높은 것
  return y;
}
const LIGHT = QUALITY.light;      // 성능이 낮은 기기: 소품도 가까울 때만 자세한 모델로 그린다
const angleOf = (g) => (Math.atan2(g.position.z, g.position.x) * 180 / Math.PI + 360) % 360;
const hideAll = (list) => { for (const c of list) c.visible = false; };

/**
 * 맵의 도형 건물·소품을 3D 모델로 바꿔 끼운다.
 * world.towers / world.benches / world.lampPosts / world.neon, props.subways 는 world.js·props.js 가 남겨 둔 목록이다.
 */
export function applyModels(scene, world, props, webglRenderer) {
  setRenderer(webglRenderer, scene); setReflect({ ENV, ENV_K, SPOTS, SPOT_ALL, SPOT_GLSL });      // 유리창 반사는 서면만
  scene.updateMatrixWorld(true);      // 바닥 높이를 재려면 물체들의 자리가 먼저 계산돼 있어야 한다
  const rand = rng(20261113), towers = world.towers || [];
  const front = towers.filter((g) => g.userData.tower.front && !g.userData.tower.screen);
  const nearest = (a) => front.slice().sort((p, q) => Math.abs(angleOf(p) - a) - Math.abs(angleOf(q) - a))[0];
  const store = nearest(314), chimney = nearest(157);      // 백화점은 역 출구에서 탑 너머로 보이는 자리, 굴뚝은 가야대로(사상 방면) 옆

  /* 고층 숲: 열 종류를 섞어 세운다. 창살로만 된 1번은 가벼운 모양이 없어 광장 앞줄에만 둔다 */
  const all = ['02', '03', '04', '05', '06', '07', '08', '09', '10', '02', '03', '05', '07', '09'];
  let lattice = 0, last = '', fives = 0;
  for (const g of towers) {
    const t = g.userData.tower, swap = () => hideAll(t.shell);      // 모델이 다 읽힌 뒤에 도형 건물을 숨긴다 (읽는 동안 빈터로 보이지 않게)
    if (g === store) { place(g, 'landmarks/02', { long: Math.min(34, t.w + 6), along: 'x', lod: 'near', onReady: swap }); continue; }
    if (g === chimney) { place(g, 'landmarks/03', { height: 46, lod: 'auto', nearDist: 140, onReady: swap }); continue; }
    let id;
    do { id = all[Math.floor(rand() * all.length)]; } while (id === last || (t.screen && ['04', '06', '08', '10'].includes(id)));
    if (t.front && !t.screen && lattice < 2 && rand() < 0.25) { id = '01'; lattice++; }
    last = id;
    // 광장을 둘러싼 앞줄은 벽에 외벽 사진을 입힌다. 1번 타워 자리는 5번 모델로 바꿔 세운다 (다른 건물의 배치가 달라지지 않게 last 는 그대로 둔다)
    let facade = null;
    if (FACADE_ON && t.front) {
      if (id === '01') { id = '05'; facade = FACADE_ALT; }
      else if (id === '10') { facade = FACADES['10']; id = '03'; }      // 10번은 가로 루버가 튀어나온 모양이라 사진을 입히면 아래에서 루버 밑면과 사진이 찢어져 보인다. 앞줄에서만 벽이 평평한 03번에 같은 사진을 입힌다
      else { facade = FACADES[id]; if (id === '05' && fives++ % 2) facade = FACADE_ALT; }      // 앞줄에 5번 모델이 여럿이라 사진을 번갈아 입힌다
    }
    place(g, 'buildings/' + id, { fit: { w: t.w, h: t.h, d: t.d }, lod: id === '01' || t.front ? 'near' : t.far ? 'far' : 'auto', box: true,      /* 앞줄은 늘 3D 모델로 (광장 가운데서 94m 라 예전엔 어디서도 모델로 바뀌지 않고 사진 상자로만 보였다) */ nearDist: QUALITY.buildingNear, faceBest: true, facade, onReady: (pg) => { swap(); pg.userData.facade = facade && facade[0]; } });
  }
  hideAll(world.neon || []);

  /* 서면역 출구 지붕: 역 이름판만 남기고 바꾼다 */
  for (const g of props.subways || []) {
    const keep = g.children.slice(-2), old = g.children.filter((c) => !keep.includes(c));
    const m = place(g, 'landmarks/01', { long: 9.4, along: 'z', lod: LIGHT ? 'auto' : 'near', nearDist: 45, cast: true, onReady: (mg) => { hideAll(old); for (const s of keep) { s.position.y = mg.userData.height + 0.7; s.position.z += 2.1; } } });      // 이름판은 지붕 앞 가장자리 위에
    m.position.set(0, 0.02, 0.4);
  }
  /* 벤치와 높은 가로등 */
  for (const g of world.benches || []) { const old = g.children.slice(); place(g, 'landmarks/05', { long: 2.2, along: 'x',      /* 실제 3인용 벤치 길이 (예전 3.4m 는 도형 아바타 기준이라 사람보다 너무 컸다) */ lod: 'auto', nearDist: LIGHT ? 16 : 26, cast: true, onReady: () => hideAll(old) }); }
  for (const g of world.lampPosts || []) { const old = g.children.slice(); place(g, 'landmarks/04', { height: 7.2, lod: 'auto', nearDist: LIGHT ? 20 : 34, cast: true, onReady: () => hideAll(old) }); }
  /* 버스 정류장: 길 어귀마다 로터리 바깥 인도에 하나씩 */
  for (const rd of ROADS) {
    const a = deg(rd.a + 13), r = (R.roadOut + R.walkOut) / 2 + 1.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const g = new THREE.Group();
    g.position.set(x, groundY(scene, x, z), z); g.rotation.y = faceCenter(a);
    scene.add(g);
    place(g, 'landmarks/06', { long: 4.6, along: 'x', lod: LIGHT ? 'auto' : 'near', nearDist: 30, cast: true });
    world.obstacles.push({ x, z, r: 2.4 });
  }
}

/** 매 프레임: 밤 빛 세기와 가까운 건물 고르기 (엔진) */
export const updateModels = updateBuildings;
