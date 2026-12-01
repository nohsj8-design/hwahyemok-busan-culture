import * as THREE from 'three';

/*
 * 택시 승강장과 타는 장면 (R12, 모든 맵 공통).
 *  - taxiSign(): 승강장 표지판 (기둥 + 노란 판: 택시 그림과 "택시 TAXI"). 특정 회사 이름·로고는 쓰지 않는다.
 *  - buildTaxiRide(): "택시 부르기"로 목적지를 고르면 택시가 정해진 짧은 길로 들어와 승강장 앞에 서고(약 2.6초),
 *    아바타가 차 옆으로 걸어가 타고, 택시가 1초쯤 출발한 뒤 택시 안 화면(js/taxicover.js)으로 넘어간다.
 *    화면 아무 곳이나 누르면 바로 넘어간다. 택시 모델은 이 파일의 makeStandTaxi (R13, 지나가는 차보다 다듬은 한 대).
 *    다른 차와 부딪힘은 계산하지 않고, 택시 가까이 겹쳐 보이는 지나가는 차만 잠깐 숨긴다.
 * 맵이 주는 것: portal.taxi = { path: [[x, z], ...], stop: 길 처음부터 택시가 서는 곳까지의 거리(m), y }
 *   (길은 들어오는 쪽에서 떠나는 쪽으로. 곧은 길이면 점 둘이면 된다)
 */
const COME = 2.6, LEAVE = 1.15, WALK_SPEED = 2.4;

let signTex = null;
function taxiSignTexture() {
  if (signTex) return signTex;
  const c = document.createElement('canvas'); c.width = 320; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 320, 160);
  g.strokeStyle = '#1b1b1f'; g.lineWidth = 6; g.strokeRect(5, 5, 310, 150);
  // 옆에서 본 작은 택시 (왼쪽)
  g.fillStyle = '#1b1b1f';
  g.beginPath(); g.moveTo(18, 104); g.lineTo(22, 84); g.lineTo(44, 80); g.lineTo(58, 62); g.lineTo(98, 62); g.lineTo(114, 80); g.lineTo(130, 84); g.lineTo(132, 104); g.closePath(); g.fill();
  g.fillStyle = '#f2c230'; g.fillRect(64, 67, 14, 12); g.fillRect(82, 67, 16, 12);      // 창
  g.fillStyle = '#1b1b1f'; g.fillRect(66, 52, 22, 8);      // 지붕 등
  for (const x of [44, 108]) { g.beginPath(); g.arc(x, 106, 11, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(x, 106, 4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1b1b1f'; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '58px "Jua", sans-serif'; g.fillText('택시', 228, 62);
  g.font = '700 34px "Noto Sans KR", sans-serif'; g.fillText('TAXI', 228, 116);
  signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  return signTex;
}
/** 승강장 표지판. (x, y0 바닥, z), rotY: 판이 보는 방향. glow: 밤 맵은 판이 조금 빛난다 */
export function taxiSign(x, y0, z, rotY = 0, { glow = 0.35, pole = 0x5c626c } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y0, z); g.rotation.y = rotY;
  const poleM = new THREE.MeshStandardMaterial({ color: pole, metalness: 0.5, roughness: 0.4 });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.9, 10), poleM); p.position.y = 1.45; p.castShadow = true; g.add(p);
  const t = taxiSignTexture();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow, side: THREE.DoubleSide, roughness: 0.6 }));
  sign.position.y = 2.6; g.add(sign);
  return g;
}

/* ---------- 승강장에 서는 택시 (R13: 이 한 대만 다듬는다. 지나가는 차는 그대로) ----------
 * 둥근 모서리의 차체, 유리창과 기둥, 바퀴 아치, 앞뒤 등, 지붕 표시등 "TAXI". 회사 이름·로고 없음. 앞이 +z */
function sideShape(pts) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]); else s.lineTo(p[0], p[1]); } return s; }
function extrudeSide(shape, width, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2 - bevel, 0, 0);      // 옆모습의 가로 → 차의 앞뒤(+z), 민 방향 → 좌우
  return g;
}
let roofTex = null;
function taxiRoofTexture() {
  if (roofTex) return roofTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#1b1b1f'; g.font = '700 64px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 128, 52);
  roofTex = new THREE.CanvasTexture(c); roofTex.colorSpace = THREE.SRGBColorSpace; roofTex.anisotropy = 4;
  return roofTex;
}
export function makeStandTaxi() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.35, metalness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.12, metalness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.5, metalness: 0.3 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, roughness: 0.3, metalness: 0.8 });
  const head = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff2c8, emissiveIntensity: 1.6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0xff2a2a, emissiveIntensity: 1.1 });
  const W = 1.8, put = (geo, m, x = 0, y = 0, z = 0, cast = false) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; g.add(o); return o; };
  // 아래 차체: 앞 범퍼 → 보닛 → (실내) → 트렁크 → 뒤 범퍼, 바퀴 자리는 둥글게 판다
  const R = 0.44, wf = 1.38, wb = -1.38;
  const body = new THREE.Shape();
  body.moveTo(2.25, 0.34); body.quadraticCurveTo(2.32, 0.36, 2.3, 0.6); body.quadraticCurveTo(2.26, 0.84, 1.9, 0.9);
  body.lineTo(0.95, 1.0); body.lineTo(-1.45, 1.02); body.quadraticCurveTo(-2.15, 1.0, -2.22, 0.82); body.quadraticCurveTo(-2.3, 0.5, -2.2, 0.34);
  body.lineTo(wb - R - 0.04, 0.34); body.absarc(wb, 0.34, R + 0.04, Math.PI, 0, true);
  body.lineTo(wf - R - 0.04, 0.34); body.absarc(wf, 0.34, R + 0.04, Math.PI, 0, true);
  body.lineTo(2.25, 0.34);
  put(extrudeSide(body, W, 0.1), paint, 0, 0, 0, true);
  // 실내 유리 (옆창·앞뒤 유리 한 덩어리)와 지붕
  put(extrudeSide(sideShape([[-1.72, 0.98], [-1.12, 1.5], [0.32, 1.52], [1.02, 0.98]]), 1.62, 0.05), glass);
  put(extrudeSide(sideShape([[-1.16, 1.48], [-1.02, 1.58], [0.28, 1.59], [0.42, 1.49]]), 1.66, 0.05), paint, 0, 0, 0, true);
  // 가운데 기둥(B)과 옆 몰딩 (앞뒤 기둥은 유리 모양이 맡는다)
  for (const s of [-1, 1]) {
    const x = s * 0.815;
    put(new THREE.BoxGeometry(0.04, 0.52, 0.1), trim, x, 1.25, -0.38);
    put(new THREE.BoxGeometry(0.02, 0.04, 3.2), trim, s * 0.905, 0.72, 0);      // 옆 몰딩 줄
  }
  // 바퀴와 아치 (검은 테두리)
  const tire = new THREE.CylinderGeometry(R, R, 0.26, 20).rotateZ(Math.PI / 2), cap = new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.27, 16).rotateZ(Math.PI / 2);
  const arch = new THREE.TorusGeometry(R + 0.06, 0.05, 6, 16, Math.PI).rotateY(Math.PI / 2);
  for (const z of [wf, wb]) for (const s of [-1, 1]) {
    put(tire, black, s * 0.8, R, z, true); put(cap, rim, s * 0.8, R, z);
    put(arch, black, s * 0.9, 0.34, z);
  }
  // 앞뒤 등과 번호판 자리(빈 판)
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.42, 0.13, 0.06), head, s * 0.58, 0.72, 2.27);
    put(new THREE.BoxGeometry(0.44, 0.12, 0.06), tail, s * 0.6, 0.8, -2.24);
  }
  put(new THREE.BoxGeometry(1.1, 0.12, 0.05), trim, 0, 0.52, 2.3);      // 앞 그릴
  put(new THREE.BoxGeometry(0.5, 0.15, 0.03), new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.6 }), 0, 0.5, -2.26);
  // 지붕 표시등 "TAXI" (앞뒤 면에 글자)
  const t = taxiRoofTexture();
  const lampM = new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffc830, emissiveIntensity: 0.6, roughness: 0.4 });
  const faceM = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9 });
  put(new THREE.BoxGeometry(0.66, 0.2, 0.26), [lampM, lampM, lampM, lampM, faceM, faceM], 0, 1.7, -0.36);
  return { g, len: 4.6 };
}

/** 길(점 목록)을 따라 거리 s 의 자리와 방향 */
function along(path, cum, s) {
  let i = 1; while (i < path.length - 1 && cum[i] < s) i++;
  const a = path[i - 1], b = path[i], L = Math.max(1e-6, cum[i] - cum[i - 1]), t = Math.min(1.2, (s - cum[i - 1]) / L);
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, rot: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

/**
 * o: { scene, taxi: portal.taxi, groundY, player, avatar, cars: () => [지나가는 차 Group...] }
 * start(onDone): 택시를 부른다. update(dt) 를 매 장면. active: 타는 중인가. playerOverride(dt): 그동안 아바타를 움직인다
 */
export function buildTaxiRide(o) {
  const T = o.taxi;
  if (!T || !T.path) return null;
  const path = T.path, cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = cum[cum.length - 1], stop = T.stop ?? total / 2;
  const car = makeStandTaxi();      // R13: 승강장 택시만 다듬은 모델 (지나가는 차는 그대로)
  car.g.visible = false;
  o.scene.add(car.g);
  const hidden = new Set();
  let st = null;      // { phase, t, onDone, door }
  const y = (x, z) => (T.y != null ? T.y : o.groundY(x, z));
  function put(s) { const q = along(path, cum, s); car.g.position.set(q.x, y(q.x, q.z), q.z); car.g.rotation.y = q.rot; return q; }
  function clearCars() {      // 택시 가까이 겹쳐 보이는 지나가는 차만 잠깐 숨긴다
    const list = o.cars ? o.cars() : [];
    const p = car.g.position;
    for (const g of list) {
      const near = Math.hypot(g.position.x - p.x, g.position.z - p.z) < 6.5 || Math.hypot(g.position.x - door0.x, g.position.z - door0.z) < 5;
      if (near && g.visible) { g.visible = false; hidden.add(g); } else if (!near && hidden.has(g)) { g.visible = true; hidden.delete(g); }
    }
  }
  const sq = put(stop);
  const door0 = { x: sq.x - Math.cos(sq.rot) * 1.6, z: sq.z + Math.sin(sq.rot) * 1.6 };      // 차의 오른쪽(보도 쪽) 문 옆
  function finish() {
    if (!st) return;
    const f = st.onDone; st.phase = 'gone';
    window.removeEventListener('pointerdown', skip, true); window.removeEventListener('keydown', skip, true);
    if (f) f();
  }
  function skip(e) { if (st && st.phase !== 'gone') { e.preventDefault(); e.stopPropagation(); finish(); } }
  const api = {
    get active() { return !!st && st.phase !== 'gone'; },
    start(onDone) {
      st = { phase: 'come', t: 0, onDone };
      car.g.visible = true; put(0);
      setTimeout(() => { window.addEventListener('pointerdown', skip, true); window.addEventListener('keydown', skip, true); }, 50);      // 목록을 누른 그 손가락은 건너뛰기로 치지 않는다
    },
    update(dt) {
      if (!st || st.phase === 'gone') return;
      st.t += dt;
      if (st.phase === 'come') {
        const k = Math.min(1, st.t / COME), e = 1 - Math.pow(1 - k, 2.6);      // 들어오며 천천히 선다
        put(stop * e);
        if (k >= 1) { st.phase = 'walk'; st.t = 0; }
      } else if (st.phase === 'leave') {
        const k = Math.min(1, st.t / LEAVE);
        put(stop + (total - stop) * 0.35 * k * k);
        if (k >= 1) finish();
      } else if (st.phase === 'wait' && st.t > 0.35) { st.phase = 'leave'; st.t = 0; }
      clearCars();
    },
    /** 타는 동안 아바타: 문 옆으로 걸어가 사라진다. 처리했으면 true */
    playerOverride(dt) {
      if (!st || st.phase === 'gone') return false;
      const P = o.player, A = o.avatar;
      if (st.phase === 'walk') {
        const dx = door0.x - P.pos.x, dz = door0.z - P.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.25 || st.t > 6) { st.phase = 'wait'; st.t = 0; A.group.visible = false; P.moving = false; }
        else { const step = Math.min(d, WALK_SPEED * dt); P.pos.x += dx / d * step; P.pos.z += dz / d * step; P.pos.y = o.groundY(P.pos.x, P.pos.z); P.face = Math.atan2(dx, dz); P.moving = true; A.group.visible = true; }
      } else { P.moving = false; A.group.visible = st.phase === 'come'; }
      A.group.position.copy(P.pos); A.group.rotation.y = P.face;
      return true;
    },
  };
  return api;
}
