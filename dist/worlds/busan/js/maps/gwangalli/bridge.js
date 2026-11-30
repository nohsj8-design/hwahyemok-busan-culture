import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * 광안대교 (이 맵의 상징물). 코드로 짓는다. 멀리 있으니 면 수를 아끼고, 같은 재질은 한 덩어리로 합친다.
 *
 * 치수 (근거: Structurae·위키백과 — 현수교 구간 900m = 측경간 200 + 주경간 500 + 측경간 200, 폭 24m, 복층, 강재 주탑, 전체 7.42km 중 해상 구간)
 *  - 주탑 높이: 해수면 위 약 105m (R04 확인. 메트로신문 2023-03-21 "부산시설공단, 광안대교 물청소" — '바다로부터 105m 높이의 주탑'.
 *    부산시설공단 원자료는 찾지 못했다). R03 의 추정(상판 45 + 행어 10 + 처짐 50 = 105m)과 같아 숫자는 그대로.
 *  - 상판: 두 층 (아래층 약 37m, 위층 약 45m), 사이를 트러스로 잇는다 (옆에서 보면 격자).
 *  - 주탑: 두 다리 + 가로보 3개 (아래층 상판 밑, 가운데, 꼭대기). 다리는 위로 갈수록 가늘다.
 *  - 주케이블: 주경간은 포물선(처짐 50m), 측경간은 주탑 꼭대기에서 앵커(상판 높이)로 내려간다. 행어는 12.5m 간격.
 *  - 접속교: 현수교 양쪽으로 복층 트러스교가 이어지다 낮아지며 육지로 (실제 트러스교 구간 720m 근처를 줄여 표현).
 * 좌표: 다리 자체 기준 (x = 다리 방향, z = 폭 방향, y = 수면 위). 맵이 위치·방향을 정해 놓는다.
 */
const SPAN = 500, SIDE = 200, TOWER_H = 105, DECK_LO = 37, DECK_HI = 45, HALF_W = 12, LEG = 15;

function trussTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.strokeStyle = '#fff'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 3); g.lineTo(256, 3); g.moveTo(0, 61); g.lineTo(256, 61); g.stroke();      // 위·아래 현재
  g.lineWidth = 4;
  for (let i = 0; i < 4; i++) { const x = i * 64; g.beginPath(); g.moveTo(x, 61); g.lineTo(x + 32, 3); g.lineTo(x + 64, 61); g.stroke(); g.beginPath(); g.moveTo(x, 3); g.lineTo(x, 61); g.stroke(); }      // 워런 트러스
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** 한 구간의 복층 상판 (x0~x1, 높이 lo~hi). 위·아래 판 + 양옆 트러스(투명 무늬) */
function deckPart(x0, x1, lo, hi, slabs, sides) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  slabs.push(new THREE.BoxGeometry(L, 1.1, HALF_W * 2).translate(cx, hi, 0), new THREE.BoxGeometry(L, 0.9, HALF_W * 2 - 2).translate(cx, lo, 0));
  for (const s of [-1, 1]) {
    const p = new THREE.PlaneGeometry(L, hi - lo).translate(cx, (lo + hi) / 2, s * HALF_W);      // 재질이 양면이라 돌리지 않는다
    const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L / ((hi - lo) * 2));      // 격자 칸이 늘어나지 않게
    sides.push(p);
  }
}

export function buildBridge({ approach = 1400, light = true } = {}) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xece6de, roughness: 0.55, metalness: 0.25 });
  const trussM = new THREE.MeshStandardMaterial({ color: 0xe2ddd5, roughness: 0.6, metalness: 0.2, map: trussTex(), alphaTest: 0.5, transparent: false, side: THREE.DoubleSide });
  const pierM = new THREE.MeshStandardMaterial({ color: 0xbdb6ad, roughness: 0.8 });
  const parts = [], slabs = [], sides = [], piers = [];

  /* 주탑 두 개 */
  for (const tx of [-SPAN / 2, SPAN / 2]) {
    for (const s of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(1, 1, TOWER_H, 4, 1, false, Math.PI / 4).scale(2.0, 1, 2.8);      // 네모 단면 다리
      const pos = leg.attributes.position;
      for (let i = 0; i < pos.count; i++) { const k = 1 - 0.32 * ((pos.getY(i) + TOWER_H / 2) / TOWER_H); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); }      // 위로 갈수록 가늘게
      leg.translate(tx, TOWER_H / 2, s * LEG);
      parts.push(leg);
    }
    for (const [y, h] of [[DECK_LO - 4, 4], [72, 3.2], [TOWER_H - 2.5, 4.5]]) parts.push(new THREE.BoxGeometry(4.2, h, LEG * 2 + 3).translate(tx, y, 0));      // 가로보
    piers.push(new THREE.BoxGeometry(14, 6, LEG * 2 + 12).translate(tx, 1.5, 0));      // 물속 기초
  }
  /* 상판: 현수교 구간 + 접속 트러스 구간 + 낮은 고가도로 */
  const AX = SPAN / 2 + SIDE;      // 앵커 자리
  deckPart(-AX, AX, DECK_LO, DECK_HI, slabs, sides);
  for (const s of [-1, 1]) {
    piers.push(new THREE.BoxGeometry(26, DECK_LO, 34).translate(s * (AX + 13), DECK_LO / 2 - 2, 0));      // 앵커 블록
    const t0 = AX + 26, t1 = AX + 26 + approach * 0.5;
    const a = Math.min(t0, t1) * s, b = Math.max(t0, t1) * s;
    deckPart(Math.min(a, b), Math.max(a, b), DECK_LO, DECK_HI, slabs, sides);
    for (let x = t0 + 60; x < t1; x += 72) piers.push(new THREE.BoxGeometry(5, DECK_LO, 20).translate(s * x, DECK_LO / 2 - 2, 0));
    // 낮아지는 고가도로 (육지 쪽으로 기울어 내려간다)
    const Lr = approach * 0.5, ramp = new THREE.BoxGeometry(Lr, 2, HALF_W * 2);
    const rp = ramp.attributes.position;
    for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), u = s > 0 ? x / Lr + 0.5 : 0.5 - x / Lr; rp.setY(i, rp.getY(i) + DECK_HI - u * (DECK_HI - 8)); }      // 바깥으로 갈수록 낮아진다 (거울 뒤집기 없이)
    ramp.translate(s * (t1 + Lr / 2), 0, 0);
    slabs.push(ramp);
    for (let x = t1 + 50; x < t1 + approach * 0.5; x += 70) { const u = (x - t1) / (approach * 0.5); piers.push(new THREE.BoxGeometry(4, DECK_HI - u * (DECK_HI - 8), 14).translate(s * x, (DECK_HI - u * (DECK_HI - 8)) / 2 - 2, 0)); }
  }

  const mesh = (geos, m, cast = false) => { const me = new THREE.Mesh(mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q)), false), m); me.castShadow = cast; me.receiveShadow = false; g.add(me); return me; };
  mesh([...parts, ...slabs], white);
  mesh(sides, trussM);
  mesh(piers, pierM);

  /* 케이블: 선으로 (멀리서는 한 점 굵기라 선이 가장 싸고 깔끔하다) */
  const cable = [], hang = [];
  const top = TOWER_H - 1, sag = 50;
  const yMain = (x) => top - sag * (1 - (x / (SPAN / 2)) ** 2);
  for (const s of [-1, 1]) {
    const z = s * LEG;
    const N = 60;
    for (let i = 0; i < N; i++) { const x0 = -SPAN / 2 + (SPAN * i) / N, x1 = -SPAN / 2 + (SPAN * (i + 1)) / N; cable.push(x0, yMain(x0), z, x1, yMain(x1), z); }
    for (const side of [-1, 1]) {      // 측경간: 주탑 꼭대기 → 앵커 (살짝 처진 곡선)
      const xa = side * SPAN / 2, xb = side * (AX + 6), ya = top, yb = DECK_HI + 2;
      for (let i = 0; i < 20; i++) {
        const u0 = i / 20, u1 = (i + 1) / 20, f = (u) => ya + (yb - ya) * u - 9 * Math.sin(Math.PI * u);
        cable.push(xa + (xb - xa) * u0, f(u0), z, xa + (xb - xa) * u1, f(u1), z);
      }
      for (let x = SPAN / 2 + 12.5; x < AX - 6; x += 12.5) { const u = (x - SPAN / 2) / (AX + 6 - SPAN / 2); const y = ya + (yb - ya) * u - 9 * Math.sin(Math.PI * u); hang.push(side * x, DECK_HI + 0.6, z, side * x, y, z); }
    }
    for (let x = -SPAN / 2 + 12.5; x < SPAN / 2; x += 12.5) hang.push(x, DECK_HI + 0.6, z, x, yMain(x), z);
  }
  const lineM = new THREE.LineBasicMaterial({ color: 0xe8e0d6 });
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cable, 3));
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hang, 3));
  g.add(new THREE.LineSegments(cg, lineM), new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0xcfc6bb, transparent: true, opacity: 0.75 })));

  /* 아주 은은한 조명 점: 위층 상판 양옆과 주케이블을 따라 (해 질 무렵 막 켜진 정도) */
  if (light) {
    const pts = [];
    for (let x = -AX - approach * 0.5; x <= AX + approach * 0.5; x += 14) for (const s of [-1, 1]) pts.push(x, DECK_HI + 1.4, s * (HALF_W + 0.2));
    for (const s of [-1, 1]) for (let x = -SPAN / 2; x <= SPAN / 2; x += 25) pts.push(x, yMain(x) + 0.6, s * LEG);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(0xffe2b0).multiplyScalar(1.6), size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false })));
  }
  return g;
}
