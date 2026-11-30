import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * 엔진 공용: 길가 상가 (R07). 판 한 장 대신 부피 있는 상자로 세운다 (등신대처럼 보이지 않게).
 *  - buildShopBlocks: 받은 가게 줄 그림을 건물 하나씩 잘라 상자 앞면에 입힌다.
 *      옆면·뒷면 = 앞면 그림의 가장자리 띠를 깊이만큼 이어 붙인 벽 (R09: 같은 재질·층 띠·창 줄), 지붕 = 난간 + 물탱크·실외기 약간. 높이·깊이·들여쌓기를 섞어 모서리에서 옆면이 보이게.
 *      모든 상자를 한 덩어리로 합쳐 두 번(앞면 그림 / 벽) 그린다.
 *  - buildSigns: 코드로 그린 간판 (가로 간판, 세로 돌출 간판, 1층 차양). 글자는 일반 단어만. 노을·밤에는 은은하게 빛난다.
 *      글자 그림 한 장에 모아 한 번에 그린다.
 *  - boxBuilding: 걸어갈 수 없는 먼 곳의 부피 있는 건물 (아파트·회센터 등). 벽 그림은 창 줄을 코드로 그린다.
 */

const ANISO = 4;

/** 그림을 캔버스로 읽는다 (숨긴 창에서도 멈추지 않게 createImageBitmap) */
async function readImage(url) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
  if (bmp.close) bmp.close();
  return { c, g, W: c.width, H: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
}

/** 그림 한 구간(u0~u1)의 건물 윗선과 벽색을 잰다 */
function measure(img, u0, u1, yA = 0, yB = img.H) {      // yA~yB: 그림 묶음에서 이 건물이 있는 세로 범위 (줄이 여럿인 묶음)
  const x0 = Math.round(u0 * img.W), x1 = Math.round(u1 * img.W), tops = [];
  for (let x = x0; x < x1; x += 2) {
    let y = yA; while (y < yB && img.data[(y * img.W + x) * 4 + 3] < 128) y++;
    tops.push(y);
  }
  tops.sort((a, b) => a - b);
  const top = tops[Math.floor(tops.length * 0.3)] ?? 0;      // 윗선: 옥상 소품이 튀어나온 곳은 빼고 벽이 시작하는 곳 (조금 위쪽)
  // 벽색: 위쪽 절반에서 밝기 가운데쯤인 불투명 점들의 평균 (창은 어둡고 하늘은 투명이라 빠진다)
  const px = [];
  for (let y = top + 4; y < top + (yB - top) * 0.55; y += 3) for (let x = x0 + 3; x < x1 - 3; x += 3) {
    const i = (y * img.W + x) * 4; if (img.data[i + 3] < 200) continue;
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2]; px.push([r * 0.3 + g * 0.6 + b * 0.1, r, g, b]);
  }
  px.sort((a, b) => a[0] - b[0]);
  const mid = px.slice(Math.floor(px.length * 0.45), Math.ceil(px.length * 0.85));
  const col = [0, 0, 0]; for (const p of mid) { col[0] += p[1]; col[1] += p[2]; col[2] += p[3]; }
  const n = Math.max(1, mid.length);
  return { x0, x1, top, bot: yB, wall: col.map((v) => v / n / 255) };
}

/** 옆면용 벽 그림: 흰 벽 + 창 줄 (상자마다 벽색을 곱한다). 한 칸 = 가로 4m × 세로 3.2m. 왼쪽 위 구석은 창 없는 벽(지붕·난간용) */
function sideTexture() {
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, W, H);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const img = g.getImageData(0, 0, W, H), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 14; p[i] += n; p[i + 1] += n; p[i + 2] += n; }      // 벽 질감
  g.putImageData(img, 0, 0);
  // 창: 한 칸 128×128 안에 창 하나 (옆면은 앞면보다 창이 적다)
  for (const [cx, cy] of [[64, 64], [192, 64], [64, 192], [192, 192]]) {
    if (cx === 64 && cy === 64) continue;      // 빈 벽 칸
    g.fillStyle = '#5d6672'; g.fillRect(cx - 26, cy - 34, 52, 60);
    g.fillStyle = 'rgba(190,205,220,0.5)'; g.fillRect(cx - 24, cy - 32, 48, 22);      // 하늘 비침
    g.fillStyle = '#d6d6d6'; g.fillRect(cx - 30, cy + 26, 60, 5);      // 창턱
  }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 124, W, 3);      // 층 띠
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  return t;
}

/* 상자 면 하나 (네 점, 앞에서 보아 반시계) */
function quad(P, N, U, C, I, a, b, c, d, n, uv, col) {
  const o = P.length / 3;
  for (const v of [a, b, c, d]) P.push(v[0], v[1], v[2]);
  for (let k = 0; k < 4; k++) { N.push(n[0], n[1], n[2]); C.push(col[0], col[1], col[2]); }
  for (const t of uv) U.push(t[0], t[1]);
  I.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
function geom(P, N, U, C, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

/**
 * 받은 가게 줄 그림으로 부피 있는 상가를 세운다.
 * o.image: 그림 주소, o.mPerPx: 그림 1px 이 몇 m 인지 (원본 크기 기준), o.blocks: [{ u0, u1, v0?, v1?, h?, x, z, d, rot, flip, y }]
 *   v0~v1: 그림 묶음에서 세로 범위 (아래가 0), h: 앞면 높이(m) — 주면 mPerPx 대신 이 높이에 맞춘다
 *   u0~u1: 그림에서 이 건물이 차지하는 가로 범위(0~1). x,z: 앞면 가운데 아래. rot: 앞면이 보는 방향(기본 PI = -z, 바다 쪽)
 * 돌려줌: Promise<{ group, blocks: [{ x, z, w, h, d, rot, wall }] }> (간판 자리를 정할 때 쓴다)
 */
export async function buildShopBlocks(o) {
  const img = await readImage(o.image), scale = o.mPerPx * (o.srcW || img.W) / img.W;      // 줄인 그림(_2k)을 읽어도 같은 크기
  const ms = o.blocks.map((b) => ({ b, m: measure(img, b.u0, b.u1, b.v1 != null ? Math.round((1 - b.v1) * img.H) : 0, b.v0 != null ? Math.round((1 - b.v0) * img.H) : img.H) }));
  /* 앞면 그림: 건물마다 잘라 한 장에 세로로 쌓는다. 투명한 곳(옥상 소품 사이 하늘)은 벽색으로 채운다 */
  const AW = 1024, rows = ms.map(({ m }) => { const w = m.x1 - m.x0, h = m.bot - m.top; return { w, h, ph: Math.round(AW * h / w) }; });
  const AH = Math.min(8192, rows.reduce((s, r) => s + r.ph + 4, 0));
  const k = AH / rows.reduce((s, r) => s + r.ph + 4, 0);
  const atlas = document.createElement('canvas'); atlas.width = AW; atlas.height = AH;
  const ag = atlas.getContext('2d');
  let ay = 0;
  const uvs = ms.map(({ b, m }, i) => {
    const ph = Math.max(8, Math.floor(rows[i].ph * k));
    const [r, g, bl] = m.wall; ag.fillStyle = `rgb(${r * 255 | 0},${g * 255 | 0},${bl * 255 | 0})`; ag.fillRect(0, ay, AW, ph);
    ag.save();
    if (b.flip) { ag.translate(AW, 0); ag.scale(-1, 1); }
    ag.drawImage(img.c, m.x0, m.top, m.x1 - m.x0, m.bot - m.top, 0, ay, AW, ph);
    ag.restore();
    const v0 = 1 - (ay + ph) / AH, v1 = 1 - ay / AH;
    ay += ph + 4;
    return [v0 + 0.5 / AH, v1 - 0.5 / AH];
  });
  const frontTex = new THREE.CanvasTexture(atlas); frontTex.colorSpace = THREE.SRGBColorSpace; frontTex.anisotropy = ANISO;
  frontTex.generateMipmaps = true; frontTex.minFilter = THREE.LinearMipmapLinearFilter;

  const F = [[], [], [], [], []], S = [[], [], [], [], []], out = [];
  const tint = o.tint || [1, 1, 1];
  const ROOFC = [0.62, 0.6, 0.58], WHITE = [1, 1, 1];
  let sd = o.seed || 3; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  ms.forEach(({ b, m }, i) => {
    const sc = b.h ? b.h / (m.bot - m.top) : scale, w = (m.x1 - m.x0) * sc, h = (m.bot - m.top) * sc, d = b.d || 12, y0 = b.y ?? 0;
    const rot = b.rot ?? Math.PI, cs = Math.cos(rot), sn = Math.sin(rot);
    // 지역 좌표: 앞면이 +z(지역)를 본다. 세계 = 회전 후 (x,z) 로 옮김
    const T = (lx, ly, lz) => [b.x + lx * cs + lz * sn, y0 + ly, b.z - lx * sn + lz * cs];
    const R = (nx, nz) => [nx * cs + nz * sn, 0, -nx * sn + nz * cs];
    const wall = m.wall.map((v, j) => Math.min(1, v * tint[j] * 1.04));
    const [v0, v1] = uvs[i];
    // 앞면 (그림)
    quad(...F, T(-w / 2, 0, 0), T(w / 2, 0, 0), T(w / 2, h, 0), T(-w / 2, h, 0), R(0, 1), [[0, v0], [1, v0], [1, v1], [0, v1]], WHITE);
    // 옆면·뒷면 (R09): 앞면 그림의 가장자리 쪽 세로 띠(벽 재질·층 띠·창 줄)를 잘라 깊이만큼 이어 붙인다. 층 높이가 앞면과 그대로 맞는다
    //   왼쪽 옆면은 앞면 왼쪽 띠(그림 가로 4~28%), 오른쪽 옆면은 오른쪽 띠(72~96%), 뒷면은 가운데 띠
    const sideStrip = (s0, s1, ax, az, bx, bz, n2) => {      // (ax,az)→(bx,bz): 지역 좌표 바닥 선, 띠를 반복
      const L = Math.hypot(bx - ax, bz - az), pw = Math.max(1.5, (s1 - s0) * w), cnt = Math.ceil(L / pw - 0.05);
      for (let q = 0; q < cnt; q++) {
        const t0 = q * pw / L, t1 = Math.min(1, (q + 1) * pw / L), frac = (t1 - t0) * L / pw;
        const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
        const uA = q % 2 ? s1 : s0, uB = q % 2 ? s1 - (s1 - s0) * frac : s0 + (s1 - s0) * frac;      // 하나 건너 하나 뒤집어 이음매가 맞게
        quad(...F, T(p0[0], 0, p0[1]), T(p1[0], 0, p1[1]), T(p1[0], h, p1[1]), T(p0[0], h, p0[1]), n2, [[uA, v0], [uB, v0], [uB, v1], [uA, v1]], WHITE);
      }
    };
    sideStrip(0.72, 0.96, w / 2, 0, w / 2, -d, R(1, 0));
    sideStrip(0.04, 0.28, -w / 2, -d, -w / 2, 0, R(-1, 0));
    sideStrip(0.38, 0.62, w / 2, -d, -w / 2, -d, R(0, -1));
    // 지붕 (빈 벽 칸 = 창 없는 곳)
    const flat = [[0.05, 0.8], [0.2, 0.8], [0.2, 0.95], [0.05, 0.95]];      // 그림 왼쪽 위 빈 벽 칸
    quad(...S, T(-w / 2, h, 0), T(w / 2, h, 0), T(w / 2, h, -d), T(-w / 2, h, -d), [0, 1, 0], flat, ROOFC);
    // 난간 (옆·뒤 세 변, 높이 0.9m, 두께 0.2m) — 앞면 윗선은 그림 속 난간을 그대로 둔다
    const pc = wall.map((v) => v * 0.92), ph = 0.9, pt = 0.2;
    const slab = (ax, az, bx, bz) => {      // 지역 좌표 사각 기둥 (윗면·안쪽면만, 바깥은 벽이 이어진 것처럼)
      const lo = h, hi = h + ph;
      quad(...S, T(ax, lo, az), T(bx, lo, bz), T(bx, hi, bz), T(ax, hi, az), [0, 0, 0], flat, pc);
      quad(...S, T(bx, lo, bz), T(ax, lo, az), T(ax, hi, az), T(bx, hi, bz), [0, 0, 0], flat, pc);
    };
    slab(w / 2 - pt, 0, w / 2 - pt, -d + pt); slab(-w / 2 + pt, -d + pt, -w / 2 + pt, 0); slab(w / 2 - pt, -d + pt, -w / 2 + pt, -d + pt);
    // 옥상 소품: 물탱크(상자)·실외기 (건물마다 0~2개, 뒤쪽에)
    const nb = Math.floor(rnd() * 3);
    for (let q = 0; q < nb; q++) {
      const bw = 1.2 + rnd() * 1.6, bh = 0.9 + rnd() * 1.3, bd = 1.0 + rnd() * 1.2, cx = (rnd() - 0.5) * (w - bw - 1), cz = -d * (0.45 + rnd() * 0.35);
      const cc = rnd() < 0.5 ? [0.82, 0.83, 0.85] : [0.55, 0.6, 0.66];
      boxInto(S, T, R, cx, h, cz, bw, bh, bd, cc, flat);
    }
    out.push({ x: b.x, z: b.z, w, h, d, rot, wall, y: y0 });
  });
  const sideTex = sideTexture();
  const front = new THREE.Mesh(geom(...F), new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.9, metalness: 0, color: o.frontTint ?? 0xffffff, ...(o.selfLit ? { emissive: 0xffffff, emissiveMap: frontTex, emissiveIntensity: o.selfLit } : {}) }));      // selfLit: 그림 속 빛(저녁 창·네온)을 조금 살린다 (역광 쪽)
  const side = new THREE.Mesh(geom(...S), new THREE.MeshStandardMaterial({ map: sideTex, vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
  side.geometry.computeVertexNormals();      // 난간 안팎 면은 법선을 따로 계산
  for (const me of [front, side]) { me.castShadow = true; me.receiveShadow = true; }
  const group = new THREE.Group(); group.add(front, side);
  return { group, blocks: out };
}
function boxInto(S, T, R, cx, y, cz, w, h, d, col, uv) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y + h;
  quad(...S, T(x0, y, z1), T(x1, y, z1), T(x1, y1, z1), T(x0, y1, z1), R(0, 1), uv, col);
  quad(...S, T(x1, y, z0), T(x0, y, z0), T(x0, y1, z0), T(x1, y1, z0), R(0, -1), uv, col);
  quad(...S, T(x1, y, z1), T(x1, y, z0), T(x1, y1, z0), T(x1, y1, z1), R(1, 0), uv, col.map((v) => v * 0.85));
  quad(...S, T(x0, y, z0), T(x0, y, z1), T(x0, y1, z1), T(x0, y1, z0), R(-1, 0), uv, col.map((v) => v * 0.85));
  quad(...S, T(x0, y1, z1), T(x1, y1, z1), T(x1, y1, z0), T(x0, y1, z0), [0, 1, 0], uv, col.map((v) => Math.min(1, v * 1.08)));
}

/* ---------- 간판 ---------- */
const SIGN_COLORS = [      // [바탕, 글자] — 너무 튀지 않는 색만
  ['#1f3a5f', '#ffffff'], ['#b8322a', '#fff6e0'], ['#f4efe2', '#2a2a2a'], ['#2f5d3a', '#fff8e6'], ['#f2b632', '#2b1d10'],
  ['#202124', '#ffd27a'], ['#6b2f4f', '#ffe9f0'], ['#e8e2d4', '#8a2b20'], ['#14524f', '#e9fff8'],
];
/**
 * list: [{ type: 'h'|'v'|'awn', x, y, z, w, h, rot, word, c }]
 *   h: 가로 간판 (벽에 붙음, 앞면이 rot 방향), v: 세로 돌출 간판 (벽에서 튀어나와 양면), awn: 1층 차양 (줄무늬 천, 비스듬히)
 *   c: SIGN_COLORS 번호. 글자는 일반 단어만 (상호·상표 없음)
 * 돌려줌: { mesh, setGlow(k) }
 */
export function buildSigns(list, { font = '"Jua", "Noto Sans KR", sans-serif', glow = 0.5 } = {}) {
  // 글자 그림: 가로 칸(512×128)과 세로 칸(128×512), 차양 무늬 칸을 한 장에
  const cellsH = [], cellsV = [], keyH = new Map(), keyV = new Map();
  for (const s of list) {
    const key = s.word + '|' + (s.c || 0);
    if (s.type === 'h' && !keyH.has(key)) { keyH.set(key, cellsH.length); cellsH.push(s); }
    if (s.type === 'v' && !keyV.has(key)) { keyV.set(key, cellsV.length); cellsV.push(s); }
  }
  const W = 2048, hPerRow = 4, rowsH = Math.ceil(cellsH.length / hPerRow), vPerRow = 16, rowsV = Math.ceil(cellsV.length / vPerRow);
  const H = THREE.MathUtils.ceilPowerOfTwo(rowsH * 128 + rowsV * 512 + 128);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const fit = (text, maxW, size) => { g.font = `${size}px ${font}`; const m = g.measureText(text).width; return m > maxW ? size * maxW / m : size; };
  const uvH = cellsH.map((s, i) => {
    const x = (i % hPerRow) * 512, y = Math.floor(i / hPerRow) * 128, [bg, fg] = SIGN_COLORS[(s.c || 0) % SIGN_COLORS.length];
    g.fillStyle = bg; g.fillRect(x + 2, y + 2, 508, 124);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 4; g.strokeRect(x + 10, y + 10, 492, 108);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${fit(s.word, 440, 84)}px ${font}`; g.fillText(s.word, x + 256, y + 68);
    return [x / W, 1 - (y + 128) / H, (x + 512) / W, 1 - y / H];
  });
  const vy0 = rowsH * 128;
  const uvV = cellsV.map((s, i) => {
    const x = (i % vPerRow) * 128, y = vy0 + Math.floor(i / vPerRow) * 512, [bg, fg] = SIGN_COLORS[(s.c || 0) % SIGN_COLORS.length];
    g.fillStyle = bg; g.fillRect(x + 2, y + 2, 124, 508);
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 4; g.strokeRect(x + 9, y + 9, 110, 494);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...s.word], step = Math.min(110, 470 / chars.length), size = Math.min(96, step * 0.92);
    g.font = `${size}px ${font}`;
    chars.forEach((ch, k) => g.fillText(ch, x + 64, y + 256 + (k - (chars.length - 1) / 2) * step + 4));
    return [x / W, 1 - (y + 512) / H, (x + 128) / W, 1 - y / H];
  });
  // 차양 줄무늬 칸 (맨 아래 128 줄): 색 셋
  const ay = H - 128, AWN = [['#c8423a', '#f6efe4'], ['#2e5f8a', '#f2efe8'], ['#2f6b4a', '#efe8d8']];
  AWN.forEach(([a, b], k) => { for (let x = 0; x < 512; x += 32) { g.fillStyle = (x / 32) % 2 ? b : a; g.fillRect(k * 512 + x, ay, 32, 128); } });
  const uvA = AWN.map((_, k) => [k * 512 / W, 0, (k * 512 + 512) / W, 128 / H]);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = ANISO;

  const parts = [];
  const plane = (w, h, uv) => { const p = new THREE.PlaneGeometry(w, h); const u = p.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, uv[0] + u.getX(i) * (uv[2] - uv[0]), uv[1] + u.getY(i) * (uv[3] - uv[1])); return p; };
  const glowAttr = (geo, k) => { geo.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count).fill(k), 1)); return geo; };
  const boardBack = (w, h, d) => { const b = new THREE.BoxGeometry(w, h, d); const u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.998, 0.004); return b; };      // 간판 몸통 (그림 오른쪽 아래 검은 곳)
  for (const s of list) {
    const m = new THREE.Matrix4().makeRotationY(s.rot ?? Math.PI).setPosition(s.x, s.y, s.z);
    if (s.type === 'h') {
      const key = keyH.get(s.word + '|' + (s.c || 0));
      parts.push(glowAttr(plane(s.w, s.h, uvH[key]).translate(0, 0, 0.13).applyMatrix4(m), 1));
      parts.push(glowAttr(boardBack(s.w + 0.08, s.h + 0.08, 0.24).translate(0, 0, 0.0).applyMatrix4(m), 0));
    } else if (s.type === 'v') {
      // 벽에서 앞쪽으로 튀어나온 판: 판의 면이 벽과 직각 (길을 따라 걷는 사람이 본다), 양면
      const key = keyV.get(s.word + '|' + (s.c || 0)), uv = uvV[key], wv = s.w || 0.9, hv = s.h || 3.2;
      const side = new THREE.Matrix4().makeRotationY(Math.PI / 2);
      parts.push(glowAttr(plane(wv, hv, uv).applyMatrix4(side).translate(0.09, 0, wv / 2 + 0.25).applyMatrix4(m), 1));
      const back = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
      parts.push(glowAttr(plane(wv, hv, uv).applyMatrix4(back).translate(-0.09, 0, wv / 2 + 0.25).applyMatrix4(m), 1));
      parts.push(glowAttr(boardBack(0.16, hv + 0.1, wv + 0.06).translate(0, 0, wv / 2 + 0.25).applyMatrix4(m), 0));
      parts.push(glowAttr(boardBack(0.06, 0.06, 0.3).translate(0, hv / 2 - 0.2, 0.12).applyMatrix4(m), 0));      // 벽에 다는 팔
      parts.push(glowAttr(boardBack(0.06, 0.06, 0.3).translate(0, -hv / 2 + 0.2, 0.12).applyMatrix4(m), 0));
    } else if (s.type === 'awn') {
      const dep = s.d || 1.4, p = plane(s.w, Math.hypot(dep, 0.6), uvA[(s.c || 0) % 3]);
      p.rotateX(-Math.PI / 2 + Math.atan2(0.6, dep)).translate(0, -0.3, dep / 2);      // 벽에서 앞으로 기울어 내려온다
      parts.push(glowAttr(p.applyMatrix4(m), 0.15));
      const valance = plane(s.w, 0.28, uvA[(s.c || 0) % 3]).translate(0, -0.74, dep);      // 앞 드림
      parts.push(glowAttr(valance.applyMatrix4(m), 0.15));
    }
  }
  const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv', 'glow'].includes(k)) p.deleteAttribute(k); return p; }));
  const U = { uGlowK: { value: glow } };
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float glow; varying float vGlowA;\nvoid main() {\n  vGlowA = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uGlowK; varying float vGlowA;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vGlowA * uGlowK;      // 간판 글자·바탕이 은은하게 (네온)');
  };
  mat.customProgramCacheKey = () => 'street-signs';
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = false; mesh.receiveShadow = true;
  return { mesh, setGlow(k) { U.uGlowK.value = k; } };
}

/** 간판 자리 정하기: 상가 상자마다 가로 간판 하나(1~2층 사이), 일부는 2층 위 가로 간판·세로 돌출 간판·1층 차양 */
export function signsForBlocks(blocks, words, { seed = 9, vEvery = 2, awnEvery = 3, upper = 0.4, third = 0 } = {}) {      // third: 3층 간판을 달 확률 (번화가)
  let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const list = [];
  blocks.forEach((b, i) => {
    const cs = Math.cos(b.rot), sn = Math.sin(b.rot);
    const at = (lx, ly, lz) => ({ x: b.x + lx * cs + lz * sn, y: b.y + ly, z: b.z - lx * sn + lz * cs, rot: b.rot });
    const pick = () => words[Math.floor(r() * words.length)];
    const sw = Math.min(b.w * 0.7, 9), off = (r() - 0.5) * (b.w - sw) * 0.6;
    list.push({ type: 'h', ...at(off, 4.35, 0.02), w: sw, h: 1.0, word: pick(), c: Math.floor(r() * 9) });
    if (r() < upper && b.h > 10) list.push({ type: 'h', ...at(-off * 0.5, 7.6, 0.02), w: Math.min(sw * 0.8, 6.5), h: 0.95, word: pick(), c: Math.floor(r() * 9) });
    if (r() < third && b.h > 13) list.push({ type: 'h', ...at(off * 0.3, 10.8, 0.02), w: Math.min(sw * 0.75, 6), h: 0.9, word: pick(), c: Math.floor(r() * 9) });
    if (i % vEvery === 0 && b.h > 9) { const side = r() < 0.5 ? -1 : 1, hv = Math.min(4.6, b.h - 6.5); list.push({ type: 'v', ...at(side * (b.w / 2 - 0.7), 6.2 + hv / 2, 0), w: 0.85, h: hv, word: pick(), c: Math.floor(r() * 9) }); }
    if (i % awnEvery === 1) list.push({ type: 'awn', ...at((r() - 0.5) * b.w * 0.3, 3.3, 0), w: Math.min(b.w * 0.6, 7), d: 1.5, c: Math.floor(r() * 3) });
  });
  return list;
}

/* ---------- 먼 곳의 부피 있는 건물 ---------- */
/** 창 줄 벽 그림. kind: 'apt' (발코니 띠가 있는 아파트), 'office' (창 띠) */
export function windowTexture(kind = 'apt', { wall = '#e9e4da', glass = '#5e6b78', band = '#cfc9bd', seed = 4 } = {}) {
  const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, S, S);
  let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  // 한 장 = 가로 4칸 × 세로 4층 (층 높이 64px)
  for (let fl = 0; fl < 4; fl++) {
    const y = fl * 64;
    if (kind === 'apt') {
      g.fillStyle = glass; g.fillRect(0, y + 14, S, 34);
      for (let x = 0; x < S; x += 64) { g.fillStyle = 'rgba(255,240,215,' + (r() < 0.25 ? 0.5 : 0) + ')'; g.fillRect(x + 4, y + 16, 56, 30); g.fillStyle = wall; g.fillRect(x + 60, y + 10, 4, 42); }
      g.fillStyle = band; g.fillRect(0, y + 44, S, 10);      // 발코니 난간 띠
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y + 44, S, 2);
    } else {
      for (let x = 0; x < S; x += 32) { g.fillStyle = r() < 0.2 ? '#c9b48c' : glass; g.fillRect(x + 4, y + 12, 24, 40); }
      g.fillStyle = band; g.fillRect(0, y + 56, S, 6);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  return t;
}
/**
 * 부피 있는 상자 건물 하나의 모양 (벽 그림이 실제 크기로 되풀이: 가로 cellW m × 세로 floorH*4 m 한 장).
 * 지붕은 그림 구석의 벽 색. 같은 재질끼리 맵이 합쳐 그린다 (mergeStatic).
 */
export function boxBuilding({ w, h, d, x, z, rot = 0, y = 0, cellW = 14, floorH = 2.9, mat }) {
  const geo = new THREE.BoxGeometry(w, h, d), u = geo.attributes.uv, n = geo.attributes.normal;
  for (let i = 0; i < u.count; i++) {
    const ny = n.getY(i), nx = n.getX(i);
    if (Math.abs(ny) > 0.5) { u.setXY(i, 0.02, 0.98); continue; }      // 지붕: 그림 위쪽 벽 색
    const L = Math.abs(nx) > 0.5 ? d : w;
    u.setXY(i, u.getX(i) * L / cellW, u.getY(i) * h / (floorH * 4));
  }
  const me = new THREE.Mesh(geo, mat);
  me.position.set(x, y + h / 2, z); me.rotation.y = rot; me.castShadow = true; me.receiveShadow = true;
  return me;
}
