import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';      // 모델 모양 자료는 손실 없이 압축해 두었다 (tools/glb-pack-node.mjs)
import { QUALITY, slim } from './quality.js';

/**
 * 3D 시민. assets/people/NN.glb (경량화한 캐릭터 모델) 을 읽어
 * 공통 뼈대를 코드로 입히고, 걷기·서 있기·박수 같은 동작을 코드로 만든다.
 * 원본에는 뼈대가 없고 일곱 명이 모두 같은 자세(팔을 조금 벌리고 선 자세)라서 가능한 방식이다.
 * 앞은 +z.
 */

const BASE = new URL('../assets/people/', import.meta.url).href;
/** 사람을 실제 치수보다 조금 크게 그린다. 광장이 넓고 카메라가 뒤에서 올려다봐서 실제 치수로는 작아 보인다 */
export const SIZE = 1.18;
const NEAR_DIST = QUALITY.personNear;   // 이보다 가까우면 자세한 모델(약 10만 면), 멀면 가벼운 모델(약 1만 면). 보통 13m, 성능이 낮은 기기는 5m

/* 뼈 번호. L 은 +x 쪽(앞이 +z 일 때 본인의 왼쪽) */
const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, ARM_L = 5, FORE_L = 6, HAND_L = 7, ARM_R = 8, FORE_R = 9, HAND_R = 10,
  LEG_L = 11, SHIN_L = 12, FOOT_L = 13, LEG_R = 14, SHIN_R = 15, FOOT_R = 16, NB = 17;
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
/** 바깥(js/hero.js)에서 소품을 붙일 때 쓰는 뼈 번호 */
export const BONE = { HEAD, CHEST, ARM_L, ARM_R, HAND_L, HAND_R };

/** 종류별 설정. h: 실제 키(m) */
export const TYPES = {
  '01': { h: 1.63 }, '02': { h: 1.76 }, '03': { h: 1.74 }, '04': { h: 1.55 }, '05': { h: 1.75 }, '06': { h: 1.68 }, '07': { h: 1.82 },
};

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- 몸의 기준점 찾기 ---------- */
function analyze(pos) {
  const n = pos.length / 3;
  let H = 0, xmax = 0;
  for (let i = 0; i < n; i++) { H = Math.max(H, pos[i * 3 + 1]); xmax = Math.max(xmax, Math.abs(pos[i * 3])); }
  const cen = (test) => {
    let x = 0, y = 0, z = 0, c = 0;
    for (let i = 0; i < n; i++) { const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2]; if (test(px, py / H, pz)) { x += px; y += py; z += pz; c++; } }
    return c ? new THREE.Vector3(x / c, y / c, z / c) : null;
  };
  const chest = cen((x, y) => Math.abs(x) < 0.08 * H && y > 0.7 && y < 0.8) || new THREE.Vector3();
  const hip = cen((x, y) => Math.abs(x) < 0.1 * H && y > 0.48 && y < 0.56) || chest;
  const headC = cen((x, y) => y > 0.9) || chest;
  const J = [];
  J[HIPS] = new THREE.Vector3(0, 0.53 * H, hip.z);
  J[SPINE] = new THREE.Vector3(0, 0.6 * H, mix(hip.z, chest.z, 0.5));
  J[CHEST] = new THREE.Vector3(0, 0.69 * H, chest.z);
  J[NECK] = new THREE.Vector3(headC.x * 0.5, 0.835 * H, mix(chest.z, headC.z, 0.5));
  J[HEAD] = new THREE.Vector3(headC.x, 0.875 * H, headC.z);
  const side = { tip: [], armA: [], toe: [] };
  [1, -1].forEach((s, k) => {
    const tip = cen((x) => x * s > 0.9 * xmax);
    const sh = new THREE.Vector3(s * 0.105 * H, 0.805 * H, chest.z);
    const knee = cen((x, y) => x * s > 0 && Math.abs(x) < 0.2 * H && y > 0.26 && y < 0.31) || new THREE.Vector3(s * 0.06 * H, 0, hip.z);
    const ankle = cen((x, y) => x * s > 0 && Math.abs(x) < 0.2 * H && y > 0.06 && y < 0.11) || knee;
    const foot = cen((x, y) => x * s > 0 && Math.abs(x) < 0.2 * H && y < 0.035) || ankle;
    const a = k ? ARM_R : ARM_L, l = k ? LEG_R : LEG_L;
    J[a] = sh;
    J[a + 1] = sh.clone().lerp(tip, 0.43);
    J[a + 2] = sh.clone().lerp(tip, 0.8);
    J[l] = new THREE.Vector3(knee.x * 0.7, 0.5 * H, hip.z);
    J[l + 1] = new THREE.Vector3(knee.x, 0.285 * H, knee.z);
    J[l + 2] = new THREE.Vector3(ankle.x, 0.06 * H, ankle.z);
    side.tip[k] = tip;
    side.armA[k] = Math.atan2(Math.abs(tip.x - sh.x), sh.y - tip.y);   // 팔이 수직에서 벌어진 각도
    side.toe[k] = foot;
  });
  /* 머리 크기 (마스크·모자·헤드폰을 맞춰 씌우려고) */
  let noseZ = -1e9, noseY = 0.9 * H, halfW = 0, backZ = 1e9, faceW = 0;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - headC.x, y = pos[i * 3 + 1] / H, z = pos[i * 3 + 2];
    if (y > 0.862 && y < 0.912 && Math.abs(x) < 0.015 * H && z > noseZ) { noseZ = z; noseY = pos[i * 3 + 1]; }   // 앞머리보다 아래에서 가장 튀어나온 곳 = 코끝
    if (y > 0.9 && y < 0.97) { halfW = Math.max(halfW, Math.abs(x)); backZ = Math.min(backZ, z); }
  }
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - headC.x, y = pos[i * 3 + 1] / H, z = pos[i * 3 + 2];
    if (Math.abs(pos[i * 3 + 1] - (noseY - 0.02 * H)) < 0.01 * H && z > noseZ - 0.035 * H) faceW = Math.max(faceW, Math.abs(x));
  }
  return { H, J, side, head: { x: headC.x, noseZ, noseY, halfW, backZ, faceW } };
}

/* ---------- 옷 색 바꾸기 ----------
 * 몸 전체가 한 장의 그림이라, 그림에서 "이 높이에 있는 이 색"을 옷으로 보고 다른 색으로 물들인다.
 * y: 몸 높이 범위(키에 대한 비율), key: 원래 옷 색, c: 색 허용 폭, l: 밝기 범위(선형)
 */
const GARMENTS = {
  '01': { jacket: { y: [0.5, 0.88], key: 0xc5b299, c: 0.09, l: [0.05, 1] }, pants: { y: [0.03, 0.5], key: 0x383839, c: 0.5, l: [0, 0.09] } },
  '02': { jacket: { y: [0.46, 0.82], key: 0x24293c, c: 0.16, l: [0, 0.07] }, pants: { y: [0.03, 0.5], key: 0x242424, c: 0.1, l: [0, 0.06] } },
  '03': { jacket: { y: [0.34, 0.86], key: 0x25242a, c: 0.5, l: [0, 0.045] }, pants: { y: [0.04, 0.36], key: 0x4e4e53, c: 0.12, l: [0.035, 0.22] } },
  '04': { jacket: { y: [0.44, 0.84], key: 0x5d1a28, c: 0.28, l: [0, 0.2] }, pants: { y: [0.05, 0.46], key: 0x191919, c: 0.15, l: [0, 0.05] } },
  '05': { jacket: { y: [0.52, 0.85], key: 0x4e4938, c: 0.1, l: [0.012, 0.45] }, pants: { y: [0.08, 0.5], key: 0x181818, c: 0.2, l: [0, 0.05] }, hat: { y: [0.9, 1.02], key: 0x161616, c: 0.1, l: [0, 0.03] } },
  '06': { jacket: { y: [0.44, 0.85], key: 0xc78f2e, c: 0.22, l: [0.03, 1] }, pants: { y: [0.08, 0.48], key: 0x364c69, c: 0.17, l: [0.008, 0.5] } },
  '07': { jacket: { y: [0.44, 0.87], key: 0x2e3926, c: 0.13, l: [0, 0.16] }, pants: { y: [0.06, 0.47], key: 0x9b856c, c: 0.085, l: [0.05, 1] } },
};

/** 종류마다 세 가지 모습. 0 번은 원본 그대로. colors: 옷 → 새 색, acc: 소품, k: 키 배율, w: 몸 폭 배율 */
export const VARIANTS = {
  '01': [{}, { colors: { jacket: 0x1d1e22, pants: 0x8b877f }, acc: ['mask'], k: 0.98, w: 0.98 }, { colors: { jacket: 0x6d7358, pants: 0x232a3a }, k: 1.03, w: 1.02 }],
  '02': [{}, { colors: { jacket: 0x4b4a37, pants: 0x27324a }, acc: ['phones'], k: 0.97, w: 1.03 }, { colors: { jacket: 0x1b1b1e, pants: 0x5a5a5f }, acc: ['mask'], mask: 0x1a1b1e, k: 1.02 }],
  '03': [{}, { colors: { jacket: 0x8a6a44, pants: 0x20232e }, k: 0.97, w: 1.04 }, { colors: { jacket: 0x1d2740, pants: 0x232326 }, acc: ['mask'], k: 1.02, w: 0.97 }],
  '04': [{}, { colors: { jacket: 0x2c3158, pants: 0x3a2f2a }, acc: ['mask'], k: 1.03 }, { colors: { jacket: 0x1f4a44, pants: 0x4a4a4e }, k: 0.97, w: 1.04 }],
  '05': [{}, { colors: { jacket: 0x2a3550, hat: 0x6e2a2c }, acc: ['phones'], k: 0.97 }, { colors: { jacket: 0x8d8676, hat: 0x1f2a44, pants: 0x2a3142 }, acc: ['mask'], k: 1.02, w: 1.03 }],
  '06': [{}, { colors: { jacket: 0x2f7d7a, pants: 0x1e1f22 }, acc: ['mask'], k: 0.97 }, { colors: { jacket: 0xd9d2c0, pants: 0x6f8aa8 }, k: 1.03, w: 1.03 }],
  '07': [{}, { colors: { jacket: 0x1f2a44, pants: 0x3a3b40 }, acc: ['mask'], mask: 0x1a1b1e, k: 0.96 }, { colors: { jacket: 0x6b4a2e, pants: 0x262626 }, acc: ['phones'], k: 1.01, w: 0.97 }],
};

const RECOLOR_VERT = 'varying float vRestY;\nvoid main() {\n  vRestY = position.y;';
const RECOLOR_FRAG = `
  {
    vec3 rc = diffuseColor.rgb;
    float rl = dot(rc, vec3(0.2126, 0.7152, 0.0722));
    vec3 rch = rc / (rc.r + rc.g + rc.b + 1e-4);
    for (int i = 0; i < 3; i++) {
      if (i >= uN) break;
      vec3 k = uKey[i];
      float kl = dot(k, vec3(0.2126, 0.7152, 0.0722));
      vec3 kc = k / (k.r + k.g + k.b + 1e-4);
      float m = (1.0 - smoothstep(uA[i].z * 0.7, uA[i].z, distance(rch, kc)))
        * smoothstep(uA[i].x - 0.008, uA[i].x + 0.008, vRestY) * (1.0 - smoothstep(uA[i].y - 0.008, uA[i].y + 0.008, vRestY))
        * smoothstep(uL[i].x * 0.7, uL[i].x + 1e-4, rl) * (1.0 - smoothstep(uL[i].y, uL[i].y * 1.5, rl));
      rc = mix(rc, uTo[i] * min(2.6, pow(rl / max(kl, 1e-3), 0.9)), m);
    }
    diffuseColor.rgb = rc;
  }`;
function recolor(material, id, colors, H) {
  const G = GARMENTS[id], names = Object.keys(colors || {}).filter((nm) => G[nm]).slice(0, 3);
  const pad = (a, f) => { while (a.length < 3) a.push(f()); return a; };
  const U = {
    uN: { value: names.length },
    uKey: { value: pad(names.map((nm) => new THREE.Color(G[nm].key)), () => new THREE.Color()) },
    uTo: { value: pad(names.map((nm) => new THREE.Color(colors[nm])), () => new THREE.Color()) },
    uA: { value: pad(names.map((nm) => new THREE.Vector4(G[nm].y[0] * H, G[nm].y[1] * H, G[nm].c, 0)), () => new THREE.Vector4()) },
    uL: { value: pad(names.map((nm) => new THREE.Vector2(G[nm].l[0], G[nm].l[1])), () => new THREE.Vector2()) },
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('void main() {', RECOLOR_VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying float vRestY;\nuniform int uN; uniform vec3 uKey[3]; uniform vec3 uTo[3]; uniform vec4 uA[3]; uniform vec2 uL[3];\nvoid main() {')
      .replace('#include <map_fragment>', '#include <map_fragment>' + RECOLOR_FRAG);
  };
  material.customProgramCacheKey = () => 'person-recolor';
}

/* ---------- 소품 (미터 단위로 만든다) ---------- */
const fabric = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
const part = (parent, geo, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

/** 머리에 쓰는 것. 돌려주는 묶음은 머리뼈 자리(원점)를 기준으로 한 모델 단위 */
function makeHeadwear(kind, A, V) {
  const H = A.H, hd = A.head, J = A.J[HEAD], g = new THREE.Group();
  const cx = hd.x - J.x, depth = hd.noseZ - hd.backZ, midZ = (hd.noseZ + hd.backZ) / 2 - J.z;
  if (kind === 'mask') {
    // 콧등에서 턱 밑까지 덮는다. 코끝의 높이와 앞뒤 위치를 재서 맞춘다
    const rx = Math.min(0.05 * H, Math.max(0.04 * H, hd.faceW * 1.04)), ry = 0.066 * H, rz = 0.07 * H;
    const m = part(g, new THREE.SphereGeometry(1, 22, 12, Math.PI / 2 - 1.0, 2.0, 1.02, 0.98), fabric(V.mask || 0xf1f1ee), cx, hd.noseY - 0.0225 * H - J.y, hd.noseZ + 0.009 * H - rz - J.z);
    m.scale.set(rx, ry, rz);
  } else if (kind === 'phones') {
    const r = hd.halfW * 1.05, y0 = 0.918 * H - J.y, ry = 1.012 * H - 0.918 * H, dark = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.45, metalness: 0.2 });
    const band = part(g, new THREE.TorusGeometry(1, 0.055, 8, 24, Math.PI), dark, cx, y0, midZ);
    band.scale.set(r, ry, r * 0.9);
    for (const s of [-1, 1]) {
      const cup = part(g, new THREE.CylinderGeometry(0.03 * H, 0.03 * H, 0.022 * H, 18), dark, cx + s * r, y0 - 0.004 * H, midZ);
      cup.rotation.z = Math.PI / 2;
      part(g, new THREE.CylinderGeometry(0.023 * H, 0.023 * H, 0.024 * H, 18), new THREE.MeshStandardMaterial({ color: 0xc9c5bb, roughness: 0.6 }), cx + s * r, y0 - 0.004 * H, midZ).rotation.z = Math.PI / 2;
    }
  }
  return g;
}

/** 통기타. 원점은 몸통 가운데, 목이 +y 로 뻗는다 */
function makeGuitar() {
  const g = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ color: 0xc98f4e, roughness: 0.55 }), side = new THREE.MeshStandardMaterial({ color: 0x5a3320, roughness: 0.6 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.7 }), steel = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.35, metalness: 0.6 });
  const s = new THREE.Shape();
  s.moveTo(0, -0.25);
  s.bezierCurveTo(0.2, -0.25, 0.21, -0.02, 0.135, 0.02);
  s.bezierCurveTo(0.17, 0.08, 0.15, 0.24, 0, 0.24);
  s.bezierCurveTo(-0.15, 0.24, -0.17, 0.08, -0.135, 0.02);
  s.bezierCurveTo(-0.21, -0.02, -0.2, -0.25, 0, -0.25);
  const body = part(g, new THREE.ExtrudeGeometry(s, { depth: 0.095, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 20 }), [top, side], 0, 0, -0.05);
  body.receiveShadow = true;
  part(g, new THREE.CircleGeometry(0.047, 24), darkM, 0, 0.06, 0.0545);
  part(g, new THREE.BoxGeometry(0.15, 0.028, 0.012), darkM, 0, -0.1, 0.058);
  part(g, new THREE.BoxGeometry(0.052, 0.44, 0.022), side, 0, 0.44, 0.04);
  part(g, new THREE.BoxGeometry(0.048, 0.5, 0.006), darkM, 0, 0.41, 0.054);
  part(g, new THREE.BoxGeometry(0.07, 0.15, 0.018), side, 0, 0.73, 0.034).rotation.x = -0.18;
  for (let i = 0; i < 6; i++) part(g, new THREE.CylinderGeometry(0.0009, 0.0009, 0.76, 4), steel, (i - 2.5) * 0.0075, 0.27, 0.061);
  return g;
}

/** 스탠드에 올린 건반. 원점은 바닥, 연주자는 -z 쪽에 선다 */
export function makeKeyboard() {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.5 }), white = new THREE.MeshStandardMaterial({ color: 0xeeece6, roughness: 0.4 }), steel = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.4, metalness: 0.6 });
  part(g, new THREE.BoxGeometry(1.28, 0.08, 0.3), black, 0, 0.96, 0).receiveShadow = true;
  part(g, new THREE.BoxGeometry(1.2, 0.012, 0.13), white, 0, 1.004, -0.06);
  for (let i = 0; i < 36; i++) if (![2, 6].includes(i % 7)) part(g, new THREE.BoxGeometry(0.018, 0.014, 0.08), black, -0.6 + (i + 1) * (1.2 / 36.5), 1.014, -0.035);
  for (const s of [-1, 1]) { const leg = part(g, new THREE.BoxGeometry(1.5, 0.03, 0.03), steel, 0, 0.47, s * 0.1); leg.rotation.z = s * 0.67; }
  return g;
}

/* 연주할 때 앞에 세우는 악기 (R12). 원점은 바닥, 연주자는 -z 쪽에 선다. 단위 m */
const propM = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
/** 가야금: 바닥에 놓인 긴 몸통(앉아서 탄다, R13), 여덟 줄과 안족 */
export function makeGayageum() {
  const g = new THREE.Group(), woodA = propM(0xb98a4a, 0.55), dark = propM(0x3d2714), silk = propM(0xf1ead8, 0.8);
  const top = new THREE.Group(); top.position.set(-0.15, 0.13, 0.04); top.rotation.set(0.06, 0, 0.04); g.add(top);      // 오른쪽 끝(머리)이 무릎 앞, 왼쪽으로 길게
  part(top, new THREE.BoxGeometry(1.5, 0.07, 0.3), woodA, 0, 0, 0);
  part(top, new THREE.BoxGeometry(0.1, 0.1, 0.32), dark, 0.74, 0.02, 0);
  for (let k = 0; k < 8; k++) {
    const z = -0.11 + k * 0.031;
    part(top, new THREE.BoxGeometry(1.44, 0.004, 0.004), silk, 0, 0.042, z);
    part(top, new THREE.ConeGeometry(0.014, 0.04, 4), silk, -0.1 + k * 0.06, 0.06, z);      // 안족: 비스듬한 줄을 따라 놓인다
  }
  for (const x of [-0.75, 0.55]) part(g, new THREE.BoxGeometry(0.06, 0.08, 0.26), dark, x, 0.04, 0.04);      // 낮은 발 둘
  return g;
}
/** 작은 마림바: 나무 음판 여덟(왼쪽이 길다)과 아래 울림통 */
export function makeMarimba() {
  const g = new THREE.Group(), bar = propM(0xa8643a, 0.5), frame = propM(0x2b2d33, 0.45, 0.4), tube = propM(0x8f939a, 0.35, 0.6);
  for (let i = 0; i < 8; i++) {
    const x = -0.42 + i * 0.12, d = 0.34 - i * 0.018;
    part(g, new THREE.BoxGeometry(0.1, 0.025, d), bar, x, 0.92, 0);
    part(g, new THREE.CylinderGeometry(0.026, 0.026, 0.42 - i * 0.03, 10), tube, x, 0.88 - (0.42 - i * 0.03) / 2, 0);
  }
  for (const z of [-0.12, 0.12]) part(g, new THREE.BoxGeometry(1.0, 0.03, 0.03), frame, 0, 0.9, z);
  for (const x of [-0.5, 0.5]) for (const z of [-0.12, 0.12]) part(g, new THREE.BoxGeometry(0.03, 0.9, 0.03), frame, x, 0.45, z);
  return g;
}
/** 장구: 바닥에 가로로 놓인 모래시계 몸통(앉아서 친다, R13), 왼쪽 북편과 오른쪽 채편 */
export function makeJanggu() {
  const g = new THREE.Group(), body = propM(0xb0402c, 0.5), skin = propM(0xf3ead2, 0.8), dark = propM(0x3d2714);
  const half = [new THREE.Vector2(0.21, 0), new THREE.Vector2(0.17, 0.12), new THREE.Vector2(0.06, 0.24), new THREE.Vector2(0.045, 0.3)];
  for (const s of [-1, 1]) {
    const lathe = new THREE.LatheGeometry(half, 18); lathe.rotateZ(s * Math.PI / 2); lathe.translate(s * 0.3, 0, 0);      // 가죽면(넓은 쪽)이 바깥, 좁은 허리가 가운데
    part(g, lathe, body, 0, 0.25, 0);
    part(g, new THREE.CylinderGeometry(0.235, 0.235, 0.025, 20), skin, s * 0.3, 0.25, 0).rotation.z = Math.PI / 2;
  }
  return g;
}
/** 바이올린: 원점은 턱 받침, 길이 방향이 +z (앞으로 뻗는다) */
export function makeViolin() {
  const g = new THREE.Group(), woodV = propM(0x9a4a22, 0.4), dark = propM(0x1c1512, 0.6), steel = propM(0xd8d4c8, 0.35, 0.6);
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.bezierCurveTo(0.11, 0, 0.12, 0.12, 0.075, 0.165); s.bezierCurveTo(0.1, 0.2, 0.1, 0.34, 0, 0.34); s.bezierCurveTo(-0.1, 0.34, -0.1, 0.2, -0.075, 0.165); s.bezierCurveTo(-0.12, 0.12, -0.11, 0, 0, 0);
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 });
  bodyGeo.rotateX(Math.PI / 2); bodyGeo.translate(0, 0.0, 0);
  const body = part(g, bodyGeo, woodV, 0, 0, 0); body.position.set(0, 0.0, 0);
  part(g, new THREE.BoxGeometry(0.03, 0.012, 0.3), dark, 0, 0.012, 0.42);
  part(g, new THREE.BoxGeometry(0.03, 0.03, 0.06), woodV, 0, 0.005, 0.6);
  for (let k = 0; k < 4; k++) part(g, new THREE.BoxGeometry(0.0012, 0.0012, 0.56), steel, (k - 1.5) * 0.007, 0.022, 0.3);
  return g;
}

/* ---------- 꼭짓점마다 뼈의 영향 정하기 ---------- */
function skin(geo, A) {
  const pos = geo.attributes.position.array, n = pos.length / 3, H = A.H, J = A.J;
  const W = new Float32Array(n * NB);
  const v = new THREE.Vector3(), ax = new THREE.Vector3(), q = new THREE.Vector3();
  const nor = geo.attributes.normal.array;
  /* 소매 굵기를 잰다: 팔의 바깥쪽 면이 팔 중심선에서 얼마나 떨어져 있는지 (팔 길이를 따라 구간별로) */
  const BINS = 20, radius = [0, 1].map((k) => {
    const s = k ? -1 : 1, sh = J[k ? ARM_R : ARM_L], tip = A.side.tip[k], cosA = Math.cos(A.side.armA[k]), sinA = Math.sin(A.side.armA[k]);
    const bins = Array.from({ length: BINS }, () => []);
    ax.subVectors(tip, sh);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (x * s < sh.x * s * 0.6 || y > 0.9 * H) continue;
      const t = v.set(x, y, z).sub(sh).dot(ax) / ax.lengthSq();
      if (t < 0 || t >= 1) continue;
      q.copy(sh).addScaledVector(ax, t);
      if ((x - q.x) * s * cosA + (y - q.y) * sinA > 0) bins[Math.floor(t * BINS)].push(q.distanceTo(v.set(x, y, z)));
    }
    const out = bins.map((b) => { b.sort((a, c) => a - c); return b.length ? Math.min(0.14 * H, Math.max(0.035 * H, b[Math.floor(b.length * 0.9)])) : 0.06 * H; });
    for (let j = 1; j < BINS; j++) out[j] = Math.min(out[j], out[j - 1] * 1.25);      // 손목 쪽으로 갑자기 굵어지지 않게
    return out;
  });
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], o = i * NB, yh = y / H;
    let done = false;
    for (let k = 0; k < 2 && !done; k++) {            // 팔
      const s = k ? -1 : 1, a = k ? ARM_R : ARM_L, sh = J[a], tip = A.side.tip[k];
      if (x * s < sh.x * s * 0.6 || yh > 0.9) continue;
      ax.subVectors(tip, sh);
      const t = v.set(x, y, z).sub(sh).dot(ax) / ax.lengthSq();
      if (t < -0.1) continue;
      q.copy(sh).addScaledVector(ax, Math.min(1.15, Math.max(0, t)));
      const d = q.distanceTo(v.set(x, y, z));
      const cosA = Math.cos(A.side.armA[k]), sinA = Math.sin(A.side.armA[k]);
      const outer = (x - q.x) * s * cosA + (y - q.y) * sinA;        // 팔의 바깥·위쪽이면 +, 몸통 쪽이면 -
      const r = radius[k][Math.min(BINS - 1, Math.max(0, Math.floor(t * BINS)))];
      if (t > 0.62) { if (d > Math.max(r * 1.35, 0.08 * H)) continue; }      // 손목 아래는 몸통과 떨어져 있어 거리만 본다
      else if (outer >= 0) { if (d > r * 1.35) continue; }
      else {
        // 몸통 쪽 면: 소매 굵기 안에 있고, 면이 팔 바깥을 향할 때만 팔이다 (팔을 마주 보는 옆구리는 몸통)
        const facing = (nor[i * 3] * (x - q.x) + nor[i * 3 + 1] * (y - q.y) + nor[i * 3 + 2] * (z - q.z)) / (d || 1);
        if (facing < -0.2 || d > r * (facing > 0.3 ? 2.2 : 1.1)) continue;   // 처진 소매 밑단은 굵기보다 멀리 있다
      }
      const arm = sstep(-0.1, 0.14, t), fore = sstep(0.36, 0.5, t), hand = sstep(0.76, 0.84, t);
      W[o + CHEST] = 1 - arm; W[o + a] = arm * (1 - fore); W[o + a + 1] = arm * fore * (1 - hand); W[o + a + 2] = arm * fore * hand;
      done = true;
    }
    if (done) continue;
    if (yh < 0.56) {                                   // 다리
      const l = x >= 0 ? LEG_L : LEG_R;
      const leg = 1 - sstep(0.45, 0.56, yh), shin = 1 - sstep(0.245, 0.325, yh), foot = 1 - sstep(0.045, 0.095, yh);
      W[o + HIPS] = 1 - leg; W[o + l] = leg * (1 - shin); W[o + l + 1] = leg * shin * (1 - foot); W[o + l + 2] = leg * shin * foot;
      continue;
    }
    const nearNeck = Math.hypot(x - J[NECK].x, z - J[NECK].z) < 0.085 * H || yh > 0.88;   // 몸통과 머리
    const sp = sstep(0.55, 0.61, yh), ch = sstep(0.64, 0.7, yh), nk = nearNeck ? sstep(0.815, 0.855, yh) : 0, hd = nearNeck ? sstep(0.855, 0.895, yh) : 0;
    W[o + HIPS] = 1 - sp; W[o + SPINE] = sp * (1 - ch); W[o + CHEST] = sp * ch * (1 - nk); W[o + NECK] = sp * ch * nk * (1 - hd); W[o + HEAD] = sp * ch * nk * hd;
  }
  return W;
}

/** 이웃끼리 부드럽게 섞는다 (같은 자리에 겹친 꼭짓점은 하나로 본다). 겨드랑이처럼 팔과 몸통을 잇는 천이 자연스럽게 따라오게 된다 */
function smooth(geo, W, iters) {
  const pos = geo.attributes.position.array, n = pos.length / 3;
  const rep = new Uint32Array(n), seen = new Map();
  for (let i = 0; i < n; i++) { const k = pos[i * 3] + '_' + pos[i * 3 + 1] + '_' + pos[i * 3 + 2]; if (!seen.has(k)) seen.set(k, i); rep[i] = seen.get(k); }
  const idx = geo.index.array, edges = new Set();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = rep[idx[t + e]], b = rep[idx[t + (e + 1) % 3]]; if (a !== b) edges.add(a < b ? a * n + b : b * n + a); }
  const ea = new Uint32Array(edges.size), eb = new Uint32Array(edges.size);
  let m = 0;
  for (const e of edges) { eb[m] = e % n; ea[m] = (e - eb[m]) / n; m++; }
  const deg = new Float32Array(n), S = new Float32Array(n * NB);
  for (let e = 0; e < m; e++) { deg[ea[e]]++; deg[eb[e]]++; }
  for (let it = 0; it < iters; it++) {
    S.fill(0);
    for (let e = 0; e < m; e++) { const a = ea[e] * NB, b = eb[e] * NB; for (let k = 0; k < NB; k++) { S[a + k] += W[b + k]; S[b + k] += W[a + k]; } }
    for (let i = 0; i < n; i++) if (rep[i] === i && deg[i]) { const o = i * NB; for (let k = 0; k < NB; k++) W[o + k] = W[o + k] * 0.4 + (S[o + k] / deg[i]) * 0.6; }
  }
  for (let i = 0; i < n; i++) if (rep[i] !== i) { const o = i * NB, r = rep[i] * NB; for (let k = 0; k < NB; k++) W[o + k] = W[r + k]; }
}

/** 가벼운 모델에서 정한 영향을 자세한 모델로 옮긴다 (가까운 꼭짓점 몇 개를 거리와 면 방향으로 섞는다). 두 모델이 똑같이 움직이게 된다 */
function transfer(near, far, Wf, H) {
  const fp = far.attributes.position.array, fn = far.attributes.normal.array, nf = fp.length / 3;
  const np = near.attributes.position.array, nn = near.attributes.normal.array, n = np.length / 3;
  const cell = 0.03 * H, grid = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512);
  for (let i = 0; i < nf; i++) {
    const k = key(Math.floor(fp[i * 3] / cell), Math.floor(fp[i * 3 + 1] / cell), Math.floor(fp[i * 3 + 2] / cell));
    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i);
  }
  const W = new Float32Array(n * NB);
  for (let i = 0; i < n; i++) {
    const x = np[i * 3], y = np[i * 3 + 1], z = np[i * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell), o = i * NB;
    let sum = 0;
    for (let ring = 1; ring <= 3 && sum === 0; ring++) {
      for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) for (let c = -ring; c <= ring; c++) {
        const list = grid.get(key(cx + a, cy + b, cz + c));
        if (!list) continue;
        for (const j of list) {
          const dx = fp[j * 3] - x, dy = fp[j * 3 + 1] - y, dz = fp[j * 3 + 2] - z;
          const facing = fn[j * 3] * nn[i * 3] + fn[j * 3 + 1] * nn[i * 3 + 1] + fn[j * 3 + 2] * nn[i * 3 + 2];
          if (facing < 0.2 && ring < 3) continue;                    // 마주 보는 다른 면(소매와 옆구리)은 섞지 않는다
          const w = 1 / (dx * dx + dy * dy + dz * dz + cell * cell * 0.02) ** 2, r = j * NB;
          for (let k = 0; k < NB; k++) W[o + k] += Wf[r + k] * w;
          sum += w;
        }
      }
    }
    if (sum) for (let k = 0; k < NB; k++) W[o + k] /= sum; else W[o + CHEST] = 1;
  }
  return W;
}

/** 꼭짓점마다 영향이 큰 뼈 넷만 남겨 모델에 넣는다 */
function pack(geo, W) {
  const n = geo.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * NB;
    const best = [0, 0, 0, 0], bw = [0, 0, 0, 0];
    for (let k = 0; k < NB; k++) {
      const w = W[o + k];
      for (let j = 0; j < 4; j++) if (w > bw[j]) { for (let u = 3; u > j; u--) { bw[u] = bw[u - 1]; best[u] = best[u - 1]; } bw[j] = w; best[j] = k; break; }
    }
    const sum = bw[0] + bw[1] + bw[2] + bw[3] || 1;
    for (let j = 0; j < 4; j++) { si[i * 4 + j] = best[j]; sw[i * 4 + j] = bw[j] / sum; }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

/* ---------- 뼈의 영향을 파일로 (assets/people/NN.skin.bin) ----------
 * 위 계산은 한 사람에 0.5초쯤 걸려 접속할 때마다 화면이 끊겼다. 한 번 계산한 결과를 파일로 두고 읽기만 한다.
 * 파일이 없거나 모델과 꼭짓점 수가 다르면 예전처럼 그 자리에서 계산한다. 모델을 다시 변환했으면 tools/bake-skin.html 을 한 번 돌린다.
 * 형식: [자세한 모델 꼭짓점 수 u32][가벼운 모델 꼭짓점 수 u32] 그리고 모델마다 뼈 번호 4개(u8)씩, 영향값 4개(u8, 합 255)씩 */
function readSkin(buf, near, far) {
  if (!buf || buf.byteLength < 8) return false;
  const dv = new DataView(buf), nn = dv.getUint32(0, true), nf = dv.getUint32(4, true);
  if (nn !== near.attributes.position.count || nf !== far.attributes.position.count || buf.byteLength !== 8 + (nn + nf) * 8) return false;
  let o = 8;
  for (const [geo, n] of [[near, nn], [far, nf]]) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, o, n * 4), 4)); o += n * 4;
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, o, n * 4), 4, true)); o += n * 4;
  }
  return true;
}
/** 지금 모델에 들어 있는 뼈 영향을 파일 내용으로 만든다 (tools/bake-skin.html 이 쓴다) */
export function skinFile(type) {
  const geos = [type.near, type.far], counts = geos.map((g) => g.attributes.position.count);
  const out = new Uint8Array(8 + (counts[0] + counts[1]) * 8), dv = new DataView(out.buffer);
  dv.setUint32(0, counts[0], true); dv.setUint32(4, counts[1], true);
  let o = 8;
  geos.forEach((geo, gi) => {
    const n = counts[gi], si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array, norm = geo.attributes.skinWeight.normalized ? 1 / 255 : 1;
    for (let i = 0; i < n * 4; i++) out[o + i] = si[i];
    o += n * 4;
    for (let i = 0; i < n; i++) {
      let sum = 0, big = 0;
      for (let j = 0; j < 4; j++) { const q = Math.round(sw[i * 4 + j] * norm * 255); out[o + i * 4 + j] = q; sum += q; if (q > out[o + i * 4 + big]) big = j; }
      out[o + i * 4 + big] += 255 - sum;      // 합이 정확히 1이 되게 가장 큰 값에서 맞춘다
    }
    o += n * 4;
  });
  return out.buffer;
}

/* ---------- 읽어 오기 (종류마다 한 번) ---------- */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
/** fresh: 파일을 쓰지 않고 뼈 영향을 새로 계산한다 */
export function loadType(id, fresh = false) {
  if (!cache.has(id)) {
    const bin = fresh ? null : fetch(BASE + id + '.skin.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    cache.set(id, Promise.all([loader.loadAsync(BASE + id + '.glb'), bin]).then(([gltf, skinBuf]) => {
      let near = null, far = null;
      gltf.scene.traverse((o) => { if (o.isMesh) { if (o.name === 'far') far = o; else near = o; } });
      for (const geo of [near.geometry, far.geometry]) {       // 넓이가 없는 면에서 나온 길이 0 법선은 화면에 검은 얼룩을 만든다 (블룸이 번지게 한다)
        const nr = geo.attributes.normal.array;
        for (let i = 0; i < nr.length; i += 3) if (!(Math.abs(nr[i]) + Math.abs(nr[i + 1]) + Math.abs(nr[i + 2]) > 1e-6)) nr[i + 1] = 1;
      }
      const A = analyze(far.geometry.attributes.position.array);
      if (!readSkin(skinBuf, near.geometry, far.geometry)) {
        const Wf = skin(far.geometry, A);
        smooth(far.geometry, Wf, 10);
        const Wn = transfer(near.geometry, far.geometry, Wf, A.H);
        smooth(near.geometry, Wn, 3);
        pack(far.geometry, Wf); pack(near.geometry, Wn);
      }
      const src = slim(near.material);      // 성능이 낮은 기기에서는 그림을 줄인다 (js/quality.js)
      for (const t of [src.map, src.normalMap, src.roughnessMap]) if (t) t.anisotropy = 4;
      const inv = A.J.map((j) => new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z));
      return { id, A, near: near.geometry, far: far.geometry, src, inv, scale: TYPES[id].h * SIZE / A.H };
    }));
  }
  return cache.get(id);
}

/* ---------- 발밑 둥근 그림자 ----------
 * 풍경으로 서 있는 시민은 진짜 그림자 대신 이것을 쓴다 (look.blob). 그림자를 만들려고 사람을 한 번 더 그리지 않아도 된다. */
let blobGeo = null, blobMat = null;
function makeBlob(r) {
  if (!blobMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(0.55, 'rgba(0,0,0,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.set(r, 1, r * 0.86);
  m.position.y = 0.035;
  m.renderOrder = 2;
  return m;
}

/* 앉는 자세 표 (R13). th: 허벅지(앞으로 들면 -), kn: 무릎 굽힘, ft: 발목, out: 다리 벌림, lean: 상체 숙임, head: 고개,
 * arm: [들기, 벌리기, 안쪽 돌리기, 팔꿈치, 아래팔 돌리기] (없으면 팔은 그대로), back: 엉덩이를 뒤로 옮기는 양(키 비율) */
export const SIT_POSE = {
  sit: { th: -1.5, kn: 1.5, ft: 0.05, out: 0.07, lean: 0.04, head: 0.02, arm: [-0.42, 0.16, 0, 0.95, 0.35], back: 0.12 },      // 벤치: 무릎 90도, 손은 무릎 위
  sittable: { th: -1.5, kn: 1.5, ft: 0.05, out: 0.08, lean: 0.22, head: 0.04, arm: [-0.42, 0.1, 0.45, 1.5, 0.15], back: 0.1 },      // R14 탁자에 앉기: 팔뚝을 탁자 위에
  sitroof: { th: -1.5, kn: 0.22, kn2: 0.32, ft: -0.25, out: 0.13, lean: -0.18, head: 0.1, arm: [0.55, 0.32, 0, 0.12, 0.15], back: 0.05 },
  sitstep: { th: -1.25, kn: 1.85, ft: 0.15, out: 0.1, lean: 0.32, head: -0.12, arm: [-0.7, 0.16, 0.25, 1.75, 0.3], back: 0.1 },      // 계단: 발은 아랫칸, 팔꿈치를 무릎에
  sitedge: { th: -1.5, kn: 1.35, ft: 0.25, out: 0.08, lean: 0.06, head: 0.12, arm: [0.12, 0.38, 0, 0.25, 0.2], back: 0.06 },     // 끝: 다리를 늘어뜨리고 두 손은 옆을 짚는다
  sitcross: { th: -1.45, kn: 2.3, ft: 0.4, out: 0.85, lean: 0.12, head: 0.05, arm: [-0.45, 0.2, 0.25, 1.0, 0.4], back: 0.02, up: 0.06 },      // 양반다리
  sithug: { th: -2.45, kn: 2.55, ft: 0.35, out: 0.14, lean: 0.3, head: 0.15, arm: [-0.55, 0.05, 0.85, 1.45, 0.6], back: 0.06, up: 0.04 },    // 무릎 감싸기
  sitlean: { th: -1.52, th2: -2.05, kn: 0.04, kn2: 2.05, ft: 0.35, out: 0.12, lean: -0.24, head: 0.05, arm: [0.62, 0.3, 0, 0.1, 0.15], back: 0.1, up: 0.06 },      // 뒤로 손 짚고 기대기: 뻗은 다리는 발뒤꿈치까지 바닥에, 다른 무릎은 세운다 (R14)
};
const SIT_KINDS = new Set(Object.keys(SIT_POSE));
export const FLOOR_SITS = ['sitcross', 'sithug', 'sitlean'];

/* ---------- 한 사람 ---------- */
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _e = new THREE.Euler();
const viewer = new THREE.Vector3(0, 1e6, 0), viewDir = new THREE.Vector3();
/** 카메라 위치와 보는 방향을 알려 준다 (가까운 사람만 자세한 모델로 그리고, 카메라 뒤쪽에 있는 사람은 그리지 않으려고) */
export function setViewer(p, dir) { viewer.copy(p); if (dir) viewDir.copy(dir); }
const HERO_NEAR = QUALITY.light ? 7.5 : 1e6;      // 주인공은 늘 자세한 모델. 성능이 낮은 기기에서는 카메라가 가까울 때만

/**
 * look: { type: '01'~'07', scale }
 * 돌려주는 값은 js/avatar.js 의 makeAvatar 와 같은 모양(group, update, setMode, play, busy)이라 바꿔 끼울 수 있다.
 */
export function makePerson(look = {}) {
  const g = new THREE.Group();
  const st = { phase: Math.random() * 6, emote: null, et: 0, dur: 1, moveK: 0, mode: null, speed: 0, t: Math.random() * 20, last: null, ready: false, jumpY: 0, lieK: 0, hitT: 9 };
  const P = {};   // 지금 자세 (부드럽게 따라가는 값)
  let bones = null, nearMesh = null, farMesh = null, T = null, rig = null, C = null, Ci = null;
  const V = (VARIANTS[look.type || '01'] || [{}])[look.variant || 0] || {};
  const k0 = (look.scale || 1) * (V.k || 1);

  loadType(look.type || '01').then((type) => {
    T = type;
    rig = new THREE.Group();
    rig.scale.set(T.scale * k0 * (V.w || 1), T.scale * k0, T.scale * k0 * (V.w || 1));
    g.add(rig);
    bones = T.A.J.map(() => new THREE.Bone());
    bones.forEach((b, i) => {
      const p = PARENT[i];
      if (p < 0) { b.position.copy(T.A.J[i]); rig.add(b); } else { b.position.subVectors(T.A.J[i], T.A.J[p]); bones[p].add(b); }
    });
    const skeleton = new THREE.Skeleton(bones, T.inv);
    const material = new THREE.MeshStandardMaterial({ map: T.src.map, normalMap: T.src.normalMap, roughnessMap: T.src.roughnessMap, metalness: 0, roughness: 1 });
    nearMesh = new THREE.SkinnedMesh(T.near, material);
    farMesh = new THREE.SkinnedMesh(T.far, material);
    for (const m of [nearMesh, farMesh]) { m.castShadow = !look.blob; m.receiveShadow = true; m.frustumCulled = false; rig.add(m); m.bind(skeleton, new THREE.Matrix4()); }
    nearMesh.visible = false;
    if (look.blob) g.add(makeBlob(0.42 * SIZE * k0));
    if (V.colors) recolor(material, T.id, V.colors, T.A.H);
    for (const kind of V.acc || []) bones[HEAD].add(makeHeadwear(kind, T.A, V));
    if (look.gear === 'guitar') {
      const H = T.A.H, gt = makeGuitar();
      gt.scale.setScalar(0.92 * SIZE / (T.scale * k0));
      gt.position.set(-0.05 * H, -0.125 * H, T.A.head.noseZ - T.A.J[CHEST].z + 0.02 * H);
      gt.rotation.set(-0.1, 0, -1.22);
      bones[CHEST].add(gt);
    }
    C = [0, 1].map((k) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (k ? 1 : -1) * T.A.side.armA[k]));   // 벌린 팔 → 수직으로 내린 팔
    Ci = C.map((c) => c.clone().invert());
    api.material = material;
    api.bones = bones; api.type = T; api.unit = 1 / (T.scale * k0);      // unit: 1m 가 모델 단위로 얼마인지 (뼈에 소품을 붙일 때)
    st.ready = true;
    if (api.onReady) api.onReady(api);
  });

  /* 팔 한쪽: pitch(앞으로 들기 -), out(옆으로 벌리기 +), yaw(안쪽으로 돌리기 +), flex(팔꿈치 굽힘 +), roll(아래팔 안쪽으로 +) */
  function setArm(k, pitch, out, yaw, flex, roll) {
    const s = k ? -1 : 1, a = k ? ARM_R : ARM_L;
    _qa.setFromEuler(_e.set(pitch, -s * yaw, s * out, 'YXZ'));
    bones[a].quaternion.copy(_qa).multiply(C[k]);
    _qb.setFromEuler(_e.set(-flex, -s * roll, 0, 'YXZ'));
    bones[a + 1].quaternion.copy(Ci[k]).multiply(_qb).multiply(C[k]);
  }
  const ease = (key, target, k) => { P[key] = P[key] === undefined ? target : mix(P[key], target, k); return P[key]; };

  const api = {
    group: g, state: st, look, material: null, onReady: null,
    track: null,      // 이 사람이 다른 묶음 안에 들어 있을 때, 실제로 움직이는 자리(Vector3)를 넣어 주면 발걸음을 거기에 맞춘다
    play(name, dur) { st.emote = name; st.et = 0; st.dur = dur || { wave: 1.6, bow: 1.3, clap: 1.6, jump: 0.55 }[name] || 1; },
    setMode(m) { st.mode = m; },
    busy() { return !!st.emote; },
    strum() { st.hitT = 0; },
    update(dt, moving, beatPhase = 0) {
      if (!st.ready) return;
      if (!Number.isFinite(beatPhase)) beatPhase = 0;      // 음악이 시작되기 전에는 박자 값이 없다
      if (!Number.isFinite(dt)) dt = 0;
      /* 실제로 움직인 빠르기에 발걸음을 맞춘다 (발이 미끄러져 보이지 않게) */
      const gp = api.track || g.position;
      if (st.last) { const sp = Math.hypot(gp.x - st.last.x, gp.z - st.last.z) / Math.max(dt, 1e-4); st.speed = mix(st.speed, Math.min(sp, 6), Math.min(1, dt * 8)); } else st.last = new THREE.Vector3();
      st.last.copy(gp);
      const d2 = gp.distanceToSquared(viewer), near = d2 < (look.hero ? HERO_NEAR * HERO_NEAR : NEAR_DIST * NEAR_DIST);
      // 카메라가 보는 쪽에서 크게 벗어난 시민은 그리지 않는다 (가까이 있거나 주인공이면 늘 그린다)
      let show = true;
      if (!look.hero && d2 > 49 && viewDir.lengthSq() > 0) show = ((gp.x - viewer.x) * viewDir.x + (gp.y - viewer.y) * viewDir.y + (gp.z - viewer.z) * viewDir.z) > 0.3 * Math.sqrt(d2);
      nearMesh.visible = show && near; farMesh.visible = show && !near;
      st.t += dt;
      if (!show) { if (moving) st.phase += dt * 4; return; }      // 안 보이는 동안은 자세를 계산하지 않는다
      st.moveK = mix(st.moveK, moving ? 1 : 0, Math.min(1, dt * 7));
      const legLen = T.A.H * 0.5 * T.scale * k0, run = sstep(2.2, 3.4, st.speed);
      const stride = mix(1.55, 2.3, run) * legLen * (look.strideK || 1);   // 두 걸음 길이 (strideK: 빨리 움직이는 주인공의 발이 너무 바쁘지 않게)
      if (moving) st.phase += (Math.max(st.speed, 0.4) / stride) * Math.PI * 2 * dt;
      const ph = st.phase, mk = st.moveK, still = 1 - mk, k = Math.min(1, dt * 9);
      const b = Math.sin(beatPhase * Math.PI * 2), b2 = Math.sin(beatPhase * Math.PI * 4);
      const breath = Math.sin(st.t * 1.5), sway = Math.sin(st.t * 0.45 + st.phase);

      /* 기본: 걷기와 서 있기를 섞는다 */
      const amp = mix(0.42, 0.75, run) * mk;
      const fL = Math.sin(ph), fR = -fL;                                 // 다리가 앞으로 나간 정도
      let thL = -fL * amp, thR = -fR * amp;
      let knL = (0.12 + Math.max(0, Math.cos(ph)) * mix(0.85, 1.35, run)) * mk, knR = (0.12 + Math.max(0, -Math.cos(ph)) * mix(0.85, 1.35, run)) * mk;
      let ftL = (-knL * 0.25 + fL * 0.18) * mk, ftR = (-knR * 0.25 + fR * 0.18) * mk;
      let legOut = 0.035;
      let aPL = fL * mix(0.38, 0.8, run) * mk, aPR = fR * mix(0.38, 0.8, run) * mk;   // 팔은 다리와 반대로
      let aOL = 0.1, aOR = 0.1, aYL = 0, aYR = 0, aRL = 0.15, aRR = 0.15;
      let aFL = mix(0.18, mix(0.3, 1.2, run) + Math.max(0, -fL) * 0.25, mk), aFR = mix(0.18, mix(0.3, 1.2, run) + Math.max(0, -fR) * 0.25, mk);
      let hipY = -Math.abs(Math.sin(ph)) * 0.022 * T.A.H * mk, hipTwist = fL * 0.09 * mk, hipRoll = Math.cos(ph) * 0.03 * mk + sway * 0.012 * still;
      let lean = mix(0.02, mix(0.05, 0.16, run), mk), chestTwist = -fL * 0.13 * mk, chestX = breath * 0.008;
      let headX = -lean * 0.6, headY = sway * 0.06 * still, lift = 0;

      if (st.mode === 'dance' && still > 0.5) {
        aPL = -0.9 + b * 0.5; aPR = -0.9 - b * 0.5; aFL = 1.3 + b2 * 0.3; aFR = 1.3 - b2 * 0.3; aOL = 0.35; aOR = 0.35;
        hipTwist = b * 0.22; chestTwist = -b * 0.3; hipRoll = b * 0.07; lift = -Math.abs(b2) * 0.03 * T.A.H; knL = knR = 0.25 + Math.abs(b2) * 0.3; thL = thR = -0.14 - Math.abs(b2) * 0.14; headX = b2 * 0.07;
      } else if (st.mode === 'play' && still > 0.5) {
        const hit = Math.max(0, 1 - st.hitT * 5);      // 방금 소리를 낸 순간 (주인공이 직접 연주할 때)
        if (look.gear === 'keys') { aPL = aPR = -0.42 + b2 * 0.03; aOL = aOR = 0.14; aFL = 1.2 + b * 0.06 - hit * 0.1; aFR = 1.2 - b * 0.06 - hit * 0.1; aRL = aRR = 0.12; headX = 0.16 + b * 0.03; lean = 0.07; }
        else if (look.gear === 'wind') { aPL = -0.75; aPR = -0.55; aOL = aOR = 0.18; aYL = aYR = 0.42; aFL = 1.55; aFR = 1.35; aRL = aRR = 0.3; headX = 0.05 + b * 0.03; }      // 두 손을 입 앞으로
        else if (look.gear === 'gayageum') { aPL = aPR = -0.55 + b2 * 0.03; aOL = 0.32; aOR = 0.2; aYL = aYR = 0.3; aFL = 0.75 - hit * 0.1; aFR = 0.8 + b * 0.08 - hit * 0.1; aRL = aRR = 0.4; headX = 0.3; lean = 0.18; }      // 바닥에 앉아 무릎 앞 줄 위에 두 손
        else if (look.gear === 'flute') { aPL = -0.7; aOL = 0.1; aYL = 1.1; aFL = 1.9; aRL = 0.3; aPR = -0.9; aOR = 0.95; aYR = 0.65; aFR = 1.2; aRR = 0.4; headX = 0.02 + b * 0.02; headY = -0.18; }      // 대금: 두 손을 입 오른쪽으로
        else if (look.gear === 'violin') { aPL = -1.3; aOL = 0.5; aYL = 0.15; aFL = 1.1; aRL = -0.4; aPR = -0.75 + b * 0.12; aOR = 0.55 + b * 0.25; aYR = 0.4; aFR = 1.15 + b * 0.35 + hit * 0.1; aRR = 0.6; headX = 0.18; headY = 0.25; }      // 바이올린: 왼손은 목, 오른손은 활
        else if (look.gear === 'janggu') { aPL = aPR = -0.55; aOL = aOR = 0.3; aFL = 1.0 - hit * 0.45; aFR = 1.0 - hit * 0.45 * (b > 0 ? 1 : 0.4); aRL = aRR = 0.1; headX = 0.18; lean = 0.12; }      // 바닥에 앉아 앞에 놓인 장구를 친다
        else if (look.gear === 'stick' || look.gear === 'marimba') { aPL = aPR = -0.5; aOL = aOR = 0.16; aFL = 1.2 - hit * 0.45; aFR = 1.2 - hit * 0.45 * (b > 0 ? 1 : 0.4); aRL = aRR = 0.1; headX = 0.12; }
        else { aPL = -0.36; aOL = 0.55; aYL = -0.25; aFL = 1.3; aRL = 0.5; aPR = -0.55; aOR = 0.5; aYR = 0.1; aFR = 1.35 + b2 * 0.12 + hit * 0.15; aRR = 1.0; headX = 0.12 + b * 0.04; }
        chestTwist = b * 0.05; hipRoll = b * 0.03;
      } else if (st.mode === 'paint' && still > 0.5) {
        aPR = -1.25 + b2 * 0.18; aOR = 0.25 + b * 0.2; aFR = 0.45; aRR = 0.2; headX = -0.04;      // 오른손을 들어 그린다
      } else if (st.mode === 'watch' && still > 0.5) {
        headX = -0.06; aFL = 0.25; aFR = 0.25; hipRoll = sway * 0.03;
      } else if (st.mode === 'lookup' && still > 0.5) {
        headX = -0.42; lean = -0.04; headY = sway * 0.1; aFL = 0.22; aFR = 0.22;      // 탑을 올려다본다
      }
      st.hitT += dt;
      st.jumpY = 0;
      st.lieK = mix(st.lieK, st.mode === 'lie' && !moving ? 1 : 0, Math.min(1, dt * 5));
      if (st.lieK > 0.01) {          // 드러눕기: 팔을 벌리고 하늘을 본다
        const q = st.lieK;
        aOL = mix(aOL, 1.15, q); aOR = mix(aOR, 1.15, q); aPL = mix(aPL, 0, q); aPR = mix(aPR, 0, q); aFL = mix(aFL, 0.12, q); aFR = mix(aFR, 0.12, q);
        lean = mix(lean, 0, q); headX = mix(headX, 0, q); hipRoll = mix(hipRoll, 0, q); legOut = mix(legOut, 0.11, q);
      }
      /* 앉기 (R13 넓힘). 모드: 'sit' 벤치·의자 · 'sitstep' 계단·턱(발은 아랫칸) · 'sitedge' 끝에 걸터앉기(다리를 늘어뜨린다)
       *   · 바닥 셋 'sitcross' 양반다리 · 'sithug' 무릎 감싸기 · 'sitlean' 뒤로 손 짚고 기대기 · 'sitroof' 차 지붕 (2026-11-16)
       * 가야금·장구는 바닥에 양반다리로 앉아 연주한다. 앉는 높이는 api.seatH (선 자리 기준, m) */
      const playSit = st.mode === 'play' && (look.gear === 'gayageum' || look.gear === 'janggu');
      const sitKind = playSit ? 'sitcross' : SIT_KINDS.has(st.mode) ? st.mode : null;
      st.sitK = mix(st.sitK || 0, sitKind && !moving ? 1 : 0, Math.min(1, dt * 6));
      if (sitKind) st.sitKind = sitKind;
      const sk = st.sitKind || 'sit', roofSit = sk === 'sitroof';
      if (st.sitK > 0.01) {
        const q = st.sitK, P0 = SIT_POSE[sk], swing = sk === 'sitedge' ? Math.sin(st.t * 1.3) * 0.14 : 0;
        thL = mix(thL, P0.th, q); thR = mix(thR, P0.th2 ?? P0.th, q);
        knL = mix(knL, P0.kn + swing, q); knR = mix(knR, (P0.kn2 ?? P0.kn) - swing, q);
        ftL = mix(ftL, P0.ft, q); ftR = mix(ftR, P0.ft, q);
        legOut = mix(legOut, P0.out, q);
        lean = mix(lean, P0.lean, q); headX = mix(headX, P0.head, q); hipRoll = mix(hipRoll, 0, q); hipTwist = mix(hipTwist, 0, q); chestTwist = mix(chestTwist, 0, q);
        if (P0.arm && st.mode !== 'play') {
          const A0 = P0.arm;
          aPL = mix(aPL, A0[0], q); aPR = mix(aPR, A0[0], q); aOL = mix(aOL, A0[1], q); aOR = mix(aOR, A0[1], q);
          aYL = mix(aYL, A0[2], q); aYR = mix(aYR, A0[2], q); aFL = mix(aFL, A0[3], q); aFR = mix(aFR, A0[3], q); aRL = mix(aRL, A0[4], q); aRR = mix(aRR, A0[4], q);
        }
        hipY = mix(hipY, 0, q);
      }
      if (st.emote) {
        st.et += dt;
        const e = st.et / st.dur, env = Math.sin(Math.min(1, e) * Math.PI);
        if (st.emote === 'jump') { st.jumpY = env * 0.95; aPL = aPR = -2.5; aOL = aOR = 0.25; aFL = aFR = 0.2; knL = knR = env * 0.55; thL = thR = -env * 0.3; }
        if (st.emote === 'clap') { const c = Math.sin(st.et * 15) * 0.5 + 0.5; aPL = aPR = -0.8; aOL = aOR = 0.1; aYL = aYR = 0.08; aFL = aFR = 1.4; aRL = aRR = 0.2 + c * 0.2; headX = -0.03; }
        if (st.emote === 'wave') { aPR = -0.35; aOR = 2.2; aFR = 0.9 + Math.sin(st.et * 11) * 0.45; aRR = 0; headX = -0.05; headY = -0.12; }
        if (st.emote === 'bow') { lean += env * 0.6; headX += env * 0.25; }
        if (e >= 1) st.emote = null;
      }

      /* 뼈에 넣기 */
      const kk = st.emote ? Math.min(1, dt * 14) : k;
      const H = bones[HIPS];
      H.position.y = T.A.J[HIPS].y + ease('hipY', hipY + lift, k);
      H.rotation.set(ease('lean', lean, k) * 0.5, ease('hipTwist', hipTwist, k), ease('hipRoll', hipRoll, k));
      bones[SPINE].rotation.set(P.lean * 0.5, 0, -P.hipRoll * 0.6);
      bones[CHEST].rotation.set(ease('chestX', chestX, k), ease('chestTwist', chestTwist, k) - P.hipTwist, -P.hipRoll * 0.4);
      bones[NECK].rotation.set(ease('headX', headX, kk) * 0.5, ease('headY', headY, k) * 0.5 - P.chestTwist * 0.5, 0);
      bones[HEAD].rotation.set(P.headX * 0.5, P.headY * 0.5 - P.chestTwist * 0.5, 0);
      bones[LEG_L].rotation.set(ease('thL', thL, k) - P.lean * 0.5, 0, -legOut - P.hipRoll);
      bones[LEG_R].rotation.set(ease('thR', thR, k) - P.lean * 0.5, 0, legOut - P.hipRoll);
      bones[SHIN_L].rotation.x = ease('knL', knL, k); bones[SHIN_R].rotation.x = ease('knR', knR, k);
      bones[FOOT_L].rotation.x = ease('ftL', ftL, k); bones[FOOT_R].rotation.x = ease('ftR', ftR, k);
      setArm(0, ease('aPL', aPL, kk), ease('aOL', aOL, kk), ease('aYL', aYL, kk), ease('aFL', aFL, kk), ease('aRL', aRL, kk));
      setArm(1, ease('aPR', aPR, kk), ease('aOR', aOR, kk), ease('aYR', aYR, kk), ease('aFR', aFR, kk), ease('aRR', aRR, kk));
      /* 뛰기와 눕기는 몸 전체를 옮긴다 (누우면 등을 대고 머리가 뒤로 간다) */
      const tall = T.A.H * T.scale * k0;
      rig.rotation.x = -st.lieK * Math.PI / 2;
      // 앉으면 엉덩이가 앉을 자리(벤치 0.45m, 지붕 0m — 둘 다 이 사람이 선 자리 기준)에 닿도록 몸 전체를 내린다. 엉덩이 바닥은 엉덩이 관절보다 키의 약 4% 아래
      const hipM = T.A.J[HIPS].y * T.scale * k0, seatH = roofSit || playSit ? 0 : (api.seatH != null ? api.seatH : 0.45);
      const sitDrop = (st.sitK || 0) * Math.max(0, hipM - seatH - (0.04 + (SIT_POSE[sk].up || 0)) * tall);      // up: 바닥에 앉을 때 접은 다리가 땅에 묻히지 않게 엉덩이를 조금 올린다
      rig.position.set(0, st.jumpY + st.lieK * 0.08 * tall - sitDrop, st.lieK * 0.5 * tall - (st.sitK || 0) * SIT_POSE[sk].back * tall);
    },
  };
  return api;
}
