import * as THREE from 'three';
import { TAU, rng, add, mat, setInst, clamp } from './util.js?v=8e1289266ede';
import { R } from './data.js?v=8e1289266ede';

/*
 * 부산탑 둘레의 겨울 장식.
 * 탑 자체에는 아무것도 붙이지 않는다. 이 맵의 근본은 "부산탑이 남아 있었다면"이므로 탑의 모습은 그대로 둔다.
 * 기단 바깥 둘레에만 작은 트리, 선물 상자, 눈사람, 지팡이 사탕을 놓는다.
 */
const BULB = [[1.0, 0.25, 0.25], [0.25, 1.0, 0.45], [1.0, 0.8, 0.3], [1.0, 1.0, 1.0], [0.4, 0.75, 1.0]];

export function buildXmas(scene) {
  const rand = rng(1224);
  const g = new THREE.Group();
  g.position.y = R.y;
  scene.add(g);
  const bulbs = [];
  const green = mat(0x1f6b3a), red = mat(0xd2283a), gold = new THREE.MeshLambertMaterial({ color: 0xf2c14a, emissive: 0x8a5a10, emissiveIntensity: 0.5 });
  const snow = mat(0xffffff), dark = mat(0x23262e);
  const RING = 7.9;                       // 기단(반지름 6.8) 바깥

  const ribbon = [0xffffff, 0xf2c14a, 0xd2283a, 0x1f6b3a], box = [0xd2283a, 0x1f6b3a, 0xf2c14a, 0x2b7fd6, 0xb78cff, 0xffffff];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + TAU / 20, x = Math.cos(a) * RING, z = Math.sin(a) * RING, h = 2.3 + (i % 2) * 0.6, k = h / 2.6;
    add(g, new THREE.CylinderGeometry(0.12, 0.14, 0.5, 6), mat(0x6b4a2a), x, 0.25, z);
    [[0.95, 0.45], [0.72, 0.95], [0.5, 1.45], [0.28, 1.95]].forEach(([r, yy], t) => add(g, new THREE.ConeGeometry(r * k, 0.8 * k, 9), green, x, 0.2 + yy * k, z, { cast: !t }));
    add(g, new THREE.OctahedronGeometry(0.16), gold, x, 0.5 + h, z);
    for (let j = 0; j < 16; j++) {              // 트리를 감은 전구
      const q = j / 16, rr = (0.95 - q * 0.78) * k, aa = q * TAU * 2.5;
      bulbs.push({ x: x + Math.cos(aa) * rr, y: 0.35 + q * h * 0.86, z: z + Math.sin(aa) * rr, c: BULB[j % BULB.length], ph: rand() * TAU, size: 0.075 });
    }
    const b = a + TAU / 20, bx = Math.cos(b) * (RING - 0.2), bz = Math.sin(b) * (RING - 0.2);
    for (let j = 0; j < 3; j++) {               // 트리 사이마다 선물 상자
      const s = 0.4 + rand() * 0.38, ox = (rand() - 0.5) * 1.2, oz = (rand() - 0.5) * 0.8, ry = rand() * TAU;
      add(g, new THREE.BoxGeometry(s, s * 0.8, s), mat(box[(i + j * 2) % box.length]), bx + ox, s * 0.4, bz + oz, { ry, cast: true });
      add(g, new THREE.BoxGeometry(s * 1.03, s * 0.82, s * 0.16), mat(ribbon[(i + j) % ribbon.length]), bx + ox, s * 0.4, bz + oz, { ry });
      add(g, new THREE.BoxGeometry(s * 0.16, s * 0.82, s * 1.03), mat(ribbon[(i + j) % ribbon.length]), bx + ox, s * 0.4, bz + oz, { ry });
    }
  }
  [[0.55, 1], [3.7, -1]].forEach(([a, dir]) => {      // 눈사람 둘
    const x = Math.cos(a) * 9.3, z = Math.sin(a) * 9.3, s = new THREE.Group();
    s.position.set(x, 0, z); s.rotation.y = Math.atan2(x, z);
    add(s, new THREE.SphereGeometry(0.62, 14, 10), snow, 0, 0.6, 0, { cast: true });
    add(s, new THREE.SphereGeometry(0.44, 14, 10), snow, 0, 1.42, 0, { cast: true });
    add(s, new THREE.SphereGeometry(0.31, 14, 10), snow, 0, 2.05, 0, { cast: true });
    add(s, new THREE.ConeGeometry(0.06, 0.34, 6), mat(0xff8a2a), 0, 2.05, 0.42, { rx: Math.PI / 2 });
    for (const ex of [-0.11, 0.11]) add(s, new THREE.SphereGeometry(0.04, 6, 4), dark, ex, 2.14, 0.27);
    add(s, new THREE.TorusGeometry(0.33, 0.08, 6, 14), dir > 0 ? red : green, 0, 1.76, 0, { rx: Math.PI / 2 });
    add(s, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12), dark, 0, 2.32, 0);
    add(s, new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12), dark, 0, 2.5, 0);
    g.add(s);
  });
  for (let i = 0; i < 4; i++) {                       // 지팡이 사탕
    const a = (i / 4) * TAU + 0.05, x = Math.cos(a) * 9.0, z = Math.sin(a) * 9.0;
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = -a;
    for (let j = 0; j < 9; j++) add(c, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 8), j % 2 ? red : snow, 0, 0.1 + j * 0.2, 0);
    for (let j = 0; j < 7; j++) { const t = (j / 6) * Math.PI; add(c, new THREE.SphereGeometry(0.095, 8, 6), j % 2 ? snow : red, 0.3 - Math.cos(t) * 0.3, 1.9 + Math.sin(t) * 0.3, 0); }
    g.add(c);
  }

  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbs.length);
  bulbs.forEach((b, i) => setInst(im, i, b.x, b.y, b.z, 0, b.size, b.size, b.size));
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bulbs.length * 3), 3);
  g.add(im);

  let t = 0, skip = 0;
  return {
    update(dt, level, beat = 0) {
      t += dt;
      if (++skip % 2) return;
      const lit = clamp(level, 0, 1), col = im.instanceColor.array;
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i], s = Math.sin(t * 1.7 + b.ph);
        const k = 0.45 + lit * (0.35 + 0.25 * s + 0.35 * Math.pow(Math.max(0, s), 10) + beat * 0.1);
        col[i * 3] = b.c[0] * k; col[i * 3 + 1] = b.c[1] * k; col[i * 3 + 2] = b.c[2] * k;
      }
      im.instanceColor.needsUpdate = true;
    },
  };
}
