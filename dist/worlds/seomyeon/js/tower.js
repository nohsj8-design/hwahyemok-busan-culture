import * as THREE from 'three';
import { TAU, mat, glowMat, signMat, textTex, add, polar, lerp, mod, setInst, rng, env } from './util.js?v=8e1289266ede';
import { R } from './data.js?v=8e1289266ede';
import { TOWER_V2, concreteMat, buildCoreV2 } from './tower2.js?v=8e1289266ede';      // 2026-11-16 몸체 2판 (사진 재조사·흰 콘크리트 질감). ?tower=old 면 아래의 예전 몸체

/*
 * 부산탑. 부산역사문화대전의 1970년대 사진과 기록(높이 23m, 둘레 24m, 아치형, ‘부’ 자 형상,
 * 위쪽의 오륙도, 가운데 횃불 든 남녀 동상)을 근거로 비례를 맞췄다.
 *  - 바닥에서 벌어진 네 다리가 휘어 올라와 약 9m 높이에서 아치를 이루며 모인다 (바닥 지름 약 7.6m × 둘레 24m)
 *  - 그 위로 높이가 다른 두 장의 판이 23m까지 솟는다
 * 세부 치수(다리 두께, 판의 기울기 등)는 사진에서 어림한 값이다.
 */
export const TOWER_H = 23;

export function buildTower(scene) {
  const g = new THREE.Group();
  g.position.y = R.y;
  scene.add(g);
  // 순백의 탑: 밤에도 그늘져 보이지 않게 스스로 흰빛을 띤다 (주변을 비추는 빛은 내지 않는다)
  const white = TOWER_V2 ? concreteMat(R.y + 0.65) : new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0 });
  const stone = mat(0xdcd6c6), stone2 = mat(0xc8c1b0);
  const bronze = mat(0x6e5631, true);

  /* 기단: 낮은 원형 단 */
  add(g, new THREE.CylinderGeometry(6.6, 6.8, 0.35, 64), stone2, 0, 0.175, 0, { cast: true, recv: true });
  add(g, new THREE.CylinderGeometry(5.6, 5.8, 0.3, 64), stone, 0, 0.5, 0, { cast: true, recv: true });
  const BASE = 0.65;

  /* 형태는 부산역사문화대전의 1970년대 컬러 사진(GC042P53490)을 확대해 보고 맞췄다. 탑은 2단이다.
   *  1단: 띠처럼 얇고 넓은 네 다리가 바닥에서 휘어 올라와 약 7m 높이의 받침 고리에서 만난다 (사방으로 아치가 뚫린다)
   *  2단: 받침 고리 좌우에서 두 갈래가 다시 휘어 올라 약 11m 에서 모이고, 그 사이에 동상이 선다
   *  그 위: 넓고 얇은 두 장의 판. 오른쪽 판은 곧게 23m 까지, 왼쪽 판은 왼쪽으로 10도쯤 기울어 조금 낮다.
   *        두 판은 아래에서 앞뒤로 겹치고, 위쪽에서 짧은 가로대가 둘을 잇는다
   * 세부 치수는 사진에서 어림한 값이다. */
  /* 탑의 정면: 두 판의 넓은 면이 보이는 쪽. 판은 얇아서 정면과 뒷면 두 방향에서만 제 모습으로 보인다.
   * 사람들이 광장에 들어서는 서면역 출구(137.5도 방향)에서 정면으로 보이도록 탑 몸체를 돌려 세운다. */
  const core = new THREE.Group();
  core.rotation.y = Math.PI / 2 - 137.5 * Math.PI / 180;
  g.add(core);
  let flame, flameIn, feet = [];
  if (TOWER_V2) ({ flame, flameIn, feet } = buildCoreV2(core, white, BASE));
  else {
  const strap =(draw, width, angle) => {
    const s = new THREE.Shape();
    draw(s);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 24 });
    geo.translate(0, 0, -width / 2);
    const m = add(core, geo, white, 0, BASE, 0, { cast: true, recv: true });
    m.rotation.y = angle;
    return m;
  };
  const RING_Y = 7.0;                          // 받침 고리 높이
  // 1단: 네 다리 (앞·뒤·좌·우)
  for (let i = 0; i < 4; i++) {
    strap((s) => {
      s.moveTo(4.6, 0);
      s.bezierCurveTo(4.68, 3.5, 3.7, 6.1, 1.9, RING_Y + 0.45);
      s.lineTo(1.2, RING_Y + 0.45);
      s.lineTo(1.2, RING_Y - 0.15);
      s.bezierCurveTo(2.9, 5.7, 4.02, 3.3, 4.05, 0);
    }, 1.35, i * Math.PI / 2);
  }
  // 받침 고리 (동상이 서는 자리)
  add(core, new THREE.CylinderGeometry(2.05, 2.05, 0.5, 40), white, 0, BASE + RING_Y + 0.2, 0, { cast: true, recv: true });
  // 2단: 좌우 두 갈래
  for (const a of [0, Math.PI]) {
    strap((s) => {
      s.moveTo(2.0, RING_Y + 0.3);
      s.bezierCurveTo(2.65, 8.7, 2.15, 10.2, 1.05, 11.4);
      s.lineTo(0.45, 11.4);
      s.bezierCurveTo(1.55, 10.1, 2.08, 8.7, 1.48, RING_Y + 0.3);
    }, 1.2, a);
  }
  add(core, new THREE.BoxGeometry(2.3, 0.9, 1.1), white, 0, BASE + 11.3, 0, { cast: true });

  /* 두 장의 판 */
  const B0 = BASE + 10.7, LEAN = 0.175, TH = 0.5;
  // 오른쪽: 곧게 선 높은 판 (앞쪽)
  add(core, new THREE.BoxGeometry(1.9, TOWER_H - B0, TH), white, 1.05, (TOWER_H + B0) / 2, 0.28, { cast: true, recv: true });
  // 왼쪽: 왼쪽으로 기운 조금 낮은 판 (뒤쪽)
  const LL = (TOWER_H - 0.9 - B0) / Math.cos(LEAN);
  const leftGeo = new THREE.BoxGeometry(1.7, LL, TH);
  leftGeo.translate(0, LL / 2, 0);
  const left = add(core, leftGeo, white, 0.5, B0, -0.28, { cast: true, recv: true });
  left.rotation.z = LEAN;
  // 판을 잇는 가로대와 그 위의 오륙도
  const barY = TOWER_H - 3.3;
  add(core, new THREE.BoxGeometry(2.6, 0.42, 1.06), white, -0.7, barY, 0, { cast: true });
  const rock = mat(0x6f6658, true), rock2 = mat(0x857a68, true);
  [[-1.75, 0.55], [-1.35, 0.8], [-0.95, 0.5], [-0.55, 0.9], [-0.2, 0.6], [0.05, 0.45]].forEach(([x, s], i) => {
    const m = add(core, new THREE.DodecahedronGeometry(0.26, 0), i % 2 ? rock : rock2, x, barY + 0.3 + s * 0.26, 0, { cast: true });
    m.scale.set(0.9, s * 1.5, 0.8); m.rotation.set(i, i * 2.1, 0);
  });

  /* 가운데: 자유의 횃불을 든 남녀 (단순화한 형태, 실물은 부산박물관에 있다) */
  const statue = new THREE.Group();
  statue.position.set(0, BASE + RING_Y + 0.6, 0.2);          // 받침 고리 위, 2단 두 갈래 사이
  add(statue, new THREE.BoxGeometry(2.2, 0.3, 1.0), white, 0, 0, 0, { cast: true });
  for (const sx of [-1, 1]) {
    add(statue, new THREE.CapsuleGeometry(0.24, 1.25, 3, 8), bronze, sx * 0.4, 1.05, 0, { cast: true });
    add(statue, new THREE.SphereGeometry(0.23, 8, 6), bronze, sx * 0.4, 2.1, 0);
    const arm = add(statue, new THREE.CapsuleGeometry(0.085, 1.0, 3, 6), bronze, sx * 0.17, 2.25, 0.05);
    arm.rotation.z = sx * 0.45;
  }
  add(statue, new THREE.CylinderGeometry(0.2, 0.08, 0.5, 8), bronze, 0, 2.85, 0.05);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xc97a20 });
  flame = add(statue, new THREE.ConeGeometry(0.26, 0.8, 7), flameMat, 0, 3.4, 0.05);
  flameIn = add(statue, new THREE.ConeGeometry(0.14, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xe0b060 }), 0, 3.3, 0.05);
  core.add(statue);
  }
  const flameLight = new THREE.PointLight(0xffa040, 0, 50, 1.6);
  flameLight.position.set(0, BASE + 12.6, 2.2);
  g.add(flameLight);

  /* 밤에 탑을 비추는 조명 */
  const ups = [];
  for (let i = 0; i < 3; i++) {
    const p = polar(8.6, i * (TAU / 3) + 0.5);
    const L = new THREE.PointLight(0xfff1dc, 0, 7.5, 1.6);
    L.position.set(p.x, 0.9, p.z);
    g.add(L);
    ups.push(L);
    add(g, new THREE.CylinderGeometry(0.22, 0.28, 0.3, 10), mat(0x30343e), p.x, 0.15, p.z);
  }
  const ringGlow = new THREE.MeshLambertMaterial({ color: 0xc7a25c });          // 바닥의 테두리 선: 빛을 내지 않는다
  add(g, new THREE.TorusGeometry(6.75, 0.07, 6, 96), ringGlow, 0, 0.36, 0, { rx: Math.PI / 2 });
  const beacon = add(g, new THREE.SphereGeometry(0.2, 10, 8), glowMat(0xff4a4a, 5, 0.4, 0x551111), 1.05, TOWER_H + 0.15, 0);

  /* 둘레의 화단 (사진 속 철쭉과 낮은 울타리) */
  const rand = rng(63);
  add(g, new THREE.TorusGeometry(10.2, 0.42, 6, 72), mat(0x2f6b3c, true), 0, 0.3, 0, { rx: Math.PI / 2, cast: true }).scale.z = 1.2;
  add(g, new THREE.RingGeometry(7.2, 9.8, 72).rotateX(-Math.PI / 2), mat(0x8fb651), 0, 0.03, 0, { recv: true });
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), mat(0xe2568f, true), 16);
  const bush2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0), mat(0x3f7f52, true), 16);
  // 2판: 바깥 아치의 두 발이 화단에 닿으므로 그 자리의 꽃나무는 비운다
  const footA = feet.map((p) => { const w = p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), core.rotation.y); return Math.atan2(w.z, w.x); });
  const nearFoot = (a) => footA.some((f) => Math.abs(Math.atan2(Math.sin(a - f), Math.cos(a - f))) < 0.3);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const k1 = nearFoot(a) ? 0.001 : 1, k2 = nearFoot(a + 0.2) ? 0.001 : 1;
    setInst(bush, i, Math.cos(a) * 8.5, 0.45, Math.sin(a) * 8.5, rand() * 3, k1, 0.8 * k1, k1);
    setInst(bush2, i, Math.cos(a + 0.2) * 8.5, 0.4, Math.sin(a + 0.2) * 8.5, rand() * 3, k2, 0.8 * k2, k2);
  }
  bush.castShadow = true;
  g.add(bush, bush2);

  /* 탑돌이 등불 12개 */
  const lanterns = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const p = polar(R.lantern, a);
    add(g, new THREE.CylinderGeometry(0.12, 0.16, 0.8, 8), mat(0x4a4f5c), p.x, 0.4, p.z, { cast: true });
    const m = new THREE.MeshLambertMaterial({ color: 0xfff2d6, emissive: 0xffc24a, emissiveIntensity: 0 });
    const bulb = add(g, new THREE.SphereGeometry(0.26, 12, 10), m, p.x, 0.98, p.z);
    lanterns.push({ a, m, bulb, on: 0, target: 0, wpos: new THREE.Vector3(p.x, R.y + 0.98, p.z) });
  }

  /* 높이를 알려 주는 표석 */
  const pl = polar(11.4, 2.4);
  const stoneG = new THREE.Group();
  stoneG.position.set(pl.x, 0, pl.z);
  stoneG.rotation.y = Math.atan2(pl.x, pl.z);
  add(stoneG, new THREE.BoxGeometry(2.0, 1.25, 0.3), mat(0x30343e), 0, 0.85, 0, { cast: true });
  add(stoneG, new THREE.BoxGeometry(2.3, 0.22, 0.6), mat(0x4a4f5c), 0, 0.11, 0);
  const pt = textTex('부산탑 · 1963 · 높이 23m', { w: 512, h: 300, bg: '#16203a', fg: '#ffd34d', glow: false, border: '#ffd34d' });
  add(stoneG, new THREE.PlaneGeometry(1.86, 1.1), signMat(pt, 1, 1.5), 0, 0.85, 0.16);
  g.add(stoneG);
  const plaquePos = new THREE.Vector3(pl.x * 1.14, 0, pl.z * 1.14);

  let flameLevel = 0, t = 0;
  return {
    group: g, lanterns, plaquePos,
    setProgress(startA, signed) {
      const span = Math.abs(signed), dir = Math.sign(signed) || 1;
      let n = 0;
      for (const L of lanterns) {
        L.target = span > 0.02 && mod((L.a - startA) * dir, TAU) <= span ? 1 : 0;
        if (L.target) n++;
      }
      return n;
    },
    flash() { for (const L of lanterns) { L.on = 2.2; L.target = 0; } },
    setFlame(level) { flameLevel = level; },
    lanternPos(i) { return lanterns[i].wpos; },
    update(dt, level = 0) {
      t += dt;
      white.emissiveIntensity = env.night * (TOWER_V2 ? 0.28 : 0.5);      // 2판은 스스로 띠는 빛을 줄여 곡면의 명암이 보이게 한다
      for (const L of lanterns) {
        L.on = lerp(L.on, L.target, Math.min(1, dt * 6));
        L.m.emissiveIntensity = 0.12 + env.night * 0.5 + L.on * 3.2;
        L.bulb.scale.setScalar(1 + L.on * 0.25);
      }
      const fl = 0.7 + flameLevel * 0.35;
      const flick = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
      flame.scale.set(fl * flick, fl * (1.1 + Math.sin(t * 9) * 0.12), fl * flick);
      flameIn.scale.setScalar(fl);
      flameLight.intensity = 0;                                  // 탑 자체는 빛을 내지 않는다
      for (const L of ups) L.intensity = env.night * 9;          // 화단만 은은하게 비춘다 (탑까지 닿지 않는다)

      beacon.visible = false;
    },
  };
}
