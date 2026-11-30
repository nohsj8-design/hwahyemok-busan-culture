import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';      // 모델 모양 자료는 손실 없이 압축해 두었다 (tools/glb-pack-node.mjs)
import { QUALITY, slim } from '../../quality.js';
import { ENV, ENV_K, SPOTS, SPOT_ALL, SPOT_GLSL } from './reflect.js';
import { env, rng, deg, faceCenter } from '../../util.js';
import { ROADS, R } from './geo.js';

/**
 * 3D 건물과 소품. assets/buildings, assets/landmarks 의 .glb (경량화한 모델).
 * - 가까운 건물은 모델 그대로, 먼 건물은 모델을 네 방향과 위에서 찍은 그림을 입힌 상자로 그린다.
 * - 밤에는 그림 속 창 부분만 빛나게 한다 (모델마다 창을 고르는 기준이 다르다).
 * 맵에 원래 있던 도형 건물·벤치·가로등·역 출구는 지우지 않고 숨기기만 한다.
 */

const BASE = new URL('../../../assets/', import.meta.url).href;
const glow = { value: 0 };
let renderer = null;
const autos = [], cores = [];
const farList = [];      // 늘 상자로만 그리는 먼 건물 (js/skyline.js 가 파노라마를 찍을 때 3D 모델로 잠깐 바꿔 찍는다)

/* 모델별 설정. glow: [방식, 기준 시작, 기준 끝, 세기, 호박색 섞는 정도]
 *   방식 0 = 따뜻한 색(불 켜진 창) · 1 = 밝은 부분 · 2 = 어둡고 무채색인 부분(유리)
 * core: 창살만 있는 건물 안에 넣는 빛 상자 [색, 세기] */
const SPEC = {
  'buildings/01': { glow: [0, 1, 2, 0, 0], core: [0xffd9a0, 0.5], frontOnly: true },
  'buildings/02': { glow: [0, 0.1, 0.3, 1.0, 0.15] },
  'buildings/03': { glow: [0, 0.08, 0.25, 1.1, 0.2] },
  'buildings/04': { glow: [0, 0.07, 0.2, 1.0, 0.3] },
  'buildings/05': { glow: [0, 0.3, 0.5, 0.9, 0.2] },
  'buildings/06': { glow: [0, 0.06, 0.18, 1.0, 0.35] },
  'buildings/07': { glow: [1, 0.3, 0.6, 0.55, 0.75] },
  'buildings/08': { glow: [1, 0.35, 0.65, 0.5, 0.75] },
  'buildings/09': { glow: [0, 0.2, 0.4, 1.0, 0.2] },
  'buildings/10': { glow: [0, 1, 2, 0, 0], core: [0xdfe9f2, 0.3] },
  'landmarks/01': { glow: [0, 1, 2, 0, 0] },
  'landmarks/02': { glow: [1, 0.2, 0.45, 0.45, 0.85] },
  'landmarks/03': { glow: [1, 0.4, 0.7, 0.3, 0.8] },
  'landmarks/04': { glow: [1, 0.5, 0.8, 1.6, 0.6] },
  'landmarks/05': { glow: [0, 1, 2, 0, 0] },
  'landmarks/06': { glow: [0, 1, 2, 0, 0] },
};
const AMBER = new THREE.Color(0xffc98a);

function glowify(material, spec) {
  const [mode, t0, t1, k, mixK] = spec.glow;
  const U = { uGlow: glow, uT: { value: new THREE.Vector2(t0, t1) }, uMode: { value: mode }, uK: { value: k }, uMix: { value: mixK }, uTint: { value: AMBER } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float uGlow; uniform vec2 uT; uniform float uMode; uniform float uK; uniform float uMix; uniform vec3 uTint;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_MAP
        {
          vec3 gc = sampledDiffuseColor.rgb;
          float gl = dot(gc, vec3(0.3, 0.6, 0.1));
          float gm = uMode < 0.5 ? smoothstep(uT.x, uT.y, gc.r - gc.b) * smoothstep(0.06, 0.2, gl)
            : uMode < 1.5 ? smoothstep(uT.x, uT.y, gl)
            : 1.0 - smoothstep(uT.x, uT.y, abs(gc.r - gc.b) * 4.0 + gl);
          totalEmissiveRadiance += mix(gc, uTint * (0.3 + gl), uMix) * gm * uGlow * uK;
        }
        #endif`);
  };
  material.customProgramCacheKey = () => 'model-glow';
  return material;
}

/* ---------- 광장을 둘러싼 앞줄 건물의 벽: 외벽 사진 ----------
 * 모델의 모양(단, 기단, 옥상)은 그대로 두고, 세로로 선 면의 그림만 밤 외벽 사진(assets/facades/NN.jpg)으로 바꾼다.
 * 사진은 건물 크기와 상관없이 실제 크기(미터)로 되풀이된다. 가까운 모델과 먼 상자가 같은 자리에 같은 창을 그린다.
 * 원본 사진은 디자인 에셋의 '창문' 폴더 (이름순으로 0번부터 센 번호). 주소에 ?facade=off 를 붙이면 끄고 예전 모습으로 본다.
 * 모델별 [사진 번호, 사진 한 장이 덮는 크기(m), 창으로 볼 따뜻한 색의 기준 시작, 끝] */
const FACADE_ON = new URLSearchParams(location.search).get('facade') !== 'off';
/* 창 그리기 방식: 기본은 외벽 사진(photo). 주소 ?win=grid 를 붙이면 코드로 그린 창을 본다 (시험해 보고 버렸다, 사진이 더 좋다는 판단) */
const WIN_MODE = new URLSearchParams(location.search).get('win');
const FACADES = {
  '02': ['21', 21, 0.06, 0.2], '03': ['08', 21, 0.06, 0.2], '04': ['12', 30, 0.06, 0.2], '05': ['04', 25, 0.16, 0.36], '06': ['20', 21, 0.06, 0.2],
  '07': ['01', 24, 0.06, 0.2], '08': ['03', 25, 0.06, 0.2], '09': ['07', 21, 0.08, 0.24], '10': ['00', 28, 0.06, 0.2],
};
const FACADE_ALT = ['16', 18, 0.16, 0.36];      // 창살만 있는 1번 타워 자리에는 5번 모델에 이 사진을 입혀 세운다 (1번은 멀리서 밋밋한 판으로 보였다)
const facadeTex = new Map();
function facadeTexture(id) {
  if (!facadeTex.has(id)) {
    const tex = new THREE.TextureLoader().load(BASE + 'facades/' + id + '.jpg');
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    facadeTex.set(id, tex);
  }
  return facadeTex.get(id);
}
/** base: 가까운 모델용(모델 그림)이나 먼 상자용(찍어 둔 그림) 재질. 그 그림에서 벽인 곳만 사진으로 바꾼다 */
function facadeMaterial(M, base, scale, [id, tile, t0, t1]) {
  const m = glowify(base, { glow: [0, t0, t1, 0.95, 0.12] });   // 불 켜진 창만 빛나게
  const glowHook = m.onBeforeCompile;
  const U = { uFacade: { value: facadeTexture(id) }, uFs: { value: scale.clone() }, uFo: { value: M.box.min.clone() }, uTile: { value: tile }, uSz: { value: M.size.clone().multiply(scale) }, uWin: { value: WIN_MODE === 'grid' ? 1 : 0 }, uEnv: ENV, uEnvK: ENV_K, uSpots: SPOTS, uSpotAll: SPOT_ALL };
  m.onBeforeCompile = (sh) => {
    glowHook(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'uniform vec3 uFs; uniform vec3 uFo; varying vec3 vFp; varying vec3 vFn; varying vec3 vWX; varying vec3 vWZ; varying vec2 vWp;\nvoid main() {\n  #ifdef USE_INSTANCING\n  vWp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;\n  #else\n  vWp = (modelMatrix * vec4(position, 1.0)).xz;\n  #endif\n  vFp = (position - uFo) * uFs; vFn = normal; vWX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vWZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', SPOT_GLSL + 'varying vec2 vWp; uniform sampler2D uFacade; uniform float uTile; uniform vec3 uSz; uniform float uWin; uniform samplerCube uEnv; uniform float uEnvK; varying vec3 vFp; varying vec3 vFn; varying vec3 vWX; varying vec3 vWZ;\nvoid main() {\n  float fGlass = 0.0; vec3 fWallN = vec3(0.0, 0.0, 1.0);')
      // 유리창에 비치는 도시 (js/reflect.js 가 찍어 둔 주변). 벽의 평평한 방향으로 비춰 울퉁불퉁한 모델 겉면에서도 반듯하게 비친다
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fSpot = reflSpot(vWp);      // 반사는 정한 몇 자리에만 (js/reflect.js SPOTS)
        if (fGlass * fSpot > 0.001 && uEnvK > 0.0) {
          vec3 vd = normalize(vViewPosition);
          vec3 rv = inverseTransformDirection(reflect(-vd, fWallN), viewMatrix);
          float fres = 0.18 + 0.82 * pow(1.0 - clamp(dot(fWallN, vd), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += textureCube(uEnv, rv).rgb * fGlass * fSpot * fres * uEnvK * 1.6;      // 밤 도시는 어두워서 이 정도는 돼야 유리로 읽힌다 (3배까지 봐도 어색하지 않았다)
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
        {
          vec3 fa = abs(normalize(vFn));
          if (fa.y < 0.6 && sampledDiffuseColor.a > 0.5) {      // 먼 상자의 그림에서 건물이 없는 빈 곳(투명)은 그대로 둔다
            // 어느 벽인지는 면의 방향이 아니라 건물 안에서의 자리로 정한다 (모델 겉면이 울퉁불퉁해서 방향으로 고르면 사진이 찢어진다)
            vec3 fr = abs(vFp - 0.5 * uSz) / uSz;
            vec2 wp = (fr.x > fr.z ? vFp.zy : vFp.xy);
            vec2 fuv = wp / uTile;
            if (uWin > 0.5) {
              // 창을 코드로 그린다 (사진을 확대하지 않아 어느 거리에서도 선명하다). 3.0m 칸마다 창 하나, 일부는 불이 켜진다
              vec2 cell = vec2(3.0, 3.2);
              vec2 cid = floor(wp / cell);
              vec2 q = wp - (cid + 0.5) * cell;
              vec2 d = abs(q) - vec2(0.75, 0.9);
              float inWin = step(max(d.x, d.y), 0.0);
              float hs = fract(sin(dot(cid, vec2(127.1, 311.7))) * 43758.5);
              float lit = step(0.55, hs);
              vec3 wall = texture2D(uFacade, fuv, 3.0).rgb * 0.5 + vec3(0.16);      // 사진은 흐리게 써서 벽의 색만 남긴다
              vec3 glass = mix(vec3(0.08, 0.1, 0.13), vec3(1.0, 0.76, 0.46), lit);
              sampledDiffuseColor = vec4(mix(wall, glass, inWin), 1.0);
            } else {
              sampledDiffuseColor = texture2D(uFacade, fuv);
            }
            diffuseColor.rgb = sampledDiffuseColor.rgb;
            // 유리로 볼 곳: 어둡고 따뜻하지 않은 점 (불 꺼진 창). 벽의 방향은 건물 안에서의 자리로 정한다
            vec3 gc2 = sampledDiffuseColor.rgb; float gl2 = dot(gc2, vec3(0.3, 0.6, 0.1));
            fGlass = (1.0 - smoothstep(0.05, 0.32, gl2)) * (1.0 - smoothstep(0.04, 0.16, gc2.r - gc2.b));
            fWallN = fr.x > fr.z ? vWX * sign(vFp.x - 0.5 * uSz.x) : vWZ * sign(vFp.z - 0.5 * uSz.z);
          }
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'model-facade';
  return m;
}

/* ---------- 미리 구운 하늘빛·그늘 ----------
 * tools/bake-light.html 이 모델마다 하늘이 얼마나 보이는지를 그림(assets/<모델>.light.png)으로 구워 둔다.
 * 그 그림을 색에 곱하면 창 안쪽·발코니 밑·계단식 턱이 원본 렌더처럼 자연스럽게 어두워진다. 실행할 때 계산은 그림 한 번 읽기뿐.
 * 주소에 ?bake=off 를 붙이면 끄고 예전 모습으로 본다. */
const BAKE_ON = new URLSearchParams(location.search).get('bake') !== 'off';
const BAKED = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((n) => 'buildings/' + n));
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;
/* 회색 그림이라 빨강 한 채널만 그래픽카드에 올린다 (2K 한 장이 약 22MB → 6MB) */
function redTexture(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, r = new Uint8Array(c.width * c.height);
  for (let i = 0; i < r.length; i++) r[i] = d[i * 4];
  const t = new THREE.DataTexture(r, c.width, c.height, THREE.RedFormat, THREE.UnsignedByteType);
  t.flipY = false;      // 줄 순서 그대로: 그림 맨 위가 v=0 (glTF 그림 좌표와 같다)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.needsUpdate = true;
  if (img.close) img.close();
  return t;
}
function lightTexture(key) {
  if (!BAKE_ON || !BAKED.has(key)) return Promise.resolve(null);
  // .light.g.png: 같은 그늘 값을 한 채널(회색) PNG 로 다시 저장한 것. 빨강 값이 원본과 픽셀 단위로 같고 용량은 약 절반
  return new THREE.ImageLoader().loadAsync(BASE + key + '.light.g.png').then(redTexture).catch(() => null);
}
function withLight(material, tex) {
  if (!tex) return material;
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uLight = { value: tex };
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform sampler2D uLight;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  #ifdef USE_MAP\n  diffuseColor.rgb *= texture2D(uLight, vMapUv).r;\n  #endif');
  };
  material.customProgramCacheKey = () => prevKey.call(material) + '-lit';
  return material;
}

/* ---------- 읽어 오기 ---------- */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
function load(key) {
  if (!cache.has(key)) {
    cache.set(key, Promise.all([loader.loadAsync(BASE + key + '.glb'), lightTexture(key)]).then(([gltf, light]) => {
      let near = null, far = null;
      gltf.scene.traverse((o) => { if (o.isMesh) { if (o.name === 'far') far = o; else near = o; } });
      for (const geo of [near.geometry, far.geometry]) {
        const nr = geo.attributes.normal.array;       // 길이 0 법선은 블룸에서 검은 얼룩이 된다
        for (let i = 0; i < nr.length; i += 3) if (!(Math.abs(nr[i]) + Math.abs(nr[i + 1]) + Math.abs(nr[i + 2]) > 1e-6)) nr[i + 1] = 1;
      }
      const spec = SPEC[key] || { glow: [0, 1, 2, 0, 0] }, src = slim(near.material);      // 성능이 낮은 기기에서는 그림을 줄인다 (js/quality.js)
      if (src.map) src.map.anisotropy = 4;
      const material = withLight(glowify(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalness: 0, roughness: 1 }), spec), light);
      near.geometry.computeBoundingBox();
      const box = near.geometry.boundingBox.clone(), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
      const M = { key, spec, near: near.geometry, far: far.geometry, material, map: src.map, light, box, size, center, impostor: null, coreMat: null };
      if (spec.core) {
        M.coreMat = new THREE.MeshLambertMaterial({ color: 0x1a1b1f, emissive: spec.core[0], emissiveIntensity: 0 });
        cores.push({ m: M.coreMat, k: spec.core[1] });
      }
      return M;
    }));
  }
  return cache.get(key);
}

/** 모델을 앞뒤좌우와 위에서 찍어 상자 여섯 면에 입힌다 (먼 건물용, 면 12개) */
function impostor(M) {
  if (M.impostor) return M.impostor;
  const { size, center } = M, scene = new THREE.Scene();
  // 찍을 때 면의 방향에 따라 명암을 살짝 넣는다 (위를 보는 턱은 밝게, 아래를 보는 처마는 어둡게). 예전엔 조명 없이 찍어 상자가 납작해 보였다
  scene.add(new THREE.Mesh(M.near, new THREE.ShaderMaterial({
    uniforms: { map: { value: M.map }, uLight: { value: M.light || WHITE }, L: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform sampler2D uLight; uniform vec3 L; varying vec2 vUv; varying vec3 vN; void main(){ vec4 c = texture2D(map, vUv); float k = 0.84 + 0.3 * max(dot(normalize(vN), L), 0.0); gl_FragColor = vec4(c.rgb * k * texture2D(uLight, vUv).r, 1.0); }',      // 구운 그늘도 함께 찍는다
  })));
  if (M.spec.core) { const c = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.9, size.y * 0.96, size.z * 0.9), new THREE.MeshBasicMaterial({ color: M.spec.core[0] })); c.position.copy(center); scene.add(c); }
  /* 다섯 장면(옆 둘, 앞뒤, 위)을 그림 한 장에 나란히 찍는다. 상자 하나를 한 번에 그릴 수 있다 (예전엔 면마다 따로 여섯 번).
   * 칸 사이에는 배경색 여백을 두어 멀리서 줄어든 그림에서도 옆 칸이 번져 들어오지 않게 한다. */
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), tall = size.y > size.x * 1.4;
  const pw = QUALITY.atlas, ph = tall ? pw * 2 : pw, tp = 256, G = 12;
  const AW = 4 * (pw + 2 * G) + tp + 2 * G, AH = ph + 2 * G;
  const rt = new THREE.WebGLRenderTarget(AW, AH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rt.texture.anisotropy = 4;
  const prev = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
  renderer.setClearColor(0x30333a, 0);      // 빈 곳은 투명으로 남긴다 (화면에는 이 배경색으로 보이고, 외벽 사진을 입힐 때 건물이 있는 곳을 가려내는 데 쓴다)
  renderer.setRenderTarget(rt); renderer.clear();
  rt.scissorTest = true;
  const shot = (i, dir, up, w, h, depth, tw, th) => {
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.01, depth + 2);
    cam.up.copy(up); cam.position.copy(center).addScaledVector(dir, depth / 2 + 1); cam.lookAt(center);
    const x = G + i * (pw + 2 * G);
    rt.viewport.set(x, G, tw, th); rt.scissor.set(x, G, tw, th);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    return [x / AW, G / AH, tw / AW, th / AH];      // 이 장면이 그림에서 차지하는 자리
  };
  const sx0 = shot(0, X, Y, size.z, size.y, size.x, pw, ph), sx1 = shot(1, X.clone().negate(), Y, size.z, size.y, size.x, pw, ph);
  const sz0 = shot(2, Z, Y, size.x, size.y, size.z, pw, ph), sz1 = shot(3, Z.clone().negate(), Y, size.x, size.y, size.z, pw, ph);
  const top = shot(4, Y, Z.clone().negate(), size.x, size.z, size.y, tp, tp);
  rt.scissorTest = false; rt.viewport.set(0, 0, AW, AH); rt.scissor.set(0, 0, AW, AH);
  renderer.setRenderTarget(prev); renderer.setClearColor(col, al);
  const geo = new THREE.BoxGeometry(size.x, size.y, size.z).translate(center.x, center.y, center.z), uv = geo.attributes.uv;
  [sx0, sx1, top, top, sz0, sz1].forEach((r, f) => { for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, r[0] + uv.getX(i) * r[2], r[1] + uv.getY(i) * r[3]); });
  // 창이 많은 면이 뒤쪽에 있는 모델은 SPEC 에 back: true 로 적어 둔다 (예전엔 접속할 때마다 그림을 읽어 쟀다. 지금 열 종류는 모두 앞면이 낫다)
  M.impostor = { geo, mat: glowify(new THREE.MeshLambertMaterial({ map: rt.texture }), M.spec), backBetter: !!M.spec.back };
  return M.impostor;
}

/* 늘 멀리 있는 건물은 같은 종류끼리 묶어 한 번에 그린다 */
let root = null;
function addToBatch(M, im, inner) {
  inner.updateWorldMatrix(true, false);
  let b = M.batch;
  if (!b || b.count >= b.instanceMatrix.count) {
    b = M.batch = new THREE.InstancedMesh(im.geo, im.mat, 40);
    b.count = 0; b.frustumCulled = false; b.userData.farBatch = true;
    root.add(b);
  }
  b.setMatrixAt(b.count++, inner.matrixWorld);
  b.instanceMatrix.needsUpdate = true;
  farList.push({ M, inner, batch: b });
}

/** 먼 건물 목록 (js/skyline.js 용): 늘 상자인 것(farList)과, 거리에 따라 바뀌는 건물(autos 중 건물) */
export function skylineParts() {
  return { farList, autos: autos.filter((a) => a.building) };
}

/**
 * 모델 하나를 세운다. 돌려주는 묶음의 원점은 모델 바닥 한가운데.
 * o: { height } 높이에 맞춰 고르게 키움 · { width } 폭에 맞춤 · { fit: {w,h,d} } 자리에 맞춤(바닥은 정확히, 높이는 비례가 크게 깨지지 않는 선에서)
 *    lod: 'near'(항상 모델) | 'far'(항상 가벼운 것) | 'auto'(nearDist 안에서만 모델), box: true 면 가벼운 것을 그림 입힌 상자로
 */
export function place(parent, key, o = {}) {
  const g = new THREE.Group();
  parent.add(g);
  load(key).then((M) => {
    const { size, center } = M, inner = new THREE.Group();
    let sx, sy, sz;
    if (o.fit) {
      sx = o.fit.w / size.x; sz = o.fit.d / size.z;
      const avg = (sx + sz) / 2;
      sy = Math.max(avg * 0.8, Math.min(avg * 1.35, o.fit.h / size.y));
    } else sx = sy = sz = o.height ? o.height / size.y : o.long ? o.long / Math.max(size.x, size.z) : o.width ? o.width / size.x : 1;
    inner.scale.set(sx, sy, sz);
    inner.position.set(-center.x * sx, -M.box.min.y * sy, -center.z * sz);
    // long: 긴 쪽 길이를 맞추고, 그 긴 쪽이 along('x' 또는 'z') 방향을 보게 돌린다 (모델마다 긴 쪽이 다르다)
    const turn = new THREE.Group();
    if (o.long && (size.z > size.x) !== (o.along === 'z')) turn.rotation.y = Math.PI / 2;
    if (o.faceBest && impostor(M).backBetter) turn.rotation.y += Math.PI;      // 창이 더 많은 면이 앞(광장 쪽)을 보게 한다
    turn.add(inner);
    g.add(turn);
    g.userData.height = size.y * sy;
    g.userData.model = key;
    const lod = o.lod || 'near';
    let nearMesh = null, farMesh = null;
    if (lod !== 'far') {
      nearMesh = new THREE.Mesh(M.near, o.facade ? withLight(facadeMaterial(M, new THREE.MeshStandardMaterial({ map: M.map, metalness: 0, roughness: 1 }), inner.scale, o.facade), M.light) : M.material);
      nearMesh.castShadow = !!o.cast; nearMesh.receiveShadow = true;
      inner.add(nearMesh);
      if (M.coreMat) { const c = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.9, size.y * 0.96, size.z * 0.9), M.coreMat); c.position.copy(center); nearMesh.add(c); }
    }
    if (lod !== 'near') {
      if (o.box && lod === 'far' && root) addToBatch(M, impostor(M), inner);
      else {
        if (o.box) { const im = impostor(M); farMesh = new THREE.Mesh(im.geo, o.facade ? facadeMaterial(M, new THREE.MeshLambertMaterial({ map: im.mat.map }), inner.scale, o.facade) : im.mat); } else farMesh = new THREE.Mesh(M.far, M.material);
        inner.add(farMesh);
      }
    }
    if (lod === 'auto') { nearMesh.visible = false; g.updateWorldMatrix(true, false); autos.push({ nearMesh, farMesh, pos: new THREE.Vector3().setFromMatrixPosition(g.matrixWorld), d2: (o.nearDist || 80) ** 2, building: key.startsWith('buildings/'), pano: false }); }
    if (o.onReady) o.onReady(g, M);
  });
  return g;
}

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
  renderer = webglRenderer; root = scene;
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

/** 매 프레임: 밤 빛 세기와 가까운 건물 고르기 */
export function updateModels(camPos) {
  glow.value = env.night;
  for (const c of cores) c.m.emissiveIntensity = 0.05 + env.night * c.k;
  for (const a of autos) { if (a.pano) continue; const near = a.pos.distanceToSquared(camPos) < a.d2; a.nearMesh.visible = near; a.farMesh.visible = !near; }      // pano: 파노라마가 대신 그리는 건물 (js/skyline.js)
}
