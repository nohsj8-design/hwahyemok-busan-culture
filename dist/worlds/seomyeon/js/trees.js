import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { QUALITY } from './quality.js?v=973b7733e829';

/**
 * 가로수의 잎 뭉치를 더 나무답게. 각진 다면체 하나였던 것을, 울퉁불퉁한 덩어리 여럿이 뭉친 모양으로 바꾸고
 * 위는 밝고 아래·안쪽은 어둡게 색을 입힌다 (은행나무 빛). 줄기와 자리는 그대로다.
 * world.js 는 고치지 않았다 (이미 놓인 나무를 찾아 모양과 재질만 바꾼다). 주소에 ?trees=off 를 붙이면 예전 모습으로 본다.
 * 3D 나무 모델을 받으면 이 파일 대신 그 모델을 세우면 된다.
 */
const ON = new URLSearchParams(location.search).get('trees') !== 'off';

/* 자리에 따라 정해지는 울퉁불퉁함 (같은 자리의 꼭짓점은 같은 값이라 틈이 벌어지지 않는다) */
const bump = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.9 - y * 2.3) * 0.5 + Math.sin(x * 7.3 - z * 6.1 + y * 5.2) * 0.22;

function crown(detail) {
  /* 덩어리들: [x, y, z, 반지름]. 전체가 반지름 2m 안팎의 둥근 수관이 되게 */
  const lumps = [[0, 0.15, 0, 1.45], [0.95, -0.1, 0.25, 1.0], [-0.85, 0.0, 0.5, 1.05], [0.15, -0.05, -1.0, 1.0], [-0.35, 0.95, -0.15, 0.95], [0.6, 0.75, 0.55, 0.8], [-0.7, -0.45, -0.7, 0.85]];
  const parts = lumps.map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + bump(p.getX(i) + x * 2, p.getY(i) + y * 2, p.getZ(i) + z * 2) * 0.16;
      p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * 0.92 + y, p.getZ(i) * k + z);
    }
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    return g;
  });
  const geo = mergeVertices(mergeGeometries(parts), 1e-3);
  geo.computeVertexNormals();
  /* 색: 위쪽과 바깥쪽은 밝은 노랑, 아래와 안쪽은 짙은 호박색 */
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const hi = new THREE.Color(0xf4cf58), mid = new THREE.Color(0xd9a02e), lo = new THREE.Color(0x8a5a1c), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), out = Math.min(1, Math.hypot(x, y, z) / 2.1);
    const t = Math.max(0, Math.min(1, (y + 1.3) / 2.9)) * 0.7 + out * 0.3 + bump(x * 2, y * 2, z * 2) * 0.12;
    if (t > 0.55) c.copy(mid).lerp(hi, Math.min(1, (t - 0.55) / 0.35)); else c.copy(lo).lerp(mid, Math.max(0, t / 0.55));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export function applyTrees(scene) {
  if (!ON) return;
  const geo = crown(QUALITY.light ? 1 : 2);      // 성능이 낮은 기기는 면을 적게
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  scene.traverse((o) => {
    // 가로수 잎 뭉치: 여러 그루를 한 번에 그리는 각진 다면체
    // (반지름 1.9 인 것만. 탑 화단의 꽃처럼 다른 크기의 다면체 묶음은 건드리지 않는다)
    if (o.isInstancedMesh && o.geometry && o.geometry.type === 'IcosahedronGeometry' && Math.abs(o.geometry.parameters.radius - 1.9) < 1e-3) {
      o.geometry = geo; o.material = material;
      o.boundingSphere = null; o.boundingBox = null;
    }
  });
}
