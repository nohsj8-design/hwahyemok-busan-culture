import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * 부산탑 2판 (2026-11-16). tower.js 의 몸체(core)만 이 파일이 만든다. 기단·화단·등불·표석은 tower.js 그대로.
 * 주소에 ?tower=old 를 붙이면 예전 몸체로 돌아간다.
 *
 * 근거로 쓴 사진 (웹에 공개된 1960~70년대 사진 다섯 장과 축소 모형):
 *  - 정면 컬러 사진(공유마당, 486×740)과 서면역 4번 출구 축소 모형(부산역사문화대전 GC042P01977): 정면 모양이 같다
 *  - 비스듬한 컬러 사진 두 장(GC042P02923, GC042P53490)과 위에서 본 컬러 사진: 앞뒤 깊이와 다리 방향
 * 사진에서 읽은 구조 (정면 기준, 높이 23m 로 비례를 잡음):
 *  1) 큰 바깥 아치: 정면 평면에 선 두 다리. 발 사이 약 19m, 꼭대기 약 11.5m. 이전 판은 이 아치의 윗부분만 '2단'으로 만들었다
 *  2) 안쪽 네 다리: 십자로 벌어져 약 7m 의 받침 고리에서 만난다. 정면에서는 좌우 두 다리가 작은 아치, 앞뒤 두 다리가 가운데 기둥처럼 보인다
 *     (1968년까지 전차가 이 아치 아래를 지났다)
 *  3) 받침 고리 위, 바깥 아치 꼭대기 아래에 횃불을 든 남녀 청동상 (기록상 4.2m)
 *  4) 바깥 아치 꼭대기에서 두 판이 V 자로 벌어져 23m 까지 오른다 (정면에서 좌우 각각 약 17도). 비스듬히 보면 한 판이 곧게 서 보인다
 *  5) 두 판 위쪽(약 20m)을 가로대가 잇고, 그 위에 오륙도를 뜻하는 물결 모양 봉우리가 있다 (사진에서 흰색)
 * 세부 치수는 사진에서 어림한 값이다. 재질 기록은 없다 (1960년대 기념탑이라 흰 마감의 철근콘크리트로 보고 질감을 입혔다).
 */
export const TOWER_V2 = new URLSearchParams(location.search).get('tower') !== 'old';

/* 흰 콘크리트: 그림 파일 없이 셰이더로 만든다 (탑은 화면에서 작아서 비용이 거의 없다)
 *  - 미장의 아주 약한 얼룩과 결, 아래쪽으로 갈수록 옅은 빗물 자국
 *  - 바닥 가까이, 아치 안쪽 아랫면, 부재가 만나는 곳을 조금 어둡게 (그림자 굽기를 흉내)
 *  - 밤에 스스로 띠는 흰빛도 같은 비율로 어두워져 입체가 보인다 */
export function concreteMat(baseY) {
  const m = new THREE.MeshLambertMaterial({ color: 0xeeebe3, emissive: 0xffffff, emissiveIntensity: 0 });
  const uBaseY = { value: baseY };
  m.userData.baseY = uBaseY;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBaseY = uBaseY;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTw;\nvarying vec3 vTn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTw = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTn = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBaseY;
varying vec3 vTw;
varying vec3 vTn;
float tHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float tNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tHash(i), tHash(i + vec3(1, 0, 0)), f.x), mix(tHash(i + vec3(0, 1, 0)), tHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(tHash(i + vec3(0, 0, 1)), tHash(i + vec3(1, 0, 1)), f.x), mix(tHash(i + vec3(0, 1, 1)), tHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float tH = vTw.y - uBaseY, tR = length(vTw.xz);
float tFine = tNoise(vTw * 1.3) * 0.6 + tNoise(vTw * 4.3) * 0.4;
float tBlot = tNoise(vTw * 0.33 + 7.0);
float tStreak = tNoise(vec3((vTw.x + vTw.z) * 4.0, vTw.y * 0.2, vTw.z * 2.5 - vTw.x));
float tTone = 1.0 - 0.1 * (tFine - 0.5) - 0.06 * smoothstep(0.5, 0.85, tBlot)
            - 0.08 * smoothstep(0.6, 0.9, tStreak) * (1.0 - smoothstep(3.0, 16.0, tH));
float tAO = mix(0.62, 1.0, smoothstep(0.0, 2.6, tH));
tAO *= 1.0 - 0.26 * max(0.0, -vTn.y);
tAO *= 1.0 - 0.2 * exp(-pow((tH - 11.4) / 1.3, 2.0)) * (1.0 - smoothstep(0.8, 3.0, tR));
tAO *= 1.0 - 0.16 * exp(-pow((tH - 7.2) / 1.0, 2.0)) * (1.0 - smoothstep(1.0, 3.4, tR));
diffuseColor.rgb *= tTone * tAO;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 gp = vTw * 2.6; float e = 0.18;
  vec3 g = vec3(tNoise(gp + vec3(e, 0, 0)) - tNoise(gp - vec3(e, 0, 0)),
                tNoise(gp + vec3(0, e, 0)) - tNoise(gp - vec3(0, e, 0)),
                tNoise(gp + vec3(0, 0, e)) - tNoise(gp - vec3(0, 0, e)));
  float fade = 1.0 - smoothstep(25.0, 70.0, length(vViewPosition));
  normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.35 * fade);
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= tTone * tAO;');
  };
  m.customProgramCacheKey = () => 'busan-tower-concrete';
  return m;
}

/* 모양 하나를 앞뒤 두께(depth)만큼 밀어내고 모서리를 둥글린다. 곡면은 매끈하게, 모서리는 각지게 법선을 정한다 */
function slab(shape, depth, bevel = 0.06, seg = 28) {
  const d = Math.max(0.02, depth - bevel * 2);
  let geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: seg });
  geo.translate(0, 0, -d / 2);
  geo.deleteAttribute('uv');
  geo = toCreasedNormals(geo, Math.PI / 4.5);
  return geo;
}
function put(parent, geo, material, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** core: 탑 몸체 그룹 (정면 = +z, 판의 넓은 면이 정면). base: 기단 윗면 높이. 횃불 불꽃 둘을 돌려준다 (tower.js update 가 흔든다) */
export function buildCoreV2(core, white, base) {
  const body = new THREE.Group();
  body.position.y = base;
  core.add(body);

  /* 1) 큰 바깥 아치 (정면 평면, 두께 0.9m, 앞뒤 1.2m) */
  {
    const s = new THREE.Shape();
    s.moveTo(9.6, 0);
    s.bezierCurveTo(9.55, 6.8, 5.6, 11.5, 0, 11.95);
    s.bezierCurveTo(-5.6, 11.5, -9.55, 6.8, -9.6, 0);
    s.lineTo(-8.7, 0);
    s.bezierCurveTo(-8.65, 6.2, -5.0, 10.6, 0, 11.05);
    s.bezierCurveTo(5.0, 10.6, 8.65, 6.2, 8.7, 0);
    s.closePath();
    put(body, slab(s, 1.2, 0.07, 40), white);
  }

  /* 2) 안쪽 네 다리와 받침 고리 (약 7m) */
  const RING = 7.0;
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Shape();
    s.moveTo(4.85, 0);
    s.bezierCurveTo(4.9, 3.6, 3.85, 6.15, 1.9, RING + 0.45);
    s.lineTo(1.15, RING + 0.45);
    s.lineTo(1.15, RING - 0.15);
    s.bezierCurveTo(3.0, 5.75, 4.25, 3.3, 4.25, 0);
    s.closePath();
    put(body, slab(s, 1.45), white, 0, 0, 0, i * Math.PI / 2);
  }
  {
    const ring = new THREE.CylinderGeometry(2.05, 2.0, 0.55, 48);
    put(body, ring, white, 0, RING + 0.2, 0);
  }

  /* 4) V 자로 벌어지는 두 판 (앞뒤 1.3m, 폭은 아래 0.85m → 위 1.5m, 윗면은 수평). 아래 끝은 바깥 아치 꼭대기 속에 묻힌다 */
  const TOP = 22.35, TOP_R = 22.0, B = 11.35;
  const plate = (sx, top, z) => {
    const s = new THREE.Shape();
    const lean = (top - B) / (TOP - B);                 // 낮은 판도 같은 기울기
    s.moveTo(sx * -0.25, B);
    s.lineTo(sx * 0.6, B);
    s.lineTo(sx * (0.6 + 3.95 * lean), top);
    s.lineTo(sx * (0.6 + 3.95 * lean - 1.5), top);
    s.closePath();
    put(body, slab(s, 1.3, 0.06, 2), white, 0, 0, z);
  };
  plate(-1, TOP, 0.22);          // 왼쪽 판이 아래에서 앞쪽으로 겹친다
  plate(1, TOP_R, -0.22);

  /* 5) 가로대와 오륙도 봉우리 (흰 콘크리트, 물결 모양) */
  const BAR = 19.6;
  {
    const s = new THREE.Shape();
    s.moveTo(-2.55, BAR); s.lineTo(2.55, BAR); s.lineTo(2.55, BAR + 0.5); s.lineTo(-2.55, BAR + 0.5); s.closePath();
    put(body, slab(s, 0.95, 0.05, 2), white);
    const w = new THREE.Shape();
    const peaks = [0.38, 0.55, 0.42, 0.6, 0.45, 0.34];   // 높이가 조금씩 다른 여섯 봉우리
    const x0 = -2.15, step = 4.3 / peaks.length;
    w.moveTo(x0, 0);
    peaks.forEach((h, i) => {
      const xa = x0 + i * step, xm = xa + step / 2, xb = xa + step;
      w.quadraticCurveTo(xa + step * 0.12, h * 0.9, xm, h);
      w.quadraticCurveTo(xb - step * 0.12, h * 0.9, xb, 0.04);
    });
    w.lineTo(x0 + 4.3, 0);
    w.closePath();
    put(body, slab(w, 0.7, 0.04, 8), white, 0, BAR + 0.48, 0);
  }

  /* 3) 횃불을 든 남녀 청동상: 받침 고리 위, 바깥 아치 꼭대기 앞. 받침 포함 약 4.2m */
  const bronze = new THREE.MeshLambertMaterial({ color: 0x5c4a2e });
  const statue = new THREE.Group();
  statue.position.set(0, RING + 0.47, 0.95);
  body.add(statue);
  put(statue, new THREE.BoxGeometry(1.9, 0.2, 1.0), bronze, 0, 0.1, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  // 굵기가 줄어드는 팔다리 (a 쪽 굵기 ra, b 쪽 굵기 rb), 관절에는 작은 공
  const limb = (a, b, ra, rb = ra) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = put(statue, new THREE.CylinderGeometry(rb, ra, len, 10), bronze);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(Y, d.normalize());
    m.receiveShadow = false;
    return m;
  };
  const ball = (p, r, sy = 1) => { const m = put(statue, new THREE.SphereGeometry(r, 12, 9), bronze, p.x, p.y, p.z); m.scale.y = sy; m.receiveShadow = false; return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y + 0.2, z);
  const hand = V(0, 3.42, 0.1);                        // 두 사람이 함께 든 횃불 손잡이
  const person = (cx, H, female, side) => {
    const hip = 0.52 * H, sh = 0.815 * H, hw = 0.115 * H;
    // 다리: 남자는 한 발을 앞으로 내딛고, 여자는 무릎 아래까지 오는 치마
    const kneeF = female ? 0.27 : 0.28;
    const legs = female
      ? [[-0.045, 0.06, 0.03], [0.05, -0.04, -0.03]]
      : [[-0.06, 0.2, 0.1], [0.065, -0.16, -0.07]];
    for (const [dx, fz, kz] of legs) {
      const foot = V(cx + dx * H, 0.03, fz), knee = V(cx + dx * H * 0.85, kneeF * H, kz), top = V(cx + dx * H * 0.7, hip, 0);
      limb(foot, knee, 0.026 * H, 0.034 * H);
      limb(knee, top, 0.034 * H, 0.05 * H);
      const f = put(statue, new THREE.BoxGeometry(0.05 * H, 0.03 * H, 0.1 * H), bronze, foot.x, foot.y, foot.z + 0.02 * H);
      f.receiveShadow = false;
    }
    if (female) put(statue, new THREE.CylinderGeometry(0.085 * H, 0.14 * H, 0.3 * H, 14), bronze, cx, 0.2 + 0.4 * H, 0);
    // 몸통: 어깨가 넓고 허리가 좁은 통, 앞뒤로 납작하게
    const torso = put(statue, new THREE.CylinderGeometry((female ? 0.1 : 0.12) * H, (female ? 0.075 : 0.085) * H, sh - hip + 0.03 * H, 14), bronze, cx, 0.2 + (hip + sh) / 2, 0);
    torso.scale.z = 0.6; torso.receiveShadow = false;
    if (!female) { const pel = ball(V(cx, hip, 0), 0.085 * H, 0.7); pel.scale.z = 0.62; }
    const shL = V(cx - hw, sh - 0.015 * H, 0), shR = V(cx + hw, sh - 0.015 * H, 0);
    ball(shL, 0.042 * H); ball(shR, 0.042 * H);
    limb(V(cx, sh, 0), V(cx, sh + 0.05 * H, 0.01), 0.032 * H, 0.028 * H);
    ball(V(cx, 0.915 * H, 0.02 * H), 0.058 * H, 1.18);
    // 안쪽 팔은 높이 든 횃불로, 바깥 팔은 남자는 앞으로 뻗고 여자는 옆으로 내린다
    const inner = side < 0 ? shR : shL, outer = side < 0 ? shL : shR;
    const elbow = new THREE.Vector3().lerpVectors(inner, hand, 0.5).add(new THREE.Vector3(side * 0.16, 0.02, 0.1));
    limb(inner, elbow, 0.034 * H, 0.03 * H); limb(elbow, hand, 0.028 * H, 0.022 * H);
    const oe = V(cx + side * (hw + 0.07 * H), (female ? 0.6 : 0.64) * H, female ? 0.05 : 0.2);
    limb(outer, oe, 0.034 * H, 0.03 * H);
    limb(oe, V(cx + side * (hw + (female ? 0.1 : 0.06) * H), (female ? 0.45 : 0.62) * H, female ? 0.12 : 0.6), 0.028 * H, 0.022 * H);
  };
  person(-0.42, 2.95, false, -1);
  person(0.42, 2.8, true, 1);
  put(statue, new THREE.CylinderGeometry(0.11, 0.06, 0.6, 10), bronze, hand.x, hand.y + 0.15, hand.z);
  put(statue, new THREE.CylinderGeometry(0.17, 0.12, 0.12, 12), bronze, hand.x, hand.y + 0.48, hand.z);
  const flame = put(statue, new THREE.ConeGeometry(0.2, 0.62, 8), new THREE.MeshBasicMaterial({ color: 0xc97a20 }), hand.x, hand.y + 0.82, hand.z);
  const flameIn = put(statue, new THREE.ConeGeometry(0.11, 0.38, 7), new THREE.MeshBasicMaterial({ color: 0xe0b060 }), hand.x, hand.y + 0.74, hand.z);
  flame.castShadow = flameIn.castShadow = false;

  /** 바깥 아치 두 발의 위치 (core 좌표) — tower.js 가 화단의 꽃나무를 비켜 심는다 */
  const feet = [new THREE.Vector3(9.15, 0, 0), new THREE.Vector3(-9.15, 0, 0)];
  return { flame, flameIn, feet };
}
