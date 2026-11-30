import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const deg = (d) => d * Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mod = (a, n) => ((a % n) + n) % n;
/** a - b 를 -PI~PI 로 접은 값 */
export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/** 각도 a(라디안), 반지름 r 의 바닥 좌표. 남쪽이 +z */
export const polar = (r, a, y = 0) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
/** 로컬 +z 가 중심을 보게 하는 y 회전 */
export const faceCenter = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const faceOut = (a) => Math.atan2(Math.cos(a), Math.sin(a));

/* 밤낮에 따라 밝기가 바뀌는 재질 모음 */
export const env = { night: 0, glow: [], signs: [] };
const mats = new Map();
export function mat(color, flat = false) {
  const k = color + '|' + flat;
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, flatShading: flat }));
  return mats.get(k);
}
export function glowMat(emissive, base = 2, day = 0, color = 0x15161a) {
  const m = new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: day });
  env.glow.push({ m, base, day });
  return m;
}
export function signMat(map, day = 0.9, night = 1.35) {
  const m = new THREE.MeshBasicMaterial({ map });
  env.signs.push({ m, day, night });
  return m;
}
/** 밤의 발광 세기 전체 배율 (맵 전체의 빛을 한 번에 줄이고 늘린다) */
const NIGHT_GLOW = 0.6;
export function applyNight(k) {
  env.night = k;
  for (const g of env.glow) g.m.emissiveIntensity = lerp(g.day, g.base * NIGHT_GLOW, k);
  for (const s of env.signs) s.m.color.setScalar(lerp(s.day, s.night * 0.62, k));   // 전광판은 밤에 은은하게
}

export function add(parent, geo, material, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  if (o.s) m.scale.setScalar(o.s);
  m.castShadow = !!o.cast;
  m.receiveShadow = !!o.recv;
  parent.add(m);
  return m;
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
export function setInst(im, i, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) {
  _q.setFromAxisAngle(_Y, ry);
  _m4.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  im.setMatrixAt(i, _m4);
}

export const DISPLAY_FONT = '"Jua","Noto Sans KR",sans-serif';

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** 글자가 들어간 캔버스 텍스처. vertical 이면 세로쓰기 */
export function textTex(text, o = {}) {
  const { w = 256, h = 64, bg = '#12141c', fg = '#ffffff', size = 0, vertical = false, glow = true, border = null, radius = 8 } = o;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, w, h, radius); g.fill(); }
  if (border) { g.strokeStyle = border; g.lineWidth = 4; roundRect(g, 4, 4, w - 8, h - 8, radius); g.stroke(); }
  g.fillStyle = fg;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (glow) { g.shadowColor = fg; g.shadowBlur = Math.min(w, h) * 0.16; }
  const chars = [...text];
  if (vertical) {
    const s = size || Math.min(w * 0.78, (h - 12) / chars.length * 0.95);
    g.font = `${s}px ${DISPLAY_FONT}`;
    const step = (h - 12) / chars.length;
    chars.forEach((ch, i) => g.fillText(ch, w / 2, 6 + step * (i + 0.5)));
  } else {
    let s = size || h * 0.62;
    g.font = `${s}px ${DISPLAY_FONT}`;
    const tw = g.measureText(text).width;
    if (tw > w - 20) { s *= (w - 20) / tw; g.font = `${s}px ${DISPLAY_FONT}`; }
    g.fillText(text, w / 2, h / 2 + s * 0.04);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function canvasTex(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c, g: c.getContext('2d'), t };
}

export function wrapText(g, text, x, y, maxW, lh, maxLines = 6) {
  let line = '', yy = y, n = 0;
  for (const ch of text) {
    if (ch === '\n' || g.measureText(line + ch).width > maxW) {
      g.fillText(line, x, yy); yy += lh; n++;
      if (n >= maxLines) return yy;
      line = ch === '\n' ? '' : ch;
    } else line += ch;
  }
  if (line) { g.fillText(line, x, yy); yy += lh; }
  return yy;
}
