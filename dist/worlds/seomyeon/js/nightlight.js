import * as THREE from 'three';
import { env } from './util.js?v=8e1289266ede';
import { TOD } from './world.js?v=8e1289266ede';
import { LM } from './floor.js?v=8e1289266ede';

/**
 * 밤 조명 2판 (기본. 주소에 ?night=v1 을 붙이면 예전 밤).
 *
 * 문제: 예전 밤은 하늘빛(반구광) 1.9 가 바닥 전체를 고르게 비춰서, 광장 바닥이 낮의 콘크리트처럼 밝고 평평했다.
 *       빛이 어디서 오는지(가로등·가게·전광판)가 바닥에 보이지 않았다.
 * 방법 (게임에서 쓰는 '라이트맵 굽기'):
 *   1) 하늘빛을 줄인다. 바닥은 더 많이 줄이고, 사람·소품에는 '밝은 바닥에서 튀어 오르는 따뜻한 빛'을 반구광의 아래쪽 색으로 준다.
 *   2) 가로등·가게 앞·전광판·포장마차 전구의 빛을 시작할 때 한 번 계산해 바닥 빛 지도(512×512, 반 m 한 칸)에 굽는다.
 *      바닥 셰이더(js/floor.js)가 월드 x,z 로 읽어 더한다. 실행 중 비용은 그림 한 번 읽기.
 *   3) 광장의 숨은 점조명 5개를 끈다 (빛 지도가 대신한다). 모든 재질이 점조명을 하나씩 계산하던 비용이 빠진다.
 *   4) 공기감: 안개를 조금 앞당기고, 먼 스카이라인 아래쪽을 도시 불빛 안개로 덮어 앞뒤가 나뉘어 보이게 한다.
 *   5) 바닥 색 점을 줄이고 어둡게 한다 (색종이처럼 보였다).
 * 부산탑(tower.js)과 탑의 빛은 건드리지 않는다.
 */
export const NIGHT_V2 = new URLSearchParams(location.search).get('night') !== 'v1';      // 기본 켬. ?night=v1 이면 예전 밤

const L = 112;          // 빛 지도가 덮는 범위: 가운데에서 ±112m (광장 48, 찻길 71, 인도 82, 앞줄 건물 앞면 약 84)
const N = 512;          // 한 변 칸 수
const FLOOR_Y = 0.2;

const col = (hex) => new THREE.Color(hex);      // three 가 sRGB → 선형으로 바꿔 준다

/** 빛 하나를 지도에 더한다. 점광원: 바닥 조도 = P · cosθ / (d² + r0²) */
function splat(buf, x, y, z, c, P, r0 = 1.2, reach = 0) {
  const h = Math.max(0.3, y - FLOOR_Y);
  const R = reach || Math.min(L, Math.sqrt(P / 0.035));      // 이 밖은 0.035 보다 어두워서 건너뛴다 (멀리까지 옅게 번지면 바닥 전체가 뿌옇게 밝아진다)
  const s = N / (2 * L);
  const i0 = Math.max(0, Math.floor((x - R + L) * s)), i1 = Math.min(N - 1, Math.ceil((x + R + L) * s));
  const j0 = Math.max(0, Math.floor((z - R + L) * s)), j1 = Math.min(N - 1, Math.ceil((z + R + L) * s));
  const r2 = r0 * r0, cut2 = R * R;
  for (let j = j0; j <= j1; j++) {
    const pz = (j + 0.5) / s - L, dz = pz - z;
    for (let i = i0; i <= i1; i++) {
      const px = (i + 0.5) / s - L, dx = px - x, g2 = dx * dx + dz * dz;
      if (g2 > cut2) continue;
      const d2 = g2 + h * h, w = 1 - g2 / cut2, e = P * (h / Math.sqrt(d2)) / (d2 + r2) * w * w;
      const k = (j * N + i) * 4;
      buf[k] += c.r * e; buf[k + 1] += c.g * e; buf[k + 2] += c.b * e;
    }
  }
}

/** 장면에서 빛을 모은다 */
function gather(scene, world, traffic) {
  const out = [];      // [x, y, z, Color, P, r0]
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  const warm = col(0xffd2a0), cool = col(0xdfe9ff), amber = col(0xffc27a);

  // 1) 광장의 높은 가로등 (머리는 기둥에서 안쪽으로 1.9m, 높이 8.86m)
  const lampGlow = world.lampPosts && world.lampPosts[0] && world.lampPosts[0].children[2] && world.lampPosts[0].children[2].material;
  for (const g of world.lampPosts || []) { v.set(0, 8.86, 1.9); g.localToWorld(v); out.push([v.x, v.y, v.z, warm, 95, 0.8]); }
  // 2) 인도·거리의 둥근 가로등 머리 (반지름 0.3 공을 여럿 한 번에 그린 것)
  scene.traverse((o) => {
    if (o.isInstancedMesh && o.geometry.type === 'SphereGeometry' && Math.abs(o.geometry.parameters.radius - 0.3) < 1e-3) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); v.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); out.push([v.x, v.y, v.z, warm, 62, 0.7]); }
    }
  });
  // 3) 광장 가운데 쪽의 숨은 채움 빛 다섯 (끄고 지도로 옮긴다)
  for (const P of world.lampLights) { P.getWorldPosition(v); out.push([v.x, v.y + 3, v.z, warm, 40, 6]); }      // 광장 가운데 쪽을 넓고 은은하게 채운다 (높이 올리고 넓게 퍼뜨려 한 점이 눈부시지 않게)
  // 4) 앞줄 건물 1층 가게 불빛: 앞면 아래를 따라 세 점. 따뜻한 집과 차가운 집을 섞는다
  const Y = new THREE.Vector3(0, 1, 0);
  (world.towers || []).forEach((g, n) => {
    const t = g.userData.tower;
    if (!t || !t.front) return;
    if (t.screen) {
      // 5) 전광판: 앞면 14~44m 높이의 넓은 판. 3×3 점으로 나눠 색을 비춘다 (내용이 바뀌어도 평균 색은 비슷하다)
      const sc = [col(0x6f7dff), col(0x58e6ff), col(0xff8a5c), col(0xb56bff), col(0x58e6ff)][n % 5];      // 내용이 바뀌어도 평균 색은 비슷하다. 자리마다 색을 다르게
      for (const sx of [-7, 0, 7]) for (const sy of [18, 29, 40]) { v.set(sx, sy, t.d / 2 + 1).applyAxisAngle(Y, g.rotation.y).add(g.position); out.push([v.x, v.y, v.z, sc, 20, 4]); }
      return;
    }
    for (const sx of [-0.33, 0, 0.33]) {
      v.set(sx * t.w, 4.5, t.d / 2 + 1.5).applyAxisAngle(Y, g.rotation.y).add(g.position);
      out.push([v.x, v.y, v.z, n % 3 === 2 ? cool : amber, 16, 3]);      // 가게 앞 인도가 하얗게 타지 않을 만큼
    }
  });
  // 6) 포장마차 전구, 소품의 네온 띠 같은 작은 발광체 (이름 없이 '빛나는 재질'로 찾는다). 차와 높은 것은 뺀다
  const glowSet = new Set(env.glow.map((g) => g.m).filter((m) => !m.emissiveMap && m !== lampGlow));
  const base = new Map(env.glow.map((g) => [g.m, g.base]));
  const skip = new Set(); for (const vh of (traffic && traffic.vehicles) || []) vh.g.traverse((o) => skip.add(o));
  const box = new THREE.Box3(), sz = new THREE.Vector3();
  scene.traverse((o) => {
    if (!o.isMesh || skip.has(o) || !glowSet.has(o.material)) return;
    const m = o.material, lum = m.emissive.r * 0.3 + m.emissive.g * 0.6 + m.emissive.b * 0.1;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const gb = o.geometry.boundingBox; gb.getSize(sz);
    const area = Math.min(4, Math.max(0.05, sz.x * sz.y + sz.y * sz.z + sz.x * sz.z));
    const P = Math.min(4, (base.get(m) || 2) * lum * area * 2.5);      // 작은 네온은 은은하게 (세게 하면 바닥이 분홍으로 물든다)
    if (P < 0.6) return;
    const c = m.emissive.clone();
    const put = (mw) => { box.copy(gb).applyMatrix4(mw); box.getCenter(v); if (v.y > 12 || Math.abs(v.x) > L || Math.abs(v.z) > L) return; out.push([v.x, Math.max(v.y, 1.4), v.z, c, P, 1.0]); };      // 바닥에 붙은 발광체도 1.4m 높이에서 비추는 것처럼 (한 점만 하얗게 타지 않게)
    if (o.isInstancedMesh) { const mw = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); put(mw.multiplyMatrices(o.matrixWorld, m4)); } }
    else put(o.matrixWorld);
  });
  return out;
}

function bake(lights) {
  const buf = new Float32Array(N * N * 4);
  for (const [x, y, z, c, P, r0] of lights) splat(buf, x, y, z, c, P, r0);
  const half = new Uint16Array(N * N * 4);
  for (let i = 0; i < buf.length; i++) half[i] = THREE.DataUtils.toHalfFloat((i & 3) === 3 ? 1 : buf[i]);
  const t = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** main.js 가 바닥 무늬(applyFloor) 바로 뒤, 소품을 합치기(mergeStatic) 전에 부른다 (합치면 작은 발광체의 자리를 잃는다) */
export function applyNightV2(scene, world, traffic) {
  if (!NIGHT_V2) return null;
  const t0 = performance.now();

  // 1) 하늘빛: 위는 어둡고 푸르게, 아래(바닥에서 튀어 오르는 빛)는 따뜻하게
  Object.assign(TOD.night, { hemiS: 0x6a70b0, hemiG: 0x957055, hemiI: 1.55, sunI: 0.35, fog: 0x2a2852, bloom: 0.34, exp: 1.12 });      // 달빛은 낮추고(바닥이 달빛으로만 밝아 보이지 않게) 하늘빛·노출을 조금 올려 광장을 눈부시지 않게 밝힌다
  world.setTime('night', true);

  // 2) 빛 지도
  const lights = gather(scene, world, traffic);
  LM.map.value = bake(lights);
  LM.p.value.set(1 / (2 * L), 2.0, 0.3, 0);      // 빛 지도 세기 2.0 (1.7), 바닥에 닿는 하늘빛 0.3 배 (0.22): 그늘진 바닥을 끌어올린다

  // 3) 숨은 채움 빛 끄기 (보이지 않는 빛은 three 가 셰이더에서 뺀다)
  for (const P of world.lampLights) P.visible = false;

  // 4) 안개를 조금 앞당긴다 (앞줄 94m 는 거의 그대로, 둘째 줄부터 옅게)
  if (scene.fog) { scene.fog.near = 115; scene.fog.far = 760; }

  // 5) 바닥 색 점: 1300 → 360개, 더 어둡게
  scene.traverse((o) => {
    if (o.isInstancedMesh && o.count === 1300 && o.geometry.type === 'CircleGeometry' && o.instanceColor) {
      o.count = 360;
      for (let i = 0; i < 360; i++) o.instanceColor.setXYZ(i, o.instanceColor.getX(i) * 0.6, o.instanceColor.getY(i) * 0.6, o.instanceColor.getZ(i) * 0.6);
      o.instanceColor.needsUpdate = true;
    }
  });

  // 6) 잔디: 밤에는 풀이 짙어 보인다 (빛 지도를 받으면 형광 초록처럼 튀었다)
  scene.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x8fb651) o.material.color.setHex(0x55703a); });

  const info = { lights: lights.length, ms: Math.round(performance.now() - t0) };
  return {
    info,
    /** mood.js 가 깐 가로등 빛 웅덩이(가짜 둥근 판)는 빛 지도가 대신하므로 숨긴다 */
    afterMood(sc) {
      sc.traverse((o) => { if (o.isInstancedMesh && o.material && o.material.blending === THREE.AdditiveBlending && o.material.map && o.geometry.type === 'PlaneGeometry') o.visible = false; });
    },
    /** 먼 스카이라인 아래쪽을 도시 불빛 안개로 덮는다 (멀수록 흐리고 따뜻하게 보이는 공기 원근) */
    hazeSkyline(sky) {
      if (!sky || !sky.cyl) return;
      const m = sky.cyl.material;
      m.uniforms.uHaze = { value: new THREE.Vector4(0.30, 0.17, 0.20, 0.55) };      // rgb: 안개 빛 (선형), a: 바닥 쪽 세기
      m.fragmentShader = m.fragmentShader
        .replace('uniform vec2 uSize;', 'uniform vec2 uSize; uniform vec4 uHaze;')
        .replace('gl_FragColor = c;', 'float hz = uHaze.a * (1.0 - smoothstep(-20.0, 150.0, vW.y)) + 0.1;\n        c.rgb = c.rgb * (1.0 - hz) + uHaze.rgb * c.a * hz;\n        gl_FragColor = c;');
      m.needsUpdate = true;
    },
  };
}
