import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './util.js?v=8e1289266ede';
import { LM } from './floor.js?v=8e1289266ede';
import { QUALITY } from './quality.js?v=8e1289266ede';

/**
 * 가로수: 잎 뭉치 카드 나무 (js/photos.js 가 ?art=v2 일 때 부른다. ?tree=flat 이면 예전 판 나무 js/billboards.js).
 *
 * 왜: 사진 한 장을 카메라 쪽으로 돌려 세운 판 나무는 "나무 등신대"처럼 보였다.
 *     원인: (1) 걸어도 나무 안쪽에 앞뒤 깊이가 생기지 않는다 (2) 잎이 한 밝기라 덩어리감이 없다 (3) 윤곽이 칼로 오린 듯하다 (4) 밑동이 바닥에 붙어 보이지 않는다.
 * 방법 (게임 나무의 '잎 카드' 방식, SpeedTree 류):
 *   - 줄기와 굵은 가지는 진짜 3D 원기둥. 받은 사진의 줄기 부분을 떠서 껍질 결로 입힌다.
 *   - 받은 은행나무 사진 4장의 잎 부분에서 잎이 빽빽한 네모 12개를 골라 '잎 뭉치' 그림 한 장(4×3 칸)에 모은다. 가장자리는 둥글게 흐려 사진 속 잎 틈이 윤곽이 된다.
 *   - 나무마다 잎 뭉치를 위가 좁은 달걀꼴 공간 안에 18장(가벼운 단계 12장) 흩어 세운다. 각 장은 카메라를 보지만 자리가 앞뒤로 달라서 걸으면 서로 엇갈린다 (시차).
 *   - 각 장의 면 방향을 '나무 가운데에서 그 장으로 향하는 방향'으로 줘서 덩어리 전체가 공처럼 빛을 받고, 안쪽·아래쪽 장은 어둡게 칠한다 (가짜 그늘).
 *   - 밑동에 둥근 흙 그늘을 깐다 (곱하기).
 *   - 모든 나무의 잎은 InstancedMesh 하나, 줄기도 하나, 흙 그늘도 하나 → 그리기 3번.
 * 그림자는 드리우지 않는다.
 */
const load = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
const SPAN = [[98, 1906], [136, 1870], [80, 1938], [108, 1890]];      // 사진 속 나무의 위 끝·밑동 (2000 높이 기준, billboards.js 와 같다)

/* ---------- 잎 뭉치 그림 ---------- */
function alphaCanvas(img, H) {
  const W = Math.round(img.width * H / img.height), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let k = 0; k < d.length; k += 4) d[k + 3] = Math.max(0, Math.min(255, (Math.max(d[k], d[k + 1], d[k + 2]) - 18) * 6));
  g.putImageData(id, 0, 0);
  return { c, g, d, W, H };
}
function leafAtlas(imgs) {
  const CELL = QUALITY.light ? 256 : 384, COLS = 4, ROWS = 3;
  const atlas = document.createElement('canvas'); atlas.width = CELL * COLS; atlas.height = CELL * ROWS;
  const ag = atlas.getContext('2d');
  let cell = 0;
  imgs.forEach((img, n) => {
    const A = alphaCanvas(img, 1000), [top, base] = SPAN[n].map((v) => v / img.height * A.H);
    const S = Math.round(A.W * 0.24), y0 = top + S * 0.1, y1 = top + (base - top) * 0.55 - S;      // 잎이 있는 위쪽 절반에서만 고른다
    const cand = [];
    for (let y = y0; y <= y1; y += S * 0.25) for (let x = 0; x <= A.W - S; x += S * 0.25) {
      let sum = 0, cnt = 0;
      for (let j = 0; j < S; j += 6) for (let i = 0; i < S; i += 6) { sum += A.d[((Math.round(y) + j) * A.W + Math.round(x) + i) * 4 + 3]; cnt++; }
      cand.push([sum / cnt, x, y]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    const picked = [];
    for (const c of cand) { if (picked.length >= 3) break; if (picked.every((p) => Math.hypot(p[1] - c[1], p[2] - c[2]) > S * 0.9)) picked.push(c); }
    for (const [, x, y] of picked) {
      const cx = (cell % COLS) * CELL, cy = Math.floor(cell / COLS) * CELL;
      ag.drawImage(A.c, x, y, S, S, cx, cy, CELL, CELL);
      // 둥근 가장자리: 가운데는 그대로, 바깥으로 갈수록 투명 (사진의 잎 틈이 윤곽이 되도록 경계를 흔든다)
      const id = ag.getImageData(cx, cy, CELL, CELL), d = id.data;
      for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
        const u = i / CELL - 0.5, v = j / CELL - 0.5, a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + 0.12 * Math.sin(a * 5 + cell) + 0.07 * Math.sin(a * 11 + cell * 2));
        d[(j * CELL + i) * 4 + 3] *= Math.min(1, Math.max(0, (0.5 - r) / 0.16));
      }
      ag.putImageData(id, cx, cy);
      cell++;
    }
  });
  const t = new THREE.CanvasTexture(atlas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, cells: cell, COLS, ROWS };
}

/* ---------- 껍질 결 ---------- */
function barkTexture(img) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const [, base] = SPAN[0];
  c.getContext('2d').drawImage(img, img.width * 0.475, base * 0.7, img.width * 0.05, base * 0.2, 0, 0, 64, 256);      // 첫 사진의 줄기 가운데
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.5);
  return t;
}

/* ---------- 바닥 빛 지도를 읽는 Lambert (줄기용) ---------- */
function withLightMap(m, k, key) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uLM = LM.map; sh.uniforms.uLMp = LM.p;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uLM; uniform vec4 uLMp; varying vec2 vW;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vW * uLMp.x + 0.5).rgb * uLMp.y * ${k.toFixed(2)};`);
    if (!sh.vertexShader.includes('varying vec2 vW;')) {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vW;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;');
    }
  };
  m.customProgramCacheKey = () => key;
  return m;
}

function leafMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.42, color: 0xc2c4b2 });      // 낮빛 사진을 조금 눌러 밤에 맞춘다 (붉은 기를 빼서 가로등 빛을 받아도 주황이 아니라 노랑으로)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec4 aUv; attribute vec3 aN; attribute float aAO; varying vec3 vN; varying float vAO; varying vec2 vW;\nvoid main() {')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aUv.xy + vec2(aUv.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y) * vec2(aUv.w, aUv.w * 1.3333333);')      // 칸: 가로 1/4, 세로 1/3
      .replace('#include <project_vertex>', `
        vec3 C = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float s = length(instanceMatrix[0].xyz);
        float rot = aUv.z * 0.0 + fract(C.x * 7.31 + C.z * 3.17) * 6.2831;      // 장마다 조금 돌려 같은 모양이 반복돼 보이지 않게
        vec2 q = vec2(cos(rot) * transformed.x - sin(rot) * transformed.y, sin(rot) * transformed.x + cos(rot) * transformed.y) * s;
        vec4 mvPosition = viewMatrix * vec4(C, 1.0) + vec4(q, 0.0, 0.0);
        gl_Position = projectionMatrix * mvPosition;
        vN = normalize((viewMatrix * vec4(aN, 0.0)).xyz); vAO = aAO; vW = C.xz;`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vN; varying float vAO;\nvoid main() {')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vN);')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vAO;');
  };
  withLightMap(m, 0.32, 'tree-leaf-card');
  return m;
}

/* ---------- 줄기와 가지 (한 그루 모양, 밑동이 원점, 높이 1 = 기준 크기) ---------- */
function trunkGeometry() {
  const parts = [];
  const add = (g, x, y, z, rx, rz) => { g.rotateZ(rz || 0); g.rotateX(rx || 0); g.translate(x, y, z); parts.push(g); };
  add(new THREE.CylinderGeometry(0.13, 0.24, 4.2, 8, 1).translate(0, 2.1, 0), 0, 0, 0);       // 줄기 (0~4.2m)
  add(new THREE.CylinderGeometry(0.06, 0.24, 0.35, 8, 1).translate(0, 0.17, 0), 0, 0, 0);     // 밑동 퍼짐
  for (const [rz, rx, y] of [[0.55, 0.1, 3.0], [-0.5, -0.25, 3.3], [0.15, 0.6, 3.6], [-0.2, -0.65, 3.9]]) {
    add(new THREE.CylinderGeometry(0.035, 0.08, 2.4, 6, 1).translate(0, 1.2, 0), 0, y, 0, rx, rz);      // 굵은 가지가 잎 속으로
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed ? p.toNonIndexed() : p), false);
  return g;
}

/* ---------- 밑동 흙 그늘 ---------- */
function soilTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(40,32,26,0.85)'); gr.addColorStop(0.45, 'rgba(60,50,40,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** 원래 가로수(줄기 원기둥 + 잎 뭉치)를 숨기고 밑동 자리를 돌려준다 */
export function takeOldTrees(scene) {
  const trunks = [], spots = [], m4 = new THREE.Matrix4(), p = new THREE.Vector3();
  scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height === 4.4 && o.geometry.parameters.radiusTop === 0.16) trunks.push(o); });
  const first = (im) => { im.getMatrixAt(0, m4); return new THREE.Vector3().setFromMatrixPosition(m4); };
  for (const tr of trunks) {
    for (let i = 0; i < tr.count; i++) { tr.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); spots.push([p.x, p.y - 2.2, p.z]); }
    tr.visible = false;
    const f = first(tr);
    scene.traverse((o) => { if (o !== tr && o.isInstancedMesh && o.count === tr.count) { const q = first(o); if (Math.hypot(q.x - f.x, q.z - f.z) < 0.01) o.visible = false; } });
  }
  return spots;
}

export async function applyTreeCards(scene) {
  const imgs = await Promise.all([1, 2, 3, 4].map((n) => load('assets/trees/ginkgo-' + n + '.webp')));
  const spots = takeOldTrees(scene);
  if (!spots.length) return { trees: 0 };
  const rand = rng(1118), atlas = leafAtlas(imgs), PER = QUALITY.light ? 12 : 18;
  const Y = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();

  // 줄기
  const trunk = new THREE.InstancedMesh(trunkGeometry(), withLightMap(new THREE.MeshLambertMaterial({ map: barkTexture(imgs[0]), color: 0x9a8c7c }), 0.5, 'tree-trunk'), spots.length);
  // 흙 그늘
  const soil = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soilTexture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), spots.length);
  // 잎 카드
  const N = spots.length * PER, geo = new THREE.PlaneGeometry(1, 1);
  const aUv = new Float32Array(N * 4), aN = new Float32Array(N * 3), aAO = new Float32Array(N);
  geo.setAttribute('aUv', new THREE.InstancedBufferAttribute(aUv, 4)); geo.setAttribute('aN', new THREE.InstancedBufferAttribute(aN, 3)); geo.setAttribute('aAO', new THREE.InstancedBufferAttribute(aAO, 1));
  const leaves = new THREE.InstancedMesh(geo, leafMaterial(atlas.t), N);
  const cw = 1 / atlas.COLS, ch = 1 / atlas.ROWS;
  let k = 0;
  spots.forEach(([x, y, z], ti) => {
    const sc = 0.85 + rand() * 0.3, yaw = rand() * 6.283;
    trunk.setMatrixAt(ti, m4.compose(p.set(x, y, z), q.setFromAxisAngle(Y, yaw), s.set(sc, sc, sc)));
    soil.setMatrixAt(ti, m4.compose(p.set(x, y + 0.01, z), q.identity(), s.set(1.9 * sc, 1, 1.9 * sc)));
    const cy = y + 5.6 * sc, rx = 2.5 * sc, ry = 2.6 * sc;      // 잎 덩어리: 가운데 높이, 가로·세로 반지름 (은행나무처럼 위가 좁다)
    for (let i = 0; i < PER; i++, k++) {
      // 고르게 퍼진 방향 (피보나치 공) + 흔들림, 안쪽에도 몇 장
      const t = (i + 0.5) / PER, phi = Math.acos(1 - 2 * t), th = i * 2.39996 + ti;
      let dx = Math.sin(phi) * Math.cos(th), dy = Math.cos(phi), dz = Math.sin(phi) * Math.sin(th);
      const depth = i % 5 === 0 ? 0.35 : 0.72 + rand() * 0.25;
      const narrow = 1 - 0.35 * Math.max(0, dy);      // 위로 갈수록 좁게
      const px = x + dx * rx * depth * narrow, py = cy + dy * ry * depth, pz = z + dz * rx * depth * narrow;
      const size = (1.9 + rand() * 0.7) * sc * (i % 5 === 0 ? 1.25 : 1);
      leaves.setMatrixAt(k, m4.compose(p.set(px, py, pz), q.identity(), s.set(size, size, size)));
      const cell = Math.floor(rand() * atlas.cells);
      aUv.set([(cell % atlas.COLS) * cw, 1 - (Math.floor(cell / atlas.COLS) + 1) * ch, rand() < 0.5 ? -1 : 1, cw], k * 4);
      const nl = Math.hypot(dx, dy + 0.3, dz); aN.set([dx / nl, (dy + 0.3) / nl, dz / nl], k * 3);      // 공처럼 빛을 받되 조금 위를 보게
      aAO[k] = (0.5 + 0.5 * depth) * (0.72 + 0.28 * (dy * 0.5 + 0.5));      // 안쪽·아래쪽은 어둡게
    }
  });
  for (const m of [trunk, soil, leaves]) { m.frustumCulled = false; m.name = 'trees-card'; scene.add(m); }
  soil.renderOrder = 2;
  return { trees: spots.length, cards: N, cells: atlas.cells };
}
