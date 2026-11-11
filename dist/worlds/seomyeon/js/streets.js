import * as THREE from 'three';
import { deg, rng, add, mat, glowMat, signMat, textTex, faceOut, polar } from './util.js?v=947ddbf31bad';
import { ROADS, R } from './data.js?v=947ddbf31bad';

/*
 * 광장과 거리의 장소들
 *  - 탑 앞의 스피커와 앰프: 광장의 배경음이 여기서 나온다
 *  - 부전시장 방면(새싹로) 인도: 야외 포장마차 줄
 *  - 전포 방면(서전로) 인도: 빌딩 저층의 카페들 (이름 없는 보통 카페)
 */
export function buildStreets(scene, world) {
  const rand = rng(8080);
  const out = {};
  const Y = new THREE.Vector3(0, 1, 0);
  const metal = mat(0x2f3440), dark = mat(0x16181e);

  /* ---------- 탑 앞 스피커 (배경음이 나오는 곳) ---------- */
  {
    const a = deg(118), p = polar(15.4, a);
    const g = new THREE.Group();
    g.position.set(p.x, R.y, p.z);
    g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));   // 바깥(사람 쪽)을 본다
    add(g, new THREE.BoxGeometry(4.6, 0.25, 2.0), mat(0x22252e), 0, 0.12, 0, { cast: true, recv: true });
    for (const sx of [-1.65, 1.65]) {
      add(g, new THREE.BoxGeometry(1.1, 1.8, 0.9), dark, sx, 1.15, 0, { cast: true });
      for (const [yy, rr] of [[1.55, 0.22], [0.9, 0.36]]) {
        add(g, new THREE.CylinderGeometry(rr, rr, 0.04, 20), mat(0x3a3f4c), sx, yy, 0.46, { rx: Math.PI / 2 });
        add(g, new THREE.CylinderGeometry(rr * 0.35, rr * 0.35, 0.05, 12), mat(0x0d0e12), sx, yy, 0.47, { rx: Math.PI / 2 });
      }
    }
    add(g, new THREE.BoxGeometry(1.3, 0.55, 0.7), dark, 0, 0.55, 0.1, { cast: true });     // 앰프
    add(g, new THREE.BoxGeometry(1.2, 0.08, 0.04), glowMat(0x58e6ff, 2.4, 0.4, 0x1f3a40), 0, 0.7, 0.46);
    const ring = new THREE.MeshLambertMaterial({ color: 0x1b2a30, emissive: 0x58e6ff, emissiveIntensity: 0.4 });
    add(g, new THREE.TorusGeometry(2.6, 0.05, 6, 48), ring, 0, 0.27, 0, { rx: Math.PI / 2 });
    scene.add(g);
    out.speaker = { x: p.x, z: p.z, ring, cones: g };
    world.obstacles.push({ x: p.x, z: p.z, r: 2.4 });
  }

  /* ---------- 부전시장 방면: 야외 포장마차 ---------- */
  {
    const rd = ROADS.find((r) => r.name === '새싹로');
    const a = deg(rd.a), ux = Math.cos(a), uz = Math.sin(a), tx = -Math.sin(a), tz = Math.cos(a);
    const tarps = [[0xf06a2a, 0xfff0d6], [0x2f6fb6, 0xeef4ff], [0xd6382c, 0xfff0d6], [0x2e9e6a, 0xf3fff4]];
    const words = ['어묵', '국수', '튀김', '호떡', '파전', '꼼장어', '떡볶이', '순대', '포차', '국밥'];
    const bulb = glowMat(0xffd27a, 3.2, 0.25, 0xfff0c0);
    const stool = mat(0x2f6fb6), counter = mat(0xc9ced6), wood = mat(0x6b4a2e);
    let n = 0;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const along = 96 + k * 14 + (side > 0 ? 6 : 0), lat = side * 16.9;
        const g = new THREE.Group();
        g.position.set(ux * along + tx * lat, 0.29, uz * along + tz * lat);
        g.rotation.y = Math.atan2(-tx * side, -tz * side);         // 찻길 쪽을 본다
        const [c1, c2] = tarps[n % tarps.length];
        const m1 = mat(c1), m2 = mat(c2);
        for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.8, 0.1, 3.0), i % 2 ? m2 : m1, -1.6 + i * 0.8, 2.55, 0.15, { rx: 0.14, cast: true });
        for (const [x, z] of [[-1.9, -1.2], [1.9, -1.2], [-1.9, 1.4], [1.9, 1.4]]) add(g, new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6), metal, x, 1.25, z);
        const side2 = new THREE.MeshLambertMaterial({ color: c1, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
        add(g, new THREE.PlaneGeometry(3.9, 2.1), side2, 0, 1.4, -1.25);
        add(g, new THREE.BoxGeometry(3.2, 0.9, 0.8), counter, 0, 0.45, 0.2, { cast: true });
        add(g, new THREE.BoxGeometry(3.3, 0.06, 0.9), wood, 0, 0.92, 0.2);
        add(g, new THREE.CylinderGeometry(0.4, 0.36, 0.3, 14), mat(0x8d949e), -0.7, 1.1, 0.2);
        add(g, new THREE.BoxGeometry(0.9, 0.08, 0.55), mat([0xc0392b, 0xd8a54a, 0xe0b77c][n % 3]), 0.7, 1.0, 0.2);
        for (const x of [-1.1, 0, 1.1]) add(g, new THREE.CylinderGeometry(0.2, 0.17, 0.42, 10), stool, x, 0.21, 1.2, { cast: true });
        for (let i = 0; i < 5; i++) add(g, new THREE.SphereGeometry(0.08, 8, 6), bulb, -1.6 + i * 0.8, 2.3, 1.45);
        const w = words[n % words.length];
        add(g, new THREE.BoxGeometry(0.5, 1.5, 0.5), mat(0x9c2b22), 2.25, 1.2, 1.3, { cast: true });
        add(g, new THREE.PlaneGeometry(0.46, 1.42), signMat(textTex(w, { w: 96, h: 300, bg: '#d6382c', fg: '#fff3c8', vertical: true }), 1, 2.1), 2.25, 1.2, 1.56);
        scene.add(g);
        const wp = new THREE.Vector3(0, 0, 0).applyAxisAngle(Y, g.rotation.y).add(g.position);
        world.obstacles.push({ x: wp.x, z: wp.z, r: 1.9 });
        n++;
      }
    }
    const lp = polar(91, a);
    const sign = add(scene, new THREE.PlaneGeometry(6, 1.1), signMat(textTex('부전시장 가는 길 · 포장마차 거리', { w: 640, h: 120, bg: '#16203a', fg: '#ffd34d' }), 1, 1.6), lp.x, 4.6, lp.z);
    sign.rotation.y = faceOut(a) + Math.PI;
    for (const s of [-1, 1]) add(scene, new THREE.CylinderGeometry(0.08, 0.08, 4.6, 6), metal, lp.x + tx * 3 * s, 2.3, lp.z + tz * 3 * s);
  }

  /* ---------- 전포 방면: 빌딩 저층의 카페 ---------- */
  {
    const rd = ROADS.find((r) => r.name === '서전로');
    const a = deg(rd.a), ux = Math.cos(a), uz = Math.sin(a), tx = -Math.sin(a), tz = Math.cos(a);
    const names = ['CAFE', 'COFFEE', '카페', 'BAKERY', 'ROASTERY', 'TEA ROOM', 'BRUNCH'];
    const fronts = [0x2a2420, 0xe9e2d4, 0x3b4a3e, 0x1d2433, 0xb98a62];
    const awn = [0x2f6f5a, 0x1d2433, 0xb23a34, 0xd9b36a, 0x6b4a2e];
    const glass = glowMat(0xffd9a0, 1.6, 0.45, 0x8a7a66);
    const table = mat(0xe9e2d4), chair = mat(0x2a2420);
    let n = 0;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        const along = 94 + k * 16 + (side > 0 ? 8 : 0), lat = side * 22.2;
        const g = new THREE.Group();
        g.position.set(ux * along + tx * lat, 0.29, uz * along + tz * lat);
        g.rotation.y = Math.atan2(-tx * side, -tz * side);
        add(g, new THREE.BoxGeometry(13, 5.2, 6), mat(fronts[n % fronts.length]), 0, 2.6, -1.2, { cast: true });
        add(g, new THREE.PlaneGeometry(10.6, 3.2), glass, 0, 1.9, 1.81);
        for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) add(g, new THREE.BoxGeometry(0.14, 3.4, 0.1), dark, x, 1.9, 1.84);
        add(g, new THREE.BoxGeometry(11.5, 0.12, 1.6), mat(awn[n % awn.length]), 0, 3.85, 2.5, { rx: 0.2, cast: true });
        const nm = names[n % names.length];
        add(g, new THREE.PlaneGeometry(4.4, 0.85), signMat(textTex(nm, { w: 420, h: 82, bg: '#14161d', fg: '#ffe9c0' }), 1, 1.8), 0, 4.55, 1.83);
        for (const x of [-3.5, 3.5]) {
          add(g, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), table, x, 0.75, 3.6);
          add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), metal, x, 0.37, 3.6);
          for (const cx of [-0.75, 0.75]) add(g, new THREE.BoxGeometry(0.4, 0.45, 0.4), chair, x + cx, 0.22, 3.6);
        }
        scene.add(g);
        for (const x of [-3.5, 3.5]) { const wp = new THREE.Vector3(x, 0, 3.6).applyAxisAngle(Y, g.rotation.y).add(g.position); world.obstacles.push({ x: wp.x, z: wp.z, r: 1.0 }); }
        n++;
      }
    }
    const lp = polar(91, a);
    const sign = add(scene, new THREE.PlaneGeometry(6, 1.1), signMat(textTex('전포 카페 거리', { w: 640, h: 120, bg: '#16203a', fg: '#ffd34d' }), 1, 1.6), lp.x, 4.6, lp.z);
    sign.rotation.y = faceOut(a) + Math.PI;
    for (const s of [-1, 1]) add(scene, new THREE.CylinderGeometry(0.08, 0.08, 4.6, 6), metal, lp.x + tx * 3 * s, 2.3, lp.z + tz * 3 * s);
  }
  void rand;
  return out;
}
