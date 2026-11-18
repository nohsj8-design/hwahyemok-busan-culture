import * as THREE from 'three';

/**
 * 움직이는 같은 모양들을 한 번에 그리기 (인스턴싱). 주소에 ?inst=off 를 붙이면 끈다.
 *
 * 왜: 내장 그래픽에서는 화면 크기보다 '그리는 횟수'가 병목이다.
 *     차 38대는 한 대마다 4~6번, 갈매기 11마리는 한 마리마다 8번 따로 그려졌다.
 *     batch.js 의 합치기는 움직이지 않는 것만 할 수 있고, 차는 한 대 안에서만 합쳐져 대수만큼 그렸다.
 * 방법: 모양과 재질이 같은 조각들을 모아 조각 종류마다 InstancedMesh 하나로 그린다.
 *       원래 물체는 그대로 두고(움직이는 코드가 붙잡고 있다) 숨긴 뒤, 매 장면 원래 물체의 자리를 베껴 넣는다.
 *       차가 몇 대 보이든 그리는 횟수는 조각 종류 수(약 20)로 고정된다. 모습은 같다.
 * 주의: 이 물체들의 '자기 자신' 보이기/숨기기는 묶을 때 정해진 대로 본다 (부모가 숨겨지면 함께 숨는다).
 *       묶은 뒤에 조각 하나를 따로 숨기고 보이는 코드가 생기면 그 조각은 넣지 말아야 한다.
 */
export const INST_ON = new URLSearchParams(location.search).get('inst') !== 'off';

/** 같은 매개변수로 따로 만든 모양(예: 갈매기마다 new SphereGeometry)을 하나로 본다 */
const geoCache = new Map();
function canonical(geo) {
  const p = geo.attributes.position;
  if (!p) return geo;
  const a = p.array, n = a.length;
  const key = [geo.type, JSON.stringify(geo.parameters || {}), n, geo.index ? geo.index.count : 0,
    a[0], a[1], a[2], a[n >> 1], a[(n >> 1) + 1], a[n - 3], a[n - 2], a[n - 1]].join('|');
  if (!geoCache.has(key)) geoCache.set(key, geo);
  return geoCache.get(key);
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const parentsVisible = (o) => { for (let p = o.parent; p; p = p.parent) if (!p.visible) return false; return true; };

/** roots 안의 조각들을 종류별로 묶는다. 돌려준 객체의 update() 를 매 장면 그리기 전에 부른다 */
export function instanceMirror(scene, roots, label = 'inst') {
  if (!INST_ON) return null;
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  for (const root of roots) {
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible) return;
      if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) return;
      const geo = canonical(o.geometry), flip = o.matrixWorld.determinant() < 0;
      const key = [geo.uuid, o.material.uuid, flip ? 1 : 0, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.renderOrder].join('|');
      if (!buckets.has(key)) buckets.set(key, { geo, material: o.material, flip, list: [] });
      buckets.get(key).list.push(o);
    });
  }
  const groups = [];
  let pieces = 0;
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    let material = b.material;
    if (b.flip) { material = material.clone(); material.side = THREE.DoubleSide; }      // 거울처럼 뒤집힌 조각(오른쪽 날개)은 면이 뒤집혀 보이지 않게 양면으로
    const im = new THREE.InstancedMesh(b.geo, material, b.list.length);
    im.name = 'inst:' + label; im.frustumCulled = false;      // 넓게 흩어져 있어서 통째로 화면 밖인 일이 거의 없다
    const f = b.list[0]; im.castShadow = f.castShadow; im.receiveShadow = f.receiveShadow; im.renderOrder = f.renderOrder;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(im);
    for (const o of b.list) { o.visible = false; o.userData.instanced = true; }
    groups.push({ im, list: b.list });
    pieces += b.list.length;
  }
  const api = {
    info: { pieces, draws: groups.length, label },
    update() {
      for (const r of roots) r.updateMatrixWorld(true);
      for (const { im, list } of groups) {
        for (let i = 0; i < list.length; i++) im.setMatrixAt(i, parentsVisible(list[i]) ? list[i].matrixWorld : ZERO);
        im.instanceMatrix.needsUpdate = true;
      }
    },
  };
  api.update();
  return api;
}
