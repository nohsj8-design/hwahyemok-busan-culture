import * as THREE from 'three';
import { TAU, env } from './util.js?v=0081e09f0372';

/* 불꽃놀이, 소원 불빛, 어묵 김, 작은 반짝임 */
export function buildFx(scene, steamAt) {
  const bursts = [];
  const queue = [];
  let time = 0;
  const palette = [[2.4, 0.5, 0.4], [2.2, 1.6, 0.4], [0.5, 1.6, 2.4], [0.7, 2.3, 0.9], [2.3, 0.7, 1.9], [2.2, 2.0, 1.6]];
  const sprite = makeDot();

  function burst(pos, { n = 90, speed = 13, life = 2.2, size = 0.7, color = null, gravity = 4.5 } = {}) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * TAU, w = Math.acos(2 * Math.random() - 1), s = speed * (0.55 + Math.random() * 0.5);
      p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z;
      v[i * 3] = Math.sin(w) * Math.cos(u) * s; v[i * 3 + 1] = Math.cos(w) * s; v[i * 3 + 2] = Math.sin(w) * Math.sin(u) * s;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const c = color || palette[Math.floor(Math.random() * palette.length)];
    const m = new THREE.PointsMaterial({ size, map: sprite, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    m.color.setRGB(c[0], c[1], c[2]);
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    scene.add(pts);
    bursts.push({ pts, p, v, t: 0, life, gravity });
  }

  /* 소원 불빛: 탑 둘레를 천천히 도는 작은 빛 */
  const wishes = [];
  const wishGeo = new THREE.SphereGeometry(0.16, 8, 6);
  function addWish(from, index) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const hue = (index * 47) % 360;
    m.color.setHSL(hue / 360, 0.75, 0.6).multiplyScalar(2.2);
    const mesh = new THREE.Mesh(wishGeo, m);
    mesh.position.copy(from || new THREE.Vector3(0, 2, 6));
    scene.add(mesh);
    wishes.push({ mesh, a: index * 2.4, r: 3.2 + (index % 5) * 0.55, y: 5 + (index * 1.7) % 15, sp: 0.18 + (index % 3) * 0.05, k: from ? 0 : 1, from: mesh.position.clone() });
  }

  /* 어묵 김 */
  const steam = [];
  if (steamAt) {
    const sm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), sm.clone());
      scene.add(mesh);
      steam.push({ mesh, t: i / 9, ox: (Math.random() - 0.5) * 0.5, oz: (Math.random() - 0.5) * 0.5 });
    }
  }

  const tmp = new THREE.Vector3();
  return {
    burst,
    /** 탑 위로 불꽃 여러 발 */
    show(count = 9) {
      for (let i = 0; i < count; i++) {
        const u = Math.random() * TAU, rr = 4 + Math.random() * 22;
        queue.push({ at: time + i * 0.42 + Math.random() * 0.2, pos: new THREE.Vector3(Math.cos(u) * rr, 27 + Math.random() * 16, Math.sin(u) * rr) });
      }
    },
    sparkle(pos) { burst(pos, { n: 22, speed: 3.2, life: 0.8, size: 0.32, color: [2.4, 1.8, 0.6], gravity: 1 }); },
    addWish,
    onPop: null,
    update(dt) {
      time += dt;
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].at <= time) {
          burst(queue[i].pos);
          if (Math.random() < 0.5) burst(queue[i].pos, { n: 40, speed: 6, life: 1.6, size: 0.5 });
          if (this.onPop) this.onPop();
          queue.splice(i, 1);
        }
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.t += dt;
        const drag = Math.pow(0.22, dt);
        for (let k = 0; k < b.p.length; k += 3) {
          b.v[k] *= drag; b.v[k + 1] = b.v[k + 1] * drag - b.gravity * dt; b.v[k + 2] *= drag;
          b.p[k] += b.v[k] * dt; b.p[k + 1] += b.v[k + 1] * dt; b.p[k + 2] += b.v[k + 2] * dt;
        }
        b.pts.geometry.attributes.position.needsUpdate = true;
        b.pts.material.opacity = Math.max(0, 1 - Math.pow(b.t / b.life, 2));
        if (b.t >= b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
      }
      for (const w of wishes) {
        w.a += w.sp * dt;
        tmp.set(Math.cos(w.a) * w.r, w.y + Math.sin(time * 0.8 + w.a) * 0.5, Math.sin(w.a) * w.r);
        if (w.k < 1) {
          w.k = Math.min(1, w.k + dt * 0.35);
          const e = w.k * w.k * (3 - 2 * w.k);
          w.mesh.position.lerpVectors(w.from, tmp, e);
        } else w.mesh.position.copy(tmp);
        w.mesh.scale.setScalar(0.75 + Math.sin(time * 2 + w.a * 3) * 0.2 + env.night * 0.35);
      }
      for (const s of steam) {
        s.t = (s.t + dt * 0.35) % 1;
        s.mesh.position.set(steamAt.x + s.ox * (1 + s.t), steamAt.y + s.t * 1.5, steamAt.z + s.oz * (1 + s.t));
        s.mesh.scale.setScalar(0.6 + s.t * 1.8);
        s.mesh.material.opacity = 0.28 * (1 - s.t);
      }
    },
  };
}

function makeDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
