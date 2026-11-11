import * as THREE from 'three';
import { TAU, rng, setInst } from './util.js?v=947ddbf31bad';
import { R } from './data.js?v=947ddbf31bad';

/*
 * 밤의 빛. 눈부시지 않게, 그러나 어둡지 않게.
 *  - 광장 바닥: 빛을 내지 않는 색 점. 색만 있고 번지지 않는다.

 *  - 머리 위: 작은 빛 알갱이가 은은하게 떠다닌다.
 */
const DOT = [[0.95, 0.78, 0.45], [0.92, 0.92, 0.92], [0.9, 0.36, 0.4], [0.4, 0.82, 0.55], [0.5, 0.78, 0.92], [0.92, 0.55, 0.78], [0.95, 0.68, 0.34]];
const LANTERN = [[1.0, 0.62, 0.26], [1.0, 0.74, 0.36], [1.0, 0.5, 0.38], [1.0, 0.84, 0.5], [0.98, 0.56, 0.62]];

export function buildLights(scene) {
  const rand = rng(1225);

  /* 바닥의 색 점 (빛나지 않는다) */
  const N_DOT = 1300;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), N_DOT);
  dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N_DOT * 3), 3);
  for (let i = 0; i < N_DOT; i++) {
    const a = rand() * TAU, rr = 11.5 + Math.sqrt(rand()) * (R.walk - 12.5), s = 0.08 + rand() * 0.09;
    setInst(dots, i, Math.cos(a) * rr, R.y + 0.06, Math.sin(a) * rr, 0, s, 1, s);
    const c = DOT[Math.floor(rand() * DOT.length)], k = 0.5 + rand() * 0.12;      // 1 보다 한참 낮아 번지지 않는다
    dots.instanceColor.setXYZ(i, c[0] * k, c[1] * k, c[2] * k);
  }
  scene.add(dots);

  /* 머리 위의 작은 빛 알갱이 (은은하게) */
  const motes = [];
  for (let i = 0; i < 520; i++) {
    const a = rand() * TAU, rr = 6 + Math.sqrt(rand()) * 110;
    motes.push({ x: Math.cos(a) * rr, y: R.y + 1.5 + rand() * 22, z: Math.sin(a) * rr, c: DOT[Math.floor(rand() * 2)], ph: rand() * TAU, sp: 0.6 + rand() * 1.6, size: 0.05 + rand() * 0.05, air: 0.3 + rand() * 0.7 });
  }
  const mo = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), motes.length);
  mo.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(motes.length * 3), 3);
  mo.frustumCulled = false;
  scene.add(mo);

  let t = 0, skip = 0;
  return {
    count: N_DOT + motes.length,
    /** level: 밤의 정도(0~1). beat: 음악 박자 */
    update(dt, level, beat = 0) {
      t += dt;
      const on = level > 0.05;
      dots.visible = mo.visible = on;
      if (!on) return;
      if (++skip % 2) return;

      for (let i = 0; i < motes.length; i++) {
        const p = motes[i], k = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph)) + beat * 0.08;
        mo.instanceColor.setXYZ(i, p.c[0] * k, p.c[1] * k, p.c[2] * k);
        setInst(mo, i, p.x + Math.sin(t * 0.21 + p.ph) * p.air, p.y + Math.sin(t * 0.33 + p.ph * 2) * p.air, p.z + Math.cos(t * 0.17 + p.ph) * p.air, 0, p.size, p.size, p.size);
      }
      mo.instanceColor.needsUpdate = true;
      mo.instanceMatrix.needsUpdate = true;
    },
  };
}
