import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 움직이지 않는 작은 물체들을 같은 재질끼리 한 덩어리로 합쳐 그린다 (그리기 호출 줄이기).
 *
 * 왜 필요한가: 포장마차·카페·성탄 장식 같은 소품이 상자·원기둥 수백 개로 되어 있고, 하나하나가 따로 그려졌다.
 * 저사양 그래픽카드에서는 그리는 횟수 자체가 큰 부담이었다 (한 화면에 1100번 넘게).
 * 같은 재질을 쓰는 것끼리 모양을 한 덩어리로 합치면 재질 수만큼만 그린다. 모습은 그대로다.
 *
 * 원래 물체는 지우지 않고 숨겨 둔다 (다른 코드가 붙잡고 있을 수 있어서). 주소에 ?batch=off 를 붙이면 합치지 않는다.
 * 움직이거나 나중에 숨기고 보이는 물체는 넣지 않는다 (넘기는 쪽이 고른다).
 */
const ON = new URLSearchParams(location.search).get('batch') !== 'off';
const visibleChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

/** target: 합친 덩어리를 붙일 곳. 기본은 scene(세계 좌표). 움직이는 묶음(차 한 대)이면 그 묶음을 주면 함께 움직인다 */
export function mergeStatic(scene, roots, label = 'static', target = scene) {
  if (!ON) return { meshes: 0, groups: 0 };
  scene.updateMatrixWorld(true);
  const toTarget = new THREE.Matrix4().copy(target.matrixWorld).invert();
  const buckets = new Map();
  for (const root of roots) {
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !visibleChain(o)) return;
      const geo = o.geometry;
      if (geo.morphAttributes && Object.keys(geo.morphAttributes).length) return;
      const attrs = Object.keys(geo.attributes).sort().join(',');
      const key = [o.material.uuid, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, attrs, geo.index ? 'i' : 'n', o.renderOrder].join('|');
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    });
  }
  let merged = 0, made = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      const mtx = new THREE.Matrix4().multiplyMatrices(toTarget, o.matrixWorld);
      const g = o.geometry.clone().applyMatrix4(mtx);
      if (mtx.determinant() < 0) {      // 거울처럼 뒤집힌 물체는 면 방향이 바뀌므로 되돌린다
        const ix = g.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
      }
      return g;
    });
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    const first = list[0], m = new THREE.Mesh(geo, first.material);
    m.castShadow = first.castShadow; m.receiveShadow = first.receiveShadow; m.renderOrder = first.renderOrder;
    m.name = 'merged:' + label;
    m.matrixAutoUpdate = false; m.updateMatrix();
    target.add(m);
    for (const o of list) { o.visible = false; o.userData.merged = true; }
    merged += list.length; made++;
  }
  return { meshes: merged, groups: made };
}
