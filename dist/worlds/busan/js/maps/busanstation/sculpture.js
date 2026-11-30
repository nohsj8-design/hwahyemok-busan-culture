import * as THREE from 'three';

/*
 * 부산역 광장의 나무 조형 (공예의 상징). 코드로 짓는다.
 * 모양은 모두 "흐르는 나무 띠(리본)" 하나로 만든다: 곡선을 따라 납작한 타원 단면을 밀고, 폭과 비틀림을 곡선 위치마다 바꾼다.
 * 브랜드 필름 20번의 깎여 나오는 나무결처럼 부드럽게 휘어 오르는 형태. 밤에 아주 은은하게 따뜻한 빛을 머금는다(자체 발광 조금).
 */

/** 나무결 그림 (꿀색 바탕에 결 무늬). 한 번만 만들어 모든 조형이 같이 쓴다 */
let woodTex = null;
function woodTexture() {
  if (woodTex) return woodTex;
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#b97f47'; g.fillRect(0, 0, W, H);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // 결: 가로로 길게 흐르는 줄. 굵기·밝기를 조금씩 다르게, 사인 곡선으로 살짝 일렁이게
  for (let i = 0; i < 90; i++) {
    const y0 = r() * H, amp = 3 + r() * 9, f = 1 + r() * 2.5, ph = r() * 6.28, lw = 0.6 + r() * 2.6;
    const dark = r() < 0.65;
    g.strokeStyle = dark ? `rgba(92,52,22,${0.18 + r() * 0.3})` : `rgba(236,190,128,${0.15 + r() * 0.25})`;
    g.lineWidth = lw; g.beginPath();
    for (let x = 0; x <= W; x += 8) { const y = y0 + Math.sin((x / W) * 6.28 * f + ph) * amp; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }
  // 옹이 두어 개
  for (let k = 0; k < 3; k++) {
    const x = r() * W, y = r() * H;
    for (let j = 6; j > 0; j--) { g.strokeStyle = `rgba(80,42,16,${0.12 + j * 0.03})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, j * 5, j * 2.2, 0, 0, 6.28); g.stroke(); }
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.anisotropy = 4;
  return woodTex;
}

export function woodMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.42, metalness: 0, emissive: 0x7a3c10, emissiveIntensity: 0.12, emissiveMap: woodTexture(), flatShading: true });
  // 모서리에 빛이 맺히게: 보는 방향과 면이 비스듬할수록(윤곽 쪽) 따뜻한 빛을 조금 더한다 (끌로 깎은 면의 가장자리가 반짝이는 느낌)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: new THREE.Color(0xffb468).multiplyScalar(0.55) };
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 uRim;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);\n  totalEmissiveRadiance += uRim * rimF * diffuseColor.rgb * 1.6;');
  };
  m.customProgramCacheKey = () => 'wood-rim';
  return m;
}

/**
 * 흐르는 띠. pts: 곡선이 지나는 점들, width(t)/twist(t): 0~1 위치마다 폭(m)·비틀림(라디안), thick: 두께(m)
 */
export function ribbon(pts, { width = () => 0.6, twist = () => 0, thick = 0.16, steps = 90, seg = 10, up = new THREE.Vector3(0, 1, 0), solid = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  const pos = [], uv = [], idx = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), ref = up.clone();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, P); curve.getTangentAt(t, T);
    // 기준 방향: 위쪽을 곡선에 수직으로 맞춘 것 (곡선이 거의 수직이면 앞쪽을 쓴다)
    const rv = Math.abs(T.dot(ref)) > 0.92 ? ALT : ref;
    N.copy(rv).addScaledVector(T, -T.dot(rv)).normalize();
    B.crossVectors(T, N).normalize();
    const tw = twist(t), cw = Math.cos(tw), sw = Math.sin(tw);
    const n2 = N.clone().multiplyScalar(cw).addScaledVector(B, sw), b2 = B.clone().multiplyScalar(cw).addScaledVector(N, -sw);
    const hw = Math.max(0.02, width(t) / 2), th = typeof thick === 'function' ? thick(t) : thick;
    const ht = solid ? Math.max(0.02, th / 2) : Math.min(hw, th / 2) * (0.35 + 0.65 * Math.min(1, hw / 0.25));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const x = Math.cos(a) * hw, y = Math.sin(a) * ht;
      pos.push(P.x + b2.x * x + n2.x * y, P.y + b2.y * x + n2.y * y, P.z + b2.z * x + n2.z * y);
      uv.push((t * len) / 2.2, j / seg);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (solid) {      // 양 끝 뚜껑
    for (const [ring, flip] of [[0, true], [steps, false]]) {
      const c = pos.length / 3, base = ring * (seg + 1); let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j < seg; j++) { cx += pos[(base + j) * 3]; cy += pos[(base + j) * 3 + 1]; cz += pos[(base + j) * 3 + 2]; }
      pos.push(cx / seg, cy / seg, cz / seg); uv.push(0, 0.5);
      for (let j = 0; j < seg; j++) idx.push(...(flip ? [c, base + j + 1, base + j] : [c, base + j, base + j + 1]));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ALT = new THREE.Vector3(0, 0, 1);
const bell = (t) => Math.sin(Math.PI * t);

/** 파도 (광장의 중심 상징, 높이 약 9m): 바닥에서 두꺼운 날이 감아 오르다 머리가 앞으로 말려 떨어진다. 안쪽에 작은 날이 함께 감긴다 */
export function waveForm() {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18, a = t * Math.PI * 2.1, r = 2.4 * (1 - t * 0.55);
    pts.push(V(Math.cos(a) * r, 0.3 + t * 7.6, Math.sin(a) * r));
  }
  pts.push(V(1.6, 8.6, 0.6), V(2.6, 8.4, 1.5), V(3.1, 7.4, 2.0));      // 파도 머리가 앞으로 말려 내려온다
  const main = ribbon(pts, { width: (t) => 1.1 + 1.7 * bell(Math.min(1, t * 1.1)), thick: (t) => 0.75 - 0.4 * t, twist: (t) => t * 1.8, steps: 120, seg: 8, solid: true });
  const inner = ribbon([V(-0.9, 0.3, 0.3), V(-0.6, 2.2, -0.7), V(0.5, 3.8, -0.5), V(0.8, 5.2, 0.6), V(0.0, 6.0, 1.1)], { width: (t) => 0.5 + 0.9 * bell(t), thick: (t) => 0.45 - 0.2 * t, twist: (t) => -t * 1.4, steps: 60, seg: 7, solid: true });
  return [main, inner];
}

/** 갈매기 (높이 약 3.8m, 폭 약 6.6m): 두꺼운 기둥에서 넓은 두 날개가 휘어 오른다 */
export function gullForm() {
  const wing = (s) => ribbon([V(0, 2.0, 0), V(s * 1.1, 2.45, 0.1), V(s * 2.1, 2.35, 0.3), V(s * 2.9, 2.9, 0.25), V(s * 3.3, 3.75, -0.1)], { width: (t) => 0.5 + 1.15 * bell(Math.pow(t, 0.8)), thick: (t) => 0.42 - 0.25 * t, twist: (t) => s * (0.45 - t * 1.0), steps: 70, seg: 7, solid: true });
  const post = ribbon([V(0, 0.3, 0), V(0.15, 1.0, 0.05), V(-0.06, 1.6, 0.02), V(0, 2.15, 0)], { width: (t) => 0.75 - t * 0.25, thick: 0.55, twist: (t) => t * 1.2, steps: 24, seg: 8, solid: true });
  return [wing(1), wing(-1), post];
}

/** 꽃잎 (높이 약 3m): 두꺼운 다섯 장이 바닥에서 피어올라 바깥으로 말린다 */
export function petalForm() {
  const out = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3, ca = Math.cos(a), sa = Math.sin(a), h = 2.6 + (k % 2) * 0.45;
    const P = (r, y) => V(ca * r, y, sa * r);
    out.push(ribbon([P(0.2, 0.3), P(0.55, 1.0), P(0.95, 1.8), P(1.15, h * 0.82), P(1.5, h), P(1.9, h * 0.9)], { width: (t) => 0.45 + 1.15 * bell(Math.pow(t, 0.7)), thick: (t) => 0.32 - 0.18 * t, twist: (t) => 1.45 + t * 0.4, steps: 60, seg: 7, solid: true, up: new THREE.Vector3(-sa, 0, ca) }));
  }
  return out;
}

/** 물결 (높이 약 2.2m, 길이 약 5.6m): 낮게 넘실대는 두꺼운 S자 아치 두 겹 */
export function swellForm() {
  const a = ribbon([V(-2.8, 0.3, 0), V(-1.7, 1.8, 0.2), V(-0.4, 2.2, 0), V(0.6, 1.2, -0.2), V(1.7, 1.5, 0), V(2.7, 0.3, 0.2)], { width: (t) => 0.6 + 0.9 * bell(t), thick: 0.4, twist: (t) => 0.4 + t * 2.2, steps: 70, seg: 7, solid: true });
  const b = ribbon([V(-2.2, 0.3, 0.8), V(-1.0, 1.3, 0.9), V(0.2, 1.6, 0.7), V(1.4, 0.9, 0.8), V(2.1, 0.3, 0.7)], { width: (t) => 0.4 + 0.6 * bell(t), thick: 0.3, twist: (t) => -0.6 - t * 1.6, steps: 50, seg: 7, solid: true });
  return [a, b];
}
