import * as THREE from 'three';
import { TAU, deg, polar, faceCenter, faceOut, mat, glowMat, signMat, add, textTex, canvasTex, wrapText, DISPLAY_FONT } from './util.js?v=973b7733e829';
import { R } from './data.js?v=973b7733e829';

/** 광장의 장소들. stations: 가까이 가면 행동 버튼이 뜨는 자리 */
export function buildProps(scene, world) {
  const stations = [];
  const obstacles = world.obstacles;
  const out = { stations, walls: [], columns: [], stages: [] };
  const metal = mat(0x3d4354), dark = mat(0x22252e), white = mat(0xf3f1ea), wood = mat(0x8a623e);
  const Y = new THREE.Vector3(0, 1, 0);

  function spot(dAngle, r, outward = false) {
    const a = deg(dAngle), g = new THREE.Group(), p = polar(r, a);
    g.position.set(p.x, R.y, p.z);
    g.rotation.y = outward ? faceOut(a) : faceCenter(a);
    scene.add(g);
    return { g, a };
  }
  const toWorld = (g, x, z, y = 0) => new THREE.Vector3(x, 0, z).applyAxisAngle(Y, g.rotation.y).add(g.position).setY(R.y + y);
  const xz = (v, r) => ({ x: v.x, z: v.z, r });

  /* ---------- 서면역 출구 (유리 캐노피) ---------- */
  const glass = new THREE.MeshLambertMaterial({ color: 0xa8d8ee, transparent: true, opacity: 0.4 });
  function subway(dAngle) {
    const { g } = spot(dAngle, 41.6);
    add(g, new THREE.BoxGeometry(7, 0.06, 9), mat(0xcfc9bb), 0, 0.06, 0.6, { recv: true });
    add(g, new THREE.BoxGeometry(3.4, 0.05, 5.4), mat(0x101216), 0, 0.1, -0.6);
    for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(3.2, 0.14, 0.5), mat(0x7b7f88), 0, 0.1 - i * 0.04, 1.3 - i * 0.55);
    for (const sx of [-1, 1]) {
      add(g, new THREE.BoxGeometry(0.14, 1.05, 5.6), white, sx * 1.75, 0.55, -0.6, { cast: true });
      add(g, new THREE.BoxGeometry(0.06, 2.0, 5.4), glass, sx * 1.75, 2.05, -0.6);
      for (const sz of [-3.2, 2.0]) add(g, new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8), metal, sx * 1.75, 1.65, sz, { cast: true });
    }
    add(g, new THREE.BoxGeometry(3.6, 1.05, 0.14), white, 0, 0.55, -3.3, { cast: true });
    add(g, new THREE.BoxGeometry(4.6, 0.12, 6.6), glass, 0, 3.35, -0.6, { rx: -0.06 });
    add(g, new THREE.BoxGeometry(4.7, 0.1, 0.16), glowMat(0x58e6ff, 2.6, 0.2, 0x20343a), 0, 3.2, 2.7);
    const { g: cg, t } = canvasTex(512, 160);
    cg.fillStyle = '#16203a'; cg.fillRect(0, 0, 512, 160);
    cg.fillStyle = '#f0872e'; cg.beginPath(); cg.arc(70, 80, 42, 0, TAU); cg.fill();
    cg.fillStyle = '#3aa655'; cg.beginPath(); cg.arc(160, 80, 42, 0, TAU); cg.fill();
    cg.fillStyle = '#fff'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.font = `58px ${DISPLAY_FONT}`; cg.fillText('1', 70, 84); cg.fillText('2', 160, 84);
    cg.font = `92px ${DISPLAY_FONT}`; cg.fillText('서면역', 355, 86);
    add(g, new THREE.BoxGeometry(3.3, 1.05, 0.14), metal, 0, 4.05, 2.65);
    add(g, new THREE.PlaneGeometry(3.2, 1.0), signMat(t, 1, 1.6), 0, 4.05, 2.73);
    obstacles.push(xz(toWorld(g, 0, -0.4), 2.5), xz(toWorld(g, 0, -2.6), 2.3));
    return g;
  }
  out.subways = [subway(137.5), subway(325)];      // js/models.js 가 지붕을 3D 모델로 바꾼다
  out.spawn = polar(25, deg(137.5), R.y);

  /* ---------- 이야기판 (상상과 실제) ---------- */
  {
    const { g } = spot(144.5, 33.6);
    add(g, new THREE.BoxGeometry(2.6, 1.7, 0.12), dark, 0, 1.6, 0, { cast: true });
    for (const sx of [-1, 1]) add(g, new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), metal, sx * 1.05, 0.85, 0, { cast: true });
    const { g: cg, t } = canvasTex(512, 336);
    cg.fillStyle = '#fff7e8'; cg.fillRect(0, 0, 512, 336);
    cg.fillStyle = '#ff4f6d'; cg.fillRect(0, 0, 512, 84);
    cg.fillStyle = '#fff'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
    cg.font = `54px ${DISPLAY_FONT}`; cg.fillText('이 광장 이야기', 256, 46);
    cg.fillStyle = '#1d2433'; cg.font = `38px ${DISPLAY_FONT}`;
    wrapText(cg, '부산탑과 서면로터리,\n상상과 실제', 256, 150, 460, 52, 4);
    cg.fillStyle = '#6b7284'; cg.font = `28px ${DISPLAY_FONT}`; cg.fillText('가까이 와서 읽어 보세요', 256, 290);
    add(g, new THREE.PlaneGeometry(2.45, 1.6), signMat(t, 1, 1.25), 0, 1.6, 0.07);
    obstacles.push(xz(toWorld(g, 0, 0), 1.1));
    stations.push({ id: 'story', pos: toWorld(g, 0, 1.8), r: 3, label: '이야기판 읽기' });
  }

  /* ---------- 포토존 ---------- */
  {
    const { g, a } = spot(137.5, 29);   // face the tower broadside, aligned with the subway entrance
    add(g, new THREE.CylinderGeometry(1.6, 1.7, 0.1, 32), glowMat(0xff5fa8, 1.6, 0.25, 0x8a3a5a), -1.4, 0.05, 2.4);
    add(g, new THREE.CylinderGeometry(1.25, 1.25, 0.11, 32), white, -1.4, 0.06, 2.4);
    const tri = new THREE.Group();
    tri.position.set(0.5, 0, -1.6);
    for (let i = 0; i < 3; i++) add(tri, new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), metal, Math.cos(i * 2.09) * 0.25, 0.72, Math.sin(i * 2.09) * 0.25, { rz: Math.cos(i * 2.09) * 0.33, rx: -Math.sin(i * 2.09) * 0.33 });
    add(tri, new THREE.BoxGeometry(0.42, 0.3, 0.3), dark, 0, 1.55, 0, { cast: true });
    add(tri, new THREE.CylinderGeometry(0.1, 0.12, 0.2, 10), dark, 0, 1.55, 0.22, { rx: Math.PI / 2 });
    g.add(tri);
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), metal, -3.2, 1.3, -0.8, { cast: true });
    add(g, new THREE.BoxGeometry(2.0, 0.7, 0.1), metal, -3.2, 2.7, -0.8);
    add(g, new THREE.PlaneGeometry(1.9, 0.6), signMat(textTex('부산탑 포토존', { w: 384, h: 120, bg: '#16203a', fg: '#ffd34d' }), 1, 1.8), -3.2, 2.7, -0.74);
    out.photo = { a, stand: toWorld(g, -1.4, 2.4), cam: toWorld(g, 0.5, -1.1, 1.65) };
    obstacles.push(xz(toWorld(g, 0.5, -1.6), 0.5), xz(toWorld(g, -3.2, -0.8), 0.3));
    stations.push({ id: 'photo', pos: toWorld(g, -1.4, 2.4), r: 2.6, label: '기념사진 찍기' });
  }

  /* ---------- 전차 정류장 (광장 가장자리) ---------- */
  {
    const { g, a } = spot(252, 46.4, true);   // 로컬 +z 가 바깥(선로 쪽)
    add(g, new THREE.BoxGeometry(8, 0.1, 2.4), mat(0xe2ddd0), 0, 0.05, 0.2, { recv: true });
    add(g, new THREE.BoxGeometry(8, 0.11, 0.3), glowMat(0xffc46a, 2.2, 0.3, 0x8a6a2a), 0, 0.055, 1.25);
    for (const sx of [-3.2, 3.2]) add(g, new THREE.CylinderGeometry(0.07, 0.07, 3, 6), metal, sx, 1.5, -0.7, { cast: true });
    add(g, new THREE.BoxGeometry(7.4, 0.1, 2.0), glass, 0, 3.02, -0.1, { rx: -0.07 });
    add(g, new THREE.BoxGeometry(4.6, 0.1, 0.5), wood, 0, 0.5, -0.7, { cast: true });
    add(g, new THREE.BoxGeometry(3.2, 0.7, 0.08), metal, 0, 2.45, -0.85);
    add(g, new THREE.PlaneGeometry(3.1, 0.62), signMat(textTex('전차 타는 곳', { w: 384, h: 84, bg: '#0e1a24', fg: '#58e6ff' }), 1, 1.9), 0, 2.45, -0.8);
    out.tramStopA = a;
    out.tramStand = toWorld(g, 0, 0.2);
    obstacles.push(xz(toWorld(g, -3.2, -0.7), 0.3), xz(toWorld(g, 3.2, -0.7), 0.3));
    stations.push({ id: 'tram', pos: toWorld(g, 0, 0.2), r: 3.6, label: '전차 타기' });
  }

  /* ---------- 자유 벽 (그림을 거는 벽) ---------- */
  [16, 162, 303].forEach((d, wi) => {
    const { g } = spot(d, 33.2);
    add(g, new THREE.BoxGeometry(9.4, 3.5, 0.36), white, 0, 1.75, 0, { cast: true, recv: true });
    add(g, new THREE.BoxGeometry(9.8, 0.16, 0.6), dark, 0, 3.58, 0);
    add(g, new THREE.BoxGeometry(9.4, 0.08, 0.1), glowMat(0x58e6ff, 2.8, 0.25, 0x20343a), 0, 3.44, 0.22);
    add(g, new THREE.PlaneGeometry(1.7, 0.36), signMat(textTex('자유 벽', { w: 256, h: 56, bg: '#16203a', fg: '#ffffff', glow: false }), 1, 1.5), -3.75, 3.2, 0.19);
    const slots = [];
    for (let i = 0; i < 4; i++) {
      const frame = add(g, new THREE.BoxGeometry(2.0, 2.0, 0.04), mat(0xe4e0d6), -3.3 + i * 2.2, 1.75, 0.19);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.position.set(-3.3 + i * 2.2, 1.75, 0.22);
      m.visible = false;
      g.add(m);
      slots.push({ mesh: m, frame });
    }
    out.walls.push({ slots });
    obstacles.push(xz(toWorld(g, -3, 0), 1.7), xz(toWorld(g, 0, 0), 1.7), xz(toWorld(g, 3, 0), 1.7));
    stations.push({ id: 'wall', index: wi, pos: toWorld(g, 0, 2.6), r: 4.2, label: '자유 벽에 그리기' });
  });

  /* ---------- 게시 기둥 (포스터) ---------- */
  [108, 212, 345].forEach((d, ci) => {
    const { g } = spot(d, 22);
    add(g, new THREE.CylinderGeometry(0.78, 0.78, 3.2, 6), dark, 0, 1.6, 0, { cast: true });
    add(g, new THREE.CylinderGeometry(1.05, 0.9, 0.22, 6), metal, 0, 3.31, 0);
    add(g, new THREE.CylinderGeometry(0.95, 0.95, 0.18, 6), metal, 0, 0.09, 0);
    add(g, new THREE.TorusGeometry(0.92, 0.04, 6, 6), glowMat(0xff5fa8, 2.8, 0.25, 0x3a2030), 0, 3.18, 0, { rx: Math.PI / 2 });
    const faces = [];
    for (let k = 0; k < 6; k++) {
      const u = (k / 6) * TAU + TAU / 12;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.11), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(Math.sin(u) * 0.69, 1.75, Math.cos(u) * 0.69);
      m.rotation.y = u;
      g.add(m);
      faces.push(m);
    }
    out.columns.push({ faces });
    obstacles.push(xz(toWorld(g, 0, 0), 1.0));
    stations.push({ id: 'poster', index: ci, pos: toWorld(g, 0, 0), r: 3.1, label: '포스터 붙이기' });
  });

  /* ---------- 거리 공연 자리 (풍경 속 연주자가 서는 곳) ---------- */
  [60, 205, 320].forEach((d) => {
    const a = deg(d), p = polar(26, a);
    add(scene, new THREE.CylinderGeometry(3, 3, 0.05, 40), mat(0x2a2e3a), p.x, R.y + 0.03, p.z, { recv: true });
    out.stages.push({ x: p.x, z: p.z, a });
  });

  return out;
}
