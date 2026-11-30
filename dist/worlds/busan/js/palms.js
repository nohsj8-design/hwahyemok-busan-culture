import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * 엔진 공용: 야자수 (R07, 광안리 테마거리의 인공 야자수). 코드로 짓는다 (내려받기 없음).
 *  - 줄기: 마디 무늬가 있는 가늘어지는 원기둥, 살짝 휜다. 잎: 깃털 모양 잎 열 장(그림 한 장, 투명 무늬)이 아래로 늘어진다.
 *  - 줄기 한 번, 잎 한 번 — 나무가 몇 그루든 두 번에 그린다 (인스턴싱).
 */

function trunkTexture() {
  const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#7a6450'; g.fillRect(0, 0, W, H);
  let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y += 10 + (r() * 4 | 0)) {      // 마디 (잎이 떨어진 자국)
    g.fillStyle = 'rgba(40,28,20,0.45)'; g.fillRect(0, y, W, 2);
    g.fillStyle = 'rgba(200,170,130,0.25)'; g.fillRect(0, y + 2, W, 2);
  }
  const img = g.getImageData(0, 0, W, H), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 22; p[i] += n; p[i + 1] += n * 0.9; p[i + 2] += n * 0.8; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** 잎 한 장: 가운데 잎줄기 + 양쪽으로 비스듬히 난 가는 잎 (끝으로 갈수록 짧다). 가로 = 잎 길이 방향 */
function frondTexture() {
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let x = 14; x < W - 6; x += 7) {
    const t = x / W, len = (H * 0.5 - 6) * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.75 + r() * 0.25);
    for (const sgn of [-1, 1]) {
      const sh = 0.35 + r() * 0.3;
      g.strokeStyle = `rgb(${60 + r() * 25 | 0},${100 + r() * 30 | 0},${48 + r() * 18 | 0})`; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(x, H / 2); g.lineTo(x + len * 0.55, H / 2 + sgn * len * (0.9 + sh * 0.1)); g.stroke();
    }
  }
  g.strokeStyle = '#6b6a3c'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** 잎 한 장의 모양: 길이 L, 폭 Wd, 바깥으로 뻗다가 아래로 늘어진다 (지역 +x 방향) */
function frondGeo(L, Wd, droop, seg = 6) {
  const g = new THREE.PlaneGeometry(L, Wd, seg, 1).translate(L / 2, 0, 0).rotateX(-Math.PI / 2);      // 눕힌 잎 (x = 길이, z = 폭)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = x / L, z = p.getZ(i);
    p.setY(i, 0.9 * Math.sin(t * 1.6) * L * 0.25 - droop * t * t * L + Math.abs(z) * 0.35);      // 위로 솟았다가 끝이 늘어진다, 잎 양쪽이 살짝 접힌다(V 자)
  }
  g.computeVertexNormals();
  return g;
}

/**
 * spots: [{ x, y, z, h, rot, lean }] 나무 자리 (y 는 바닥 높이, h 는 줄기 높이)
 */
export function buildPalms(spots, { light = 1 } = {}) {
  const trunk = new THREE.CylinderGeometry(0.17, 0.26, 1, 8, 6, true).translate(0, 0.5, 0);
  { const p = trunk.attributes.position, u = trunk.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.25 * y * y); u.setY(i, y * 6); } trunk.computeVertexNormals(); }      // 위로 갈수록 한쪽으로 살짝 휜다
  const crownParts = [];
  const N = 11;
  for (let k = 0; k < N; k++) {
    const f = frondGeo(3.1 + (k % 3) * 0.35, 0.95, 0.9 + (k % 2) * 0.35);
    f.rotateZ(0.25 - (k % 3) * 0.12);      // 잎마다 솟은 각도를 조금씩
    f.rotateY(k / N * Math.PI * 2 + (k % 2) * 0.2);
    crownParts.push(f);
  }
  crownParts.push(new THREE.SphereGeometry(0.34, 8, 6).scale(1, 0.8, 1));      // 잎이 모인 머리
  const sphereUv = crownParts[crownParts.length - 1].attributes.uv; for (let i = 0; i < sphereUv.count; i++) sphereUv.setXY(i, 0.02, 0.5);      // 잎줄기 색
  const crown = mergeGeometries(crownParts.map((g) => g.toNonIndexed()));
  const tm = new THREE.MeshStandardMaterial({ map: trunkTexture(), roughness: 0.95, metalness: 0, color: new THREE.Color(light, light, light) });
  const fm = new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, color: new THREE.Color(light, light, light) });
  const tI = new THREE.InstancedMesh(trunk, tm, spots.length), cI = new THREE.InstancedMesh(crown, fm, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  spots.forEach((s, i) => {
    e.set(0, s.rot || 0, 0); q.setFromEuler(e);
    sc.set(1, s.h, 1); pos.set(s.x, s.y, s.z);
    tI.setMatrixAt(i, m.compose(pos, q, sc));
    const tip = new THREE.Vector3(0.25, 1, 0).applyQuaternion(q);      // 휜 줄기 끝
    pos.set(s.x + tip.x, s.y + s.h, s.z + tip.z);
    e.set(0, (s.rot || 0) + i * 0.7, 0); q.setFromEuler(e); sc.setScalar(s.crown || 1);
    cI.setMatrixAt(i, m.compose(pos, q, sc));
  });
  for (const me of [tI, cI]) { me.castShadow = true; me.receiveShadow = true; me.frustumCulled = false; }
  const group = new THREE.Group(); group.add(tI, cI);
  return group;
}
