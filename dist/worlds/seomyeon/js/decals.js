import * as THREE from 'three';
import { rng, deg } from './util.js?v=8e1289266ede';
import { R, ROADS } from './data.js?v=8e1289266ede';
import { QUALITY } from './quality.js?v=8e1289266ede';
import { LM } from './floor.js?v=8e1289266ede';

/**
 * 바닥 데칼: 기름 얼룩, 물 자국, 낙엽, 배수구, 맨홀 (assets/decals/). js/photos.js 가 부른다.
 *
 * 얹는 방법: '곱하기 혼합'. 데칼 그림의 흰 곳은 바닥을 그대로 두고, 어두운 곳만 바닥 색을 어둡게 한다.
 *   바닥은 빛 지도(가로등 웅덩이)와 젖은 반사를 이미 받고 있어서, 곱하면 데칼도 같은 빛을 받은 것처럼 보인다 (데칼에 따로 조명 계산이 필요 없다).
 *   맨홀·배수구는 회색 배경을 오려 바깥을 흰색으로 바꾼다. 얼룩·낙엽은 배경의 미세한 회색을 흰색으로 올리고 가장자리를 흐리게 해 네모 테가 보이지 않게 한다.
 * 그리기: 종류마다 InstancedMesh 하나 (5번).
 * 자리: 이유가 있는 곳에만 적게 (applyDecals 안의 주석). 같은 씨앗이라 늘 같은 자리.
 * 첫 그림(포장 돌 한 덩이)은 '닳은 자국'이 아니라서 쓰지 않았다 (assets/_incoming/decal-0-paving-patch.webp).
 */
const load = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });

/** 그림 → 곱하기용 캔버스. mode: 'stain'(흰 배경 얼룩), 'circle'·'square'(회색 배경 물건을 오림) */
function prep(img, mode, { strength = 1, crop = null, lift = 0 } = {}) {
  const S = QUALITY.light ? 512 : 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  const [sx, sy, sw] = crop || [0, 0, img.width];
  g.drawImage(img, sx, sy, sw, sw, 0, 0, S, S);
  const id = g.getImageData(0, 0, S, S), d = id.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4, u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, r = Math.sqrt(u * u + v * v);
    let m;      // 데칼이 바닥에 먹히는 정도 (0 = 바닥 그대로)
    if (mode === 'stain') m = strength * (1 - Math.min(1, Math.max(0, (r - 0.4) / 0.1)));      // 가장자리로 갈수록 0
    else if (mode === 'circle') m = 1 - Math.min(1, Math.max(0, (r - 0.492) / 0.008));       // 원 밖은 0 (테두리만 살짝 흐리게)
    else m = 1;
    if (mode !== 'stain') {      // 맨홀·배수구: 색은 그대로, 오린 바깥은 투명 (빛을 받는 금속 판으로 그린다)
      for (let ch = 0; ch < 3; ch++) { const val = d[k + ch] / 255; d[k + ch] = Math.round(255 * (val + (1 - val) * lift)); }
      d[k + 3] = Math.round(255 * m);
      continue;
    }
    for (let ch = 0; ch < 3; ch++) {
      let val = d[k + ch] / 255;
      val = Math.min(1, val / 0.9);      // 거의 흰 배경을 완전한 흰색으로 (안 하면 네모 테가 보인다)
      d[k + ch] = Math.round(255 * (1 - m * (1 - val)));        // 흰색 쪽으로 섞어 세기를 줄인다
    }
    d[k + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** 맨홀·배수구용: 빛을 받는 금속 판. 바닥과 똑같이 빛 지도(가로등 웅덩이)를 읽고 하늘빛을 줄인다 (곱하기로 얹으면 검은 아스팔트 위에서 무늬 없이 까맣게 보였다) */
function litMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLM = LM.map; sh.uniforms.uLMp = LM.p;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vW;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 wq = vec4(transformed, 1.0);\n  #ifdef USE_INSTANCING\n  wq = instanceMatrix * wq;\n  #endif\n  vW = (modelMatrix * wq).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uLM; uniform vec4 uLMp; varying vec2 vW;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vW * uLMp.x + 0.5).rgb * uLMp.y;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= uLMp.z;');
  };
  m.customProgramCacheKey = () => 'decal-lit';
  return m;
}

function decalMesh(tex, list, lit = false) {
  const material = lit ? litMaterial(tex) : new THREE.MeshBasicMaterial({
    map: tex, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, y, z, rot, sw, sl], i) => { m4.compose(p.set(x, y + 0.012, z), q.setFromAxisAngle(Y, rot), s.set(sw, 1, sl || sw)); im.setMatrixAt(i, m4); });
  im.renderOrder = 2; im.frustumCulled = false; im.name = 'decals';
  return im;
}

/** 바닥 높이: 1m 아래에 있는 넓은 바닥 조각만 골라 위에서 쏘아 본다 */
function groundFinder(scene) {
  const floors = [], box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry) { box.setFromObject(o); if (box.max.y < 0.6 && (box.max.x - box.min.x) * (box.max.z - box.min.z) > 4) floors.push(o); } });
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
  return (x, z) => { rc.set(o.set(x, 5, z), dn); rc.far = 10; const h = rc.intersectObjects(floors, false); let y = null; for (const it of h) if (y === null || it.point.y > y) y = it.point.y; return y; };
}

export async function applyDecals(scene) {
  const [oil, puddle, leaves, drain, manhole] = await Promise.all(['oil', 'puddle', 'leaves', 'drain', 'manhole'].map((n) => load('assets/decals/' + n + '.webp')));
  const rand = rng(20261116), gy = groundFinder(scene);
  const nearRoad = (a, tol) => ROADS.some((rd) => Math.abs(((a - deg(rd.a) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < tol);
  const put = (list, x, z, rot, sw, sl) => { const y = gy(x, z); if (y !== null) list.push([x, y, z, rot, sw, sl]); };
  const polarXZ = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const L = { oil: [], puddle: [], leaves: [], drain: [], manhole: [] };

  // 흩뿌리지 않고 이유가 있는 자리에만 적게 둔다.
  // 배수구: 광장 돌바닥 끝에 45도마다 (물이 빠지는 곳), 로터리 찻길 바깥 가장자리에 36도마다
  const plazaDrains = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; if (nearRoad(a, deg(6))) continue; const [x, z] = polarXZ(R.plaza - 0.9, a); put(L.drain, x, z, -a, 0.75); plazaDrains.push(a); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.05; if (nearRoad(a, deg(9))) continue; const [x, z] = polarXZ(R.roadOut - 0.7, a); put(L.drain, x, z, -a, 0.7); }
  // 물 자국: 광장 배수구 셋 옆에만 (물이 모이는 자리). 옅게
  for (const a of plazaDrains.slice(0, 3)) { const [x, z] = polarXZ(R.plaza - 2.2, a + 0.015); put(L.puddle, x, z, rand() * 6.3, 1.5 + rand() * 0.5); }
  // 기름: 로터리 찻길에서 차가 서서 기다리는 곳(다섯 갈래 길 어귀) 한두 개씩
  for (const rd of ROADS) for (const da of [-7, 6]) { if (rand() < 0.3) continue; const [x, z] = polarXZ(R.lanes[1] + (rand() - 0.5) * 3, deg(rd.a + da)); put(L.oil, x, z, rand() * 6.3, 1.1 + rand() * 0.5); }
  // 낙엽: 바깥 인도 가로수 밑 몇 곳만
  for (let d = 3.75; d < 360; d += 30) { if (nearRoad(deg(d), deg(12.5))) continue; const [x, z] = polarXZ(74.5, deg(d)); put(L.leaves, x, z, rand() * 6.3, 1.6 + rand() * 0.6); }
  // 맨홀: 로터리 찻길 길과 길 사이 가운데, 다섯 갈래 찻길에 하나씩
  for (const rd of ROADS) { const [x, z] = polarXZ(R.lanes[1], deg(rd.a + 36)); put(L.manhole, x, z, rand() * 6.3, 0.8); }
  for (const rd of ROADS) { const a = deg(rd.a), s = 130, off = 4; put(L.manhole, Math.cos(a) * s - Math.sin(a) * off, Math.sin(a) * s + Math.cos(a) * off, rand() * 6.3, 0.8); }

  const W = oil.width;      // 2000. 맨홀은 원(지름의 약 93%), 배수구는 가운데 네모(약 86%)를 오린다
  const meshes = [
    decalMesh(prep(oil, 'stain', { strength: 0.32 }), L.oil),      // 세게 하면 아스팔트 위에서 새까만 덩어리가 된다
    decalMesh(prep(puddle, 'stain', { strength: 0.35 }), L.puddle),
    decalMesh(prep(leaves, 'stain', { strength: 0.85 }), L.leaves),
    decalMesh(prep(drain, 'square', { crop: [W * 0.083, W * 0.072, W * 0.85], lift: 0.05 }), L.drain, true),
    decalMesh(prep(manhole, 'circle', { crop: [W * 0.045, W * 0.045, W * 0.91], lift: 0.08 }), L.manhole, true),
  ];
  for (const m of meshes) scene.add(m);
  return { counts: Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length])) };
}
