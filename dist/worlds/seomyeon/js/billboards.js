import * as THREE from 'three';
import { rng } from './util.js?v=f9367074cdac';
import { LM } from './floor.js?v=f9367074cdac';
import { QUALITY } from './quality.js?v=f9367074cdac';

/**
 * 가로수를 사진 판 나무로 (?tree=flat 일 때). 노란 가을 은행나무 4종 (assets/trees/ginkgo-1~4.webp, 검은 배경).
 *
 * 방법 (게임에서 먼 나무에 쓰는 '빌보드'): 나무 사진 한 장을 세운 판에 붙이고, 판이 늘 카메라 쪽을 보게 세로축으로만 돌린다.
 *   - 검은 배경은 밝기로 투명하게 오려 낸다 (밤 화면이라 잎 가장자리에 남는 어두운 테가 보이지 않는다).
 *   - 4종 × 크기·좌우 뒤집기를 섞어 줄지어 선 나무가 똑같아 보이지 않게 한다.
 *   - 종류마다 InstancedMesh 하나라 나무가 몇 그루든 그리기 4번.
 *   - 빛: 판이 카메라를 보므로 면 방향 대신 '카메라 쪽 + 조금 위'를 면 방향으로 쓰고, 밑동 자리의 바닥 빛 지도(가로등)를 더한다.
 * 바꾸는 나무: 광장 둘레 인도와 다섯 갈래 거리 인도의 가로수 (줄기 원기둥 + 잎 뭉치). 원래 것은 숨긴다.
 * 그림자는 드리우지 않는다 (판이 달빛 쪽이 아니라 카메라 쪽을 보므로 그림자 모양이 틀어진다).
 */
const load = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });

/* 받은 그림 안에서 나무가 차지하는 범위 (2026-11-16 잰 값, 2000 높이 기준): 위 끝, 밑동 */
const SPAN = [[98, 1906], [136, 1870], [80, 1938], [108, 1890]];

/** 검은 배경 → 투명. 줄여서 그림 메모리를 아낀다 */
function cutout(img, maxH) {
  const H = Math.min(img.height, maxH), W = Math.round(img.width * H / img.height);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let k = 0; k < d.length; k += 4) {
    const m = Math.max(d[k], d[k + 1], d[k + 2]);
    d[k + 3] = Math.max(0, Math.min(255, (m - 18) * 6));      // 거의 검은 곳은 투명, 줄기(어두운 갈색)는 남는다
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, aspect: W / H };
}

function billboardMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, color: 0xcfc4b0 });      // 사진은 낮빛이라 조금 눌러 밤에 맞춘다
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLM = LM.map; sh.uniforms.uLMp = LM.p;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vW;\nvoid main() {')
      .replace('#include <project_vertex>', `
        vec3 C = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sx = length(instanceMatrix[0].xyz) * sign(instanceMatrix[0].x + 1e-6), sy = length(instanceMatrix[1].xyz);
        vec3 toCam = cameraPosition - C; toCam.y = 0.0; toCam = normalize(toCam + vec3(1e-4, 0.0, 0.0));
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        vec4 mvPosition = viewMatrix * vec4(C + right * transformed.x * sx + vec3(0.0, transformed.y * sy, 0.0), 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vW = C.xz;`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uLM; uniform vec4 uLMp; varying vec2 vW;\nvoid main() {')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vec3(0.0, 0.0, 1.0) + (viewMatrix * vec4(0.0, 0.5, 0.0, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vW * uLMp.x + 0.5).rgb * uLMp.y * 0.55;');
  };
  m.customProgramCacheKey = () => 'billboard-tree';
  return m;
}

export async function applyTrees2(scene) {
  const imgs = await Promise.all([1, 2, 3, 4].map((n) => load('assets/trees/ginkgo-' + n + '.webp')));
  // 원래 가로수 찾기: 줄기 원기둥(반지름 0.16~0.22, 높이 4.4)을 여럿 한 번에 그린 것. 같은 자리의 잎 뭉치 묶음도 숨긴다
  const trunks = [], spots = [], m4 = new THREE.Matrix4(), p = new THREE.Vector3();
  scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height === 4.4 && o.geometry.parameters.radiusTop === 0.16) trunks.push(o); });
  const first = (im) => { im.getMatrixAt(0, m4); return new THREE.Vector3().setFromMatrixPosition(m4); };
  for (const tr of trunks) {
    for (let i = 0; i < tr.count; i++) { tr.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); spots.push([p.x, p.y - 2.2, p.z]); }      // 줄기 가운데 높이 - 2.2 = 밑동
    tr.visible = false;
    const f = first(tr);
    scene.traverse((o) => { if (o !== tr && o.isInstancedMesh && o.count === tr.count) { const q = first(o); if (Math.hypot(q.x - f.x, q.z - f.z) < 0.01) o.visible = false; } });      // 같은 자리에 선 잎 뭉치 (가로등 기둥은 자리가 달라서 남는다)
  }
  if (!spots.length) return { trees: 0 };

  const rand = rng(1117), maxH = QUALITY.light ? 768 : 1280;
  const kinds = imgs.map((img, n) => {
    const { t, aspect } = cutout(img, maxH);
    const [top, base] = SPAN[n], H0 = img.height;
    return { t, aspect, top: top / H0, base: base / H0, list: [] };
  });
  for (const s of spots) kinds[Math.floor(rand() * kinds.length)].list.push([...s, 0.85 + rand() * 0.3, rand() < 0.5 ? -1 : 1]);

  const TREE_H = 8.2;      // 은행나무 가로수 높이 (원래 잎 뭉치 꼭대기 약 7.5m 보다 조금 크게)
  let made = 0;
  for (const k of kinds) {
    if (!k.list.length) continue;
    const planeH = TREE_H / (k.base - k.top), planeW = planeH * k.aspect;      // 그림 전체 높이가 덮는 크기 (위아래 여백 포함)
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5 - (1 - k.base), 0);      // 원점 = 밑동 자리
    const im = new THREE.InstancedMesh(geo, billboardMaterial(k.t), k.list.length);
    const q = new THREE.Quaternion(), s = new THREE.Vector3();
    k.list.forEach(([x, y, z, sc, flip], i) => { m4.compose(p.set(x, y, z), q, s.set(planeW * sc * flip, planeH * sc, 1)); im.setMatrixAt(i, m4); });
    im.frustumCulled = false; im.name = 'trees2';
    scene.add(im); made += k.list.length;
  }
  return { trees: made, trunks: trunks.length };
}
