import * as THREE from 'three';

/*
 * 아지트 (R14, 모든 맵 공통 부품). 반쯤 열린 공간을 코드로 짓는다: 바닥 단·기둥·처마·두께 있는 벽, 가구, 전구 줄, 이름판.
 *  - 불빛은 실제 광원을 늘리지 않고 빛나는 재질(전구 알·갓)로만 표현한다 (성능).
 *  - 가구를 놓으면 앉을 자리(seats)와 탁자(tables)가 함께 모인다 → 엔진의 앉기(js/sit.js)가 쓴다.
 *    seat: { x, z, face, h: 앉는 높이, y: 바닥 높이(없으면 맵 바닥), floor: 바닥 방석이면 true }
 *    table: { x, z, h }
 * 쓰는 법: const K = hangoutKit(group, { y }); K.table(...); K.chair(...); ... → K.seats, K.tables
 * 맵이 엔진에 넘기는 것: M.hangouts = [{ id, name, zone: { x, z, w, d, rot, y0?, y1? }, seats, tables }]
 *   zone 안에 있는 사람끼리는 말풍선이 잘 보이고, 바깥 사람에게는 안의 말풍선이 6m 까지만 보인다 (js/chat.js).
 */
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o });
export const MAT = {
  wood: M(0x9a6a42, { roughness: 0.6 }), woodDark: M(0x5a3a24), woodLight: M(0xc9a074, { roughness: 0.55 }),
  steel: M(0x2c2e33, { roughness: 0.45, metalness: 0.5 }), cream: M(0xefe6d6), fabric: M(0x8a4b3a, { roughness: 0.9 }), fabric2: M(0x3e5a66, { roughness: 0.9 }),
  cushion: M(0xd9a441, { roughness: 0.95 }), plaster: M(0xd8cfc0, { roughness: 0.9 }), stone: M(0x8d877e, { roughness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.25, roughness: 0.1, metalness: 0.2, depthWrite: false }),
  bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd79a).multiplyScalar(1.6) }),      // 빛나는 재질 (광원 아님)
  shade: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb86a, emissiveIntensity: 1.1, roughness: 0.6 }),
  leaf: M(0x3f6b3c, { roughness: 0.9 }), leaf2: M(0x557d45, { roughness: 0.9 }),
};
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function hangoutKit(root, { y = 0 } = {}) {
  const seats = [], tables = [];
  const put = (geo, m, x, yy, z, o = {}) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y + yy, z); if (o.ry) me.rotation.y = o.ry; if (o.rx) me.rotation.x = o.rx; if (o.rz) me.rotation.z = o.rz; me.castShadow = o.cast !== false; me.receiveShadow = true; root.add(me); return me; };
  const box = (w, h, d, m, x, yy, z, o) => put(new THREE.BoxGeometry(w, h, d), m, x, yy + h / 2, z, o);
  const rot = (dx, dz, a) => [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];      // 바라보는 방향 a 기준의 (옆, 앞) → 세상 좌표
  const K = {
    seats, tables, put, box, rot, y,
    /** 둥근 카페 탁자 */
    table(x, z, { r = 0.38, h = 0.74, top = MAT.woodLight } = {}) {
      put(new THREE.CylinderGeometry(r, r, 0.04, 20), top, x, h - 0.02, z);
      put(new THREE.CylinderGeometry(0.035, 0.035, h - 0.04, 8), MAT.steel, x, (h - 0.04) / 2, z, { cast: false });
      put(new THREE.CylinderGeometry(0.22, 0.24, 0.03, 16), MAT.steel, x, 0.015, z, { cast: false });
      tables.push({ x, z, h });
    },
    /** 낮은 탁자 (방석 자리) */
    lowTable(x, z, w = 1.2, d = 0.7, ry = 0) { box(w, 0.05, d, MAT.woodLight, x, 0.3, z, { ry }); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [ox, oz] = rot(sx * (w / 2 - 0.08), sz * (d / 2 - 0.08), ry); box(0.05, 0.3, 0.05, MAT.woodDark, x + ox, 0, z + oz, { cast: false }); } tables.push({ x, z, h: 0.35, low: true }); },
    /** 카페 의자 (face: 앉은 사람이 보는 방향) */
    chair(x, z, face, { h = 0.45, m = MAT.wood } = {}) {
      box(0.42, 0.04, 0.42, m, x, h - 0.04, z, { ry: face });
      const [bx, bz] = rot(0, -0.2, face); box(0.42, 0.42, 0.04, m, x + bx, h, z + bz, { ry: face });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [ox, oz] = rot(sx * 0.18, sz * 0.18, face); box(0.03, h - 0.04, 0.03, MAT.steel, x + ox, 0, z + oz, { cast: false }); }
      seats.push({ x, z, face, h, kind: 'chair', y });
    },
    /** 긴 소파·긴 의자 (len m, 앉을 자리 0.8m 마다) */
    sofa(x, z, face, len = 2, { h = 0.42, m = MAT.fabric, back = true } = {}) {
      box(len, h - 0.12, 0.8, MAT.woodDark, x, 0, z, { ry: face });
      box(len - 0.1, 0.14, 0.72, m, x, h - 0.14, z, { ry: face });
      if (back) { const [bx, bz] = rot(0, -0.36, face); box(len, 0.45, 0.16, m, x + bx, h - 0.02, z + bz, { ry: face }); }
      const n = Math.max(1, Math.round(len / 0.8));
      for (let i = 0; i < n; i++) { const [ox, oz] = rot((i - (n - 1) / 2) * (len / n), 0.05, face); seats.push({ x: x + ox, z: z + oz, face, h, kind: 'sofa', y }); }
    },
    /** 바닥 방석 */
    cushion(x, z, face, m = MAT.cushion) { put(new THREE.CylinderGeometry(0.3, 0.32, 0.1, 16), m, x, 0.05, z); seats.push({ x, z, face, h: 0.1, floor: true, kind: 'cushion', y }); },
    /** 높은 바 의자 (탁자는 bar() 로) */
    stool(x, z, face) { put(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 14), MAT.woodDark, x, 0.75, z); put(new THREE.CylinderGeometry(0.03, 0.04, 0.73, 8), MAT.steel, x, 0.37, z, { cast: false }); put(new THREE.TorusGeometry(0.17, 0.012, 5, 14), MAT.steel, x, 0.3, z, { rx: Math.PI / 2, cast: false }); seats.push({ x, z, face, h: 0.78, kind: 'stool', y }); },
    /** 바 선반 (난간 쪽 높은 탁자, a→b) */
    bar(ax, az, bx, bz, h = 1.05) {
      const len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az) - Math.PI / 2;
      box(len, 0.05, 0.4, MAT.woodLight, (ax + bx) / 2, h - 0.05, (az + bz) / 2, { ry: a });
      for (let t = 0; t <= 1.001; t += 1 / Math.max(1, Math.round(len / 2))) box(0.05, h - 0.05, 0.05, MAT.steel, ax + (bx - ax) * t, 0, az + (bz - az) * t, { cast: false });
      for (let t = 0.1; t < 1; t += 0.9 / Math.max(1, Math.round(len / 0.9))) tables.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, h });
    },
    /** 전구 줄: 점들을 잇는 늘어진 줄에 전구 알 (빛나는 재질). 알은 한 덩어리(InstancedMesh)로 */
    lights(pts, { sag = 0.35, every = 0.5 } = {}) {
      const P = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.round(L / every));
        for (let k = 0; k <= n; k++) { const t = k / n; P.push(new THREE.Vector3(ax + (bx - ax) * t, y + ay + (by - ay) * t - Math.sin(t * Math.PI) * sag, az + (bz - az) * t)); }
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineBasicMaterial({ color: 0x1b1b1e })); root.add(line);
      const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.bulb, P.length), mtx = new THREE.Matrix4();
      P.forEach((p, i) => { mtx.makeTranslation(p.x, p.y - 0.06, p.z); inst.setMatrixAt(i, mtx); });
      root.add(inst);
    },
    /** 낮은 펜던트 등 (갓이 빛난다) */
    pendant(x, yy, z, drop = 0.6) { put(new THREE.CylinderGeometry(0.004, 0.004, drop, 4), MAT.steel, x, yy - drop / 2, z, { cast: false }); put(new THREE.ConeGeometry(0.18, 0.2, 14, 1, true), MAT.shade, x, yy - drop - 0.05, z, { cast: false }); put(new THREE.SphereGeometry(0.05, 8, 6), MAT.bulb, x, yy - drop - 0.1, z, { cast: false }); },
    /** 스탠드 등 */
    lamp(x, z) { put(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 6), MAT.steel, x, 0.7, z, { cast: false }); put(new THREE.CylinderGeometry(0.16, 0.22, 0.26, 14, 1, true), MAT.shade, x, 1.45, z, { cast: false }); put(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 10), MAT.steel, x, 0.01, z, { cast: false }); },
    /** 파라솔 */
    parasol(x, z, { r = 1.3, h = 2.3, color = 0xe9e1cf } = {}) { put(new THREE.CylinderGeometry(0.025, 0.025, h, 6), MAT.steel, x, h / 2, z, { cast: false }); put(new THREE.ConeGeometry(r, 0.45, 12, 1, true), M(color, { side: THREE.DoubleSide, roughness: 0.9 }), x, h, z); },
    /** 유리 난간 (a→b) */
    glassRail(ax, az, bx, bz, h = 1.05) {
      const len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az) - Math.PI / 2, cx = (ax + bx) / 2, cz = (az + bz) / 2;
      box(len, h - 0.08, 0.025, MAT.glass, cx, 0.04, cz, { ry: a, cast: false });
      box(len, 0.06, 0.07, MAT.steel, cx, h - 0.06, cz, { ry: a });
      for (let t = 0; t <= 1.001; t += 1 / Math.max(1, Math.round(len / 1.6))) box(0.05, h, 0.05, MAT.steel, ax + (bx - ax) * t, 0, az + (bz - az) * t);
    },
    /** 화분 칸막이 (길이 len, 방향 ry) */
    planter(x, z, len, ry = 0) { box(len, 0.5, 0.45, MAT.woodDark, x, 0, z, { ry }); const n = Math.max(1, Math.round(len / 0.6)); for (let i = 0; i < n; i++) { const [ox, oz] = rot((i - (n - 1) / 2) * (len / n), 0, ry); const r = 0.22 + ((i * 37) % 7) * 0.012; put(new THREE.SphereGeometry(r, 10, 8), i % 2 ? MAT.leaf : MAT.leaf2, x + ox, 0.62 + r * 0.6, z + oz); } },      // 둥근 관목 (잎 색 둘)
    /** 액자 (그림 Texture 또는 빈 판). 정면이 face 방향 */
    frame(x, yy, z, face, w, h, tex = null) {
      const g = new THREE.Group(); g.position.set(x, y + yy, z); g.rotation.y = face; root.add(g);
      const f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.05), MAT.woodDark); f.castShadow = true; g.add(f);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }) : M(0xf3eee4)); pic.position.z = 0.03; g.add(pic);
      return { group: g, pic };
    },
    /** 작은 판 (액자 아래 이름, 입구 이름판). 단순한 글자만 */
    label(text, x, yy, z, face, { w = 0.9, h = 0.22, size = 64, bg = '#2a2420', fg = '#f3ead8' } = {}) {
      const t = canvasTex(512, Math.round(512 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `500 ${size}px "Noto Sans KR", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 3); });
      const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.8 }));
      me.position.set(x, y + yy, z); me.rotation.y = face; root.add(me);
      return me;
    },
    /** 줄무늬 차양 (가게 앞면에서 앞으로, 폭 w, 깊이 d) */
    awning(x, yy, z, face, w, d, colors = ['#b8443a', '#f1e9da']) {
      const SLOPE = 0.18;      // 차양 기울기 (라디안)
      const t = canvasTex(256, 64, (g, W, H) => { const n = 12; for (let i = 0; i < n; i++) { g.fillStyle = colors[i % 2]; g.fillRect(i * W / n, 0, W / n + 1, H); } });
      t.wrapS = THREE.RepeatWrapping; t.repeat.set(w / 1.4, 1);
      const me = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }));
      const g = new THREE.Group(); g.position.set(x, y + yy, z); g.rotation.y = face; root.add(g);
      me.rotation.x = -Math.PI / 2 + SLOPE; me.position.set(0, -Math.sin(SLOPE) * d / 2, d / 2 * Math.cos(SLOPE)); me.castShadow = true; g.add(me);
      const val = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.22), me.material); val.position.set(0, -Math.sin(SLOPE) * d - 0.11, d * Math.cos(SLOPE)); g.add(val);      // 앞 늘어진 띠
      return g;
    },
  };
  return K;
}

/** zone 안인가 (zone: {x, z, w, d, rot, y0, y1}) */
export function inZone(zn, x, z, y = null) {
  const c = Math.cos(zn.rot || 0), s = Math.sin(zn.rot || 0), dx = x - zn.x, dz = z - zn.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  if (Math.abs(lx) > zn.w / 2 || Math.abs(lz) > zn.d / 2) return false;
  if (y != null && ((zn.y0 != null && y < zn.y0) || (zn.y1 != null && y > zn.y1))) return false;
  return true;
}

/** 아지트 자리 몇 개를 예시 방문자 자리로 (탁자가 가까우면 '탁자에 앉기', 방석이면 양반다리) */
export function membersFrom(K, idx) {
  return idx.map((i) => { const s = K.seats[i], tb = K.tables.find((t) => Math.hypot(t.x - s.x, t.z - s.z) < 0.95 && t.h > s.h + 0.15); return { x: s.x, z: s.z, face: s.face, y: s.y, seatH: s.h, mode: s.pose || (s.floor ? 'sitcross' : tb ? 'sittable' : 'sit') }; });
}

/** 짧게 어두워졌다가(엘리베이터를 탄 셈) 그사이에 cb 를 부르고 다시 밝아진다 (R14 광안리 옥상) */
export function fadeThrough(cb, ms = 650) {
  let d = document.getElementById('hgFade');
  if (!d) { d = document.createElement('div'); d.id = 'hgFade'; d.style.cssText = 'position:fixed;inset:0;background:#0c0d10;opacity:0;transition:opacity .28s;z-index:250;pointer-events:none'; document.body.appendChild(d); }
  requestAnimationFrame(() => { d.style.opacity = '1'; });
  setTimeout(() => { cb(); setTimeout(() => { d.style.opacity = '0'; }, ms / 2); }, 320);
}

/** 돌리거나 옮긴 묶음(root) 안에서 놓은 가구의 자리를 세상 좌표로 바꾼다 (앉기·탁자 찾기는 세상 좌표로 한다) */
export function toWorld(K, root) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), ry = root.rotation.y;
  for (const s of K.seats) { v.set(s.x, 0, s.z).applyMatrix4(root.matrixWorld); s.x = v.x; s.z = v.z; s.face += ry; s.y = (s.y || 0) + root.position.y; }
  for (const t of K.tables) { v.set(t.x, 0, t.z).applyMatrix4(root.matrixWorld); t.x = v.x; t.z = v.z; }
}
