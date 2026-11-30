import * as THREE from 'three';
import { rng } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';      // 모델 모양 자료는 손실 없이 압축해 두었다 (tools/glb-pack-node.mjs)

/**
 * 사진 질감 나무 (모든 맵 공통, 예전 서면 js/maps/seomyeon/impostor.js 에서 옮김): 옥타헤드럴 임포스터.
 *
 * 나무: Poly Haven 'Jacaranda Tree' (Rico Cilliers, CC0, 386만 면, 잎 하나하나가 실제 형상). 2026-11-16 받음.
 * 굽기: tools/tree-bake.html 이 원본을 위쪽 반구 8×8=64 방향에서 직교 카메라로 찍어 색(바탕색+투명)·면 방향(법선) 그림 두 장(각 2048²)으로 만든다.
 *       → assets/trees/jacaranda/impostor-color.png, impostor-normal.png, impostor.json
 * 맵에서 (게임 업계의 '옥타헤드럴 임포스터', 포트나이트·언리얼 Impostor Baker 와 같은 원리):
 *   - 나무 하나 = 카메라를 보는 판 한 장. 보는 방향을 나무 기준으로 바꿔 64칸 중 가까운 4칸을 고르고, 각 칸을 그 칸의 카메라 기준으로 다시 비춰(reprojection) 섞는다.
 *     그래서 걸어 돌면 나무가 실제로 돌아 보이고, 위에서 내려다봐도 위에서 본 모습이 나온다. 비용은 판 나무와 거의 같다 (91그루를 그리기 1번).
 *   - 면 방향 그림으로 빛을 다시 계산한다 (밤 하늘빛·달빛·바닥에서 튀는 빛) + 밑동 자리의 바닥 빛 지도(가로등).
 *   - 원본 잎은 초록. 맵이 늦가을이라 잎(초록 기가 강한 곳)만 노랗게 물들인다 (uAut, 0 이면 원본 색).
 * 그림자는 드리우지 않는다.
 */

/* 맵이 넘기는 것: spots [[x,y,z]...] (또는 그 목록을 돌려주는 함수), lm(바닥 빛 지도 {map:{value}, p:{value: Vector4(1/한 변, 세기, amb, -)}}), aut(잎 물들이기 0~1), scale(원본 19.5m 기준 배율), seed */
const NO_LM = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return { map: { value: t }, p: { value: new THREE.Vector4(1 / 224, 0, 1, 0) } }; })();

function impostorMaterial(col, nor, meta, LM, aut) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const U = {
    uCol: { value: col }, uNor: { value: nor }, uN: { value: meta.n }, uR2: { value: meta.radius * 2 }, uHc: { value: meta.center[1] - meta.minY },
    uAut: { value: aut }, uLM: LM.map, uLMp: LM.p,
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'uniform float uR2; uniform float uHc; varying vec3 vRel; varying vec3 vCw; varying float vYaw; varying float vS;\nvoid main() {')
      .replace('#include <project_vertex>', `
        vec4 c0 = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        float yaw = atan(-instanceMatrix[0].z, instanceMatrix[0].x);
        vec3 Cw = c0.xyz + vec3(0.0, uHc * s, 0.0);
        vec3 vd = normalize(cameraPosition - Cw + vec3(1e-4, 0.0, 1e-4));
        vec3 X = normalize(cross(vec3(0.0, 1.0, 0.0), vd)); vec3 Y = cross(vd, X);
        vec3 Pw = Cw + (X * position.x + Y * position.y) * uR2 * s;
        vRel = Pw - Cw; vCw = Cw; vYaw = yaw; vS = s;
        vec4 mvPosition = viewMatrix * vec4(Pw, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform sampler2D uCol; uniform sampler2D uNor; uniform float uN; uniform float uR2; uniform float uAut; uniform sampler2D uLM; uniform vec4 uLMp;
        varying vec3 vRel; varying vec3 vCw; varying float vYaw; varying float vS;
        vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
        vec3 dirOf(vec2 g) { vec2 q = (g + 0.5) / uN * 2.0 - 1.0; float x = (q.x + q.y) * 0.5, z = (q.x - q.y) * 0.5; return normalize(vec3(x, max(1.0 - abs(x) - abs(z), 0.0), z)); }
        vec4 iCol; vec3 iNor;
        void impostor() {
          vec3 vl = rotY(normalize(cameraPosition - vCw), -vYaw); vl.y = max(vl.y, 0.0);
          vl /= (abs(vl.x) + abs(vl.y) + abs(vl.z));
          vec2 g = (vec2(vl.x + vl.z, vl.x - vl.z) * 0.5 + 0.5) * uN - 0.5;
          vec2 g0 = floor(g), f = fract(g);
          vec3 rel = rotY(vRel, -vYaw) / vS;
          iCol = vec4(0.0); vec3 n = vec3(0.0);
          for (int k = 0; k < 4; k++) {
            vec2 o = vec2(float(k - (k / 2) * 2), float(k / 2));
            vec2 gk = clamp(g0 + o, 0.0, uN - 1.0);
            float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
            vec3 d = dirOf(gk), X = normalize(cross(vec3(0.0, 1.0, 0.0), d)), Y = cross(d, X);
            vec2 uv = clamp(vec2(dot(rel, X), dot(rel, Y)) / uR2 + 0.5, 0.002, 0.998);
            vec2 at = (gk + uv) / uN;
            iCol += texture2D(uCol, at) * w;
            n += (texture2D(uNor, at).rgb * 2.0 - 1.0) * w;
          }
          iNor = normalize(rotY(n, vYaw));
        }
        void main() {
          impostor();
          if (iCol.a < 0.5) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 cc = iCol.rgb / max(iCol.a, 0.001);
          float lum = dot(cc, vec3(0.3, 0.59, 0.11)), leaf = smoothstep(-0.035, 0.03, cc.g - cc.r);      // 올리브 잎(초록 ≥ 빨강)은 물들이고, 갈색 줄기(빨강 > 초록)는 둔다
          cc = mix(cc, vec3(lum * 1.6, lum * 1.2, lum * 0.3), leaf * uAut);      // 늦가을: 초록 잎만 노랗게
          diffuseColor.rgb *= cc;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize((viewMatrix * vec4(iNor, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vCw.xz * uLMp.x + 0.5).rgb * uLMp.y * 0.35;');
  };
  m.customProgramCacheKey = () => 'tree-impostor';
  return { m, U };
}

const loadTex = (url) => new Promise((res, rej) => new THREE.TextureLoader().load(url, res, undefined, rej));

/** 가까이용 줄기·가지(3D)의 재질: 받은 모델의 껍질 그림 + 바닥 빛 지도(가로등) */
function woodMaterial(src, LM) {
  const m = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null, color: 0xb0a898 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLM = LM.map; sh.uniforms.uLMp = LM.p;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vW;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uLM; uniform vec4 uLMp; varying vec2 vW;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vW * uLMp.x + 0.5).rgb * uLMp.y * 0.35;');
  };
  m.customProgramCacheKey = () => 'tree-wood';
  return m;
}

const NEAR_IN = 20, NEAR_OUT = 24;      // 이 안으로 들어오면 3D 줄기 + 잎 임포스터, 이 밖으로 나가면 전체 임포스터 (경계에서 깜빡이지 않게 4m 여유)
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

async function loadAtlas(base, name) {
  const [meta, col, nor] = await Promise.all([fetch(base + name + '.json').then((r) => r.json()), loadTex(base + name + '-color.p.png'), loadTex(base + name + '-normal.p.png')]);      // .p.png: 같은 RGBA 를 더 잘 압축해 다시 저장한 것 (바이트 단위로 같은 픽셀)
  col.colorSpace = THREE.SRGBColorSpace; col.anisotropy = 4;
  nor.colorSpace = THREE.NoColorSpace;
  for (const t of [col, nor]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; }
  return { meta, col, nor };
}

/**
 * 가까이서 나무가 화면을 따라 움직여 보이는 문제: 임포스터 판은 늘 카메라를 보고, 보는 각도마다 다른 사진으로 바뀌므로 가까이선 줄기가 미끄러지듯 돈다.
 * → 가까운 나무(20m 안)는 줄기·굵은 가지를 진짜 3D(약 2.6만 면, tools/tree-bake.html nearparts=wood)로 세워 땅에 고정하고, 잎만 따로 구운 임포스터(parts=leaves)를 씌운다.
 *   나무가 고정돼 보이는 가장 큰 단서는 줄기라서 줄기가 서 있으면 잎 덩어리가 조금 돌아도 사물로 보인다. 먼 나무는 전체 임포스터 그대로.
 */
export async function buildImpostorTrees(scene, spots, { base = 'assets/trees/jacaranda/', lm = NO_LM, aut = 0, scale = 0.4, seed = 1119 } = {}) {
  const LM = lm, SCALE = scale;
  const [full, leaves, near] = await Promise.all([loadAtlas(base, 'impostor'), loadAtlas(base, 'leaves'), new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'near.glb')]);
  if (typeof spots === 'function') spots = spots();      // 서면: 다 읽힌 뒤에 옛 나무를 숨기고 자리를 받는다 (예전 순서 그대로)
  if (!spots.length) return { trees: 0 };
  const n = spots.length;
  const F = impostorMaterial(full.col, full.nor, full.meta, LM, aut), L = impostorMaterial(leaves.col, leaves.nor, leaves.meta, LM, aut);
  const plane = new THREE.PlaneGeometry(1, 1);
  const farIm = new THREE.InstancedMesh(plane, F.m, n), leafIm = new THREE.InstancedMesh(plane, L.m, n);
  const wood = [];
  near.scene.traverse((o) => { if (o.isMesh) { const w = new THREE.InstancedMesh(o.geometry, woodMaterial(o.material, LM), n); w.castShadow = true; wood.push(w); } });
  const rand = rng(seed), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const mats = spots.map(([x, y, z]) => { const sc = SCALE * (0.85 + rand() * 0.3); return new THREE.Matrix4().compose(p.set(x, y, z), q.setFromAxisAngle(Y, rand() * Math.PI * 2), s.set(sc, sc, sc)); });
  const isNear = new Uint8Array(n);
  mats.forEach((M, i) => farIm.setMatrixAt(i, M));
  leafIm.count = 0; for (const w of wood) w.count = 0;      // 가까운 나무만 앞에서부터 채워 그 수만큼만 그린다 (크기 0 으로 숨겨도 그래픽카드는 모양을 다 계산한다)
  for (const m of [farIm, leafIm, ...wood]) { m.frustumCulled = false; m.name = 'trees-impostor'; scene.add(m); }
  const pos = spots.map(([x, , z]) => [x, z]);
  return {
    trees: n, uniforms: F.U, leafUniforms: L.U,
    get near() { return leafIm.count; },
    /** 매 장면: 카메라와 가까운 나무만 3D 줄기 + 잎 임포스터로 바꾼다 (바뀐 나무가 있을 때만 다시 채운다) */
    update(cam) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        const dx = pos[i][0] - cam.x, dz = pos[i][1] - cam.z, d2 = dx * dx + dz * dz;
        const want = isNear[i] ? d2 < NEAR_OUT * NEAR_OUT : d2 < NEAR_IN * NEAR_IN;
        if (want === !!isNear[i]) continue;
        isNear[i] = want ? 1 : 0; changed = true;
        farIm.setMatrixAt(i, want ? ZERO : mats[i]);
      }
      if (!changed) return;
      let k = 0;
      for (let i = 0; i < n; i++) if (isNear[i]) { leafIm.setMatrixAt(k, mats[i]); for (const w of wood) w.setMatrixAt(k, mats[i]); k++; }
      leafIm.count = k; for (const w of wood) w.count = k;
      for (const m of [farIm, leafIm, ...wood]) m.instanceMatrix.needsUpdate = true;
    },
  };
}
