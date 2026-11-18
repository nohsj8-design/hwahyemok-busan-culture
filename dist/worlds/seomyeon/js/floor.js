import * as THREE from 'three';
import { mat, rng } from './util.js?v=f9367074cdac';
import { R } from './data.js?v=f9367074cdac';
import { ENV, ENV_K, SPOTS, SPOT_ALL, SPOT_GLSL } from './reflect.js?v=f9367074cdac';

/**
 * 바닥 질감. 광장·인도에는 돌 포장 무늬를, 찻길에는 아스팔트의 거친 결을 얹는다.
 * 그림 자료 없이 코드로 그린 무늬를 원래 바닥색에 곱하는 방식이라, 색 띠·별 모양 길 같은 기존 바닥 그림은 그대로 남는다.
 * world.js 는 고치지 않았다 (바닥 재질을 찾아서 무늬만 얹는다). 주소에 ?floor=off 를 붙이면 끄고 예전 모습으로 본다.
 */

const ON = new URLSearchParams(location.search).get('floor') !== 'off';
const WET = new URLSearchParams(location.search).get('wet') !== 'off';      // 젖은 바닥 반사 (?wet=off 로 끈다)

/* 가로등 빛을 바닥에서 직접 계산 (시험, ?lamps=baked 일 때만 main.js 가 가로등 점조명을 끄고 여기에 넘긴다).
 * 점조명은 화면의 모든 점에서 계산돼 저사양에서 무겁다. 가로등 빛이 가장 많이 닿는 바닥만 같은 공식(three.js 점조명의
 * 거리 감쇠·끝 거리)으로 계산하면 바닥은 그대로 보이고, 사람·소품만 가로등 빛을 덜 받는다. */
const LAMP_N = 5;
const LAMP = { on: { value: 0 }, pos: { value: Array.from({ length: LAMP_N }, () => new THREE.Vector3(0, -999, 0)) }, col: { value: new THREE.Vector3() }, dec: { value: new THREE.Vector2(1.7, 48) } };
export function bakeLamps(lights) {
  const list = lights.slice(0, LAMP_N);
  list.forEach((L, i) => { L.updateWorldMatrix(true, false); L.getWorldPosition(LAMP.pos.value[i]); });
  const L0 = list[0];
  LAMP.dec.value.set(L0.decay, L0.distance);
  // 밝기는 world.js 가 시간에 따라 바꾸므로 그릴 때마다 읽는다
  LAMP.col = { get value() { return new THREE.Vector3(L0.color.r, L0.color.g, L0.color.b).multiplyScalar(L0.intensity); } };
  LAMP.on.value = 1;
  for (const L of list) L.visible = false;
}

/* 바닥 빛 지도 (js/nightlight.js 가 채운다). 가로등·가게·전광판의 빛을 시작할 때 한 번 계산해 둔 그림을 월드 x,z 로 읽는다.
 * k 가 0 이면 쓰지 않는다. amb 는 하늘빛(반구광)이 바닥에 닿는 양의 배율 */
const LM_EMPTY = new THREE.DataTexture(new Uint8Array(4), 1, 1); LM_EMPTY.needsUpdate = true;      // 비어 있으면 셰이더 검사에서 오류가 나서 검은 한 점을 넣어 둔다
export const LM = { map: { value: LM_EMPTY }, p: { value: new THREE.Vector4(1 / 224, 0, 1, 0) } };      // p: (1/한 변 길이, 세기 k, amb, -)

function texOf(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;      // 색이 아니라 밝기 배율이라 색 공간 변환을 하지 않는다 (회색 128 = 그대로)
}
function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; }
const gray = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

/** 엇갈려 깐 판석. 한 장이 가로 8장 × 세로 16줄 */
function pavers(rand) {
  const S = 1024, [c, g] = canvas(S), bw = S / 8, bh = S / 16;
  g.fillStyle = gray(98); g.fillRect(0, 0, S, S);      // 줄눈
  for (let r = 0; r < 16; r++) for (let k = -1; k < 8; k++) {
    const x = k * bw + (r % 2 ? bw / 2 : 0), y = r * bh, v = 128 + Math.round((rand() - 0.5) * 30);
    g.fillStyle = gray(v); g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    g.fillStyle = gray(255, 0.07); g.fillRect(x + 1.5, y + 1.5, bw - 3, 2);      // 윗모서리에 살짝 빛
    g.fillStyle = gray(0, 0.08); g.fillRect(x + 1.5, y + bh - 3.5, bw - 3, 2);
  }
  for (let i = 0; i < 26000; i++) { g.fillStyle = gray(rand() < 0.5 ? 0 : 255, 0.025 + rand() * 0.035); g.fillRect(rand() * S, rand() * S, 1 + rand() * 1.6, 1 + rand() * 1.6); }      // 돌 알갱이
  return texOf(c);
}
/** 아스팔트의 거친 결 */
function grain(rand) {
  const S = 512, [c, g] = canvas(S);
  g.fillStyle = gray(128); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 30000; i++) { g.fillStyle = gray(rand() < 0.45 ? 255 : 0, 0.03 + rand() * 0.06); g.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2); }
  return texOf(c);
}
/** 넓게 번지는 얼룩 (같은 무늬가 되풀이되어 보이지 않게 크게 한 번 더 흔든다) */
function blotches(rand) {
  const S = 256, [c, g] = canvas(S);
  g.fillStyle = gray(128); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const x = rand() * S, y = rand() * S, r = 20 + rand() * 60, v = rand() < 0.5 ? 0 : 255;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {      // 가장자리에서 끊기지 않게 이어 그린다
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, gray(v, 0.1)); gr.addColorStop(1, gray(v, 0));
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  return texOf(c);
}

/** 재질의 색에 무늬를 곱한다. tile: 무늬 한 장이 덮는 크기(m), k: 무늬의 세기, wet: 젖은 바닥 반사의 세기 (0 이면 없음) */
function overlay(material, det, big, tile, k, wet = 0, blur = 1.5) {
  const U = { uDet: { value: det }, uBig: { value: big }, uFl: { value: new THREE.Vector3(1 / tile, 1 / 67, k) }, uFlT: { value: new THREE.Vector2(1 / tile, 1 / tile) }, uWet: { value: WET ? wet : 0 }, uBlur: { value: blur }, uEnv: ENV, uEnvK: ENV_K, uSpots: SPOTS, uSpotAll: SPOT_ALL };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, U, { uLampOn: LAMP.on, uLampP: LAMP.pos, uLampD: LAMP.dec, uLM: LM.map, uLMp: LM.p });
    Object.defineProperty(sh.uniforms, 'uLampC', { get: () => LAMP.col, enumerable: true });
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec2 vFloor;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform sampler2D uDet; uniform sampler2D uBig; uniform vec3 uFl; uniform vec2 uFlT; uniform float uWet; uniform float uBlur; uniform samplerCube uEnv; uniform float uEnvK; varying vec2 vFloor;
${SPOT_GLSL}uniform float uLampOn; uniform vec3 uLampP[${LAMP_N}]; uniform vec3 uLampC; uniform vec2 uLampD; uniform sampler2D uLM; uniform vec4 uLMp;
void main() {
  float fWet = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fBig = texture2D(uBig, vFloor * uFl.y).r;
        diffuseColor.rgb *= mix(1.0, texture2D(uDet, vFloor * uFlT, 0.4).r * 2.0, uFl.z) * (0.9 + 0.2 * fBig);      // 0.4: 멀리서는 조금 흐린 밉맵을 읽어 가는 줄눈이 점박이로 깨지지 않게 (가까이는 그대로)
        // 젖은 곳: 넓은 얼룩의 어두운 쪽이 물웅덩이. 젖은 곳은 바닥색이 조금 어두워진다 (실제 젖은 돌처럼)
        fWet = uWet * (0.55 + 0.45 * smoothstep(0.52, 0.38, fBig));
        diffuseColor.rgb *= 1.0 - 0.42 * fWet;`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n        reflectedLight.indirectDiffuse *= uLMp.z;')      // 하늘빛이 바닥에 닿는 양 (빛 지도를 쓸 때 줄인다)
      // 젖은 바닥에 비치는 도시: 바닥(위쪽 방향) 기준으로 반사해 주변 사진(js/reflect.js)을 흐리게 읽는다. 낮게 볼수록 강해진다
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uLMp.y > 0.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLM, vFloor * uLMp.x + 0.5).rgb * uLMp.y;      // 바닥 빛 지도
        if (uLampOn > 0.5) {      // 가로등 빛 (three.js 점조명과 같은 감쇠: 1/d^decay, 끝 거리에서 부드럽게 0)
          vec3 wp = vec3(vFloor.x, 0.3, vFloor.y); float lsum = 0.0;
          for (int i = 0; i < ${LAMP_N}; i++) {
            vec3 Lv = uLampP[i] - wp; float d = length(Lv);
            float fall = 1.0 / max(pow(d, uLampD.x), 0.01); float cut = clamp(1.0 - pow(d / uLampD.y, 4.0), 0.0, 1.0);
            lsum += max(Lv.y / d, 0.0) * fall * cut * cut;
          }
          totalEmissiveRadiance += diffuseColor.rgb * uLampC * lsum * 0.3183099;
        }
        float fSpot = reflSpot(vFloor);      // 반사는 정한 몇 자리에만 (js/reflect.js SPOTS)
        if (fWet * fSpot > 0.001 && uEnvK > 0.0) {
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec2 jit = (texture2D(uDet, vFloor * uFlT * 0.5, 2.0).rg - 0.5) * 0.03;      // 돌 결에 따라 살짝 일렁인다 (가는 결은 쓰지 않는다: 움직일 때 반짝이며 자글거린다)
          vec3 nW = normalize(upV + vec3(jit.x, 0.0, jit.y));
          vec3 vd = normalize(vViewPosition);
          vec3 rv = inverseTransformDirection(reflect(-vd, nW), viewMatrix);
          rv.y = abs(rv.y);
          float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(nW, vd), 0.0, 1.0), 5.0);
          totalEmissiveRadiance += textureCubeLodEXT(uEnv, rv, uBlur).rgb * (0.25 + fres) * fWet * fSpot * uEnvK * 1.8;
        }`);
  };
  material.customProgramCacheKey = () => 'floor-' + tile + '-' + k + '-' + wet;
  material.needsUpdate = true;
  return U;
}

/** 바닥 재질별 무늬 입력 (js/photos.js 가 사진 무늬로 바꿔 끼운다): plaza 광장, walkRing 광장 둘레 인도, walkStreet 거리 인도 */
export const FLOOR = {};
export function applyFloor(scene) {
  if (!ON) return;
  const rand = rng(20261115), stone = pavers(rand), rough = grain(rand), big = blotches(rand);
  // 광장 바닥: 반지름이 광장과 같은 둥근 판을 찾는다
  scene.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry' && o.geometry.parameters.radius === R.plaza && o.material.map) FLOOR.plaza = overlay(o.material, stone, big, 4.8, 0.85, 1.0, 3.5);      // 돌바닥은 반사가 흐리다
  });
  FLOOR.walkRing = overlay(mat(0xbdb8ad), stone, big, 2.4, 0.8, 0.8, 3.5);      // 광장 둘레 바깥 인도 (작은 보도블록)
  FLOOR.walkStreet = overlay(mat(0xc4beb1), stone, big, 2.4, 0.8, 0.8, 3.5);      // 다섯 갈래 거리의 인도
  overlay(mat(0x2b2e36), rough, big, 3.2, 0.7, 1.0);      // 찻길 (젖은 아스팔트가 가장 잘 비친다)
  overlay(mat(0x33363f), rough, big, 3.2, 0.7, 1.0);      // 전차 길
  FLOOR.lawn = overlay(mat(0x8fb651), rough, big, 1.6, 1.0);      // 잔디 (풀의 결과 얼룩)
}
