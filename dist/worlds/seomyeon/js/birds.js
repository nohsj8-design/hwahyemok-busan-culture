import * as THREE from 'three';
import { TAU, add, lerp } from './util.js?v=973b7733e829';

/* 갈매기. 평소엔 탑 둘레를 돌고, 과자를 던지면 내려와 쪼아 먹는다. */
export function buildBirds(scene, perches) {
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const grey = new THREE.MeshLambertMaterial({ color: 0xb9c2cc });
  const beak = new THREE.MeshLambertMaterial({ color: 0xf2a03a });
  const dark = new THREE.MeshLambertMaterial({ color: 0x22252e });
  const bodyGeo = new THREE.SphereGeometry(0.17, 8, 6);
  const wingGeo = new THREE.BoxGeometry(0.62, 0.03, 0.26).translate(0.31, 0, 0);

  function makeGull() {
    const g = new THREE.Group();
    const b = add(g, bodyGeo, white, 0, 0, 0, { cast: true });
    b.scale.set(0.85, 0.8, 2.0);
    add(g, new THREE.SphereGeometry(0.11, 8, 6), white, 0, 0.1, 0.33);
    add(g, new THREE.ConeGeometry(0.035, 0.14, 5), beak, 0, 0.09, 0.47, { rx: Math.PI / 2 });
    for (const sx of [-1, 1]) add(g, new THREE.SphereGeometry(0.02, 5, 4), dark, sx * 0.06, 0.14, 0.4);
    add(g, new THREE.BoxGeometry(0.16, 0.02, 0.2), grey, 0, 0.02, -0.38);
    const wl = new THREE.Mesh(wingGeo, grey), wr = new THREE.Mesh(wingGeo, grey);
    wl.position.set(0.1, 0.05, 0); wr.position.set(-0.1, 0.05, 0); wr.scale.x = -1;
    g.add(wl, wr);
    scene.add(g);
    return { g, wl, wr };
  }

  const gulls = [];
  for (let i = 0; i < 11; i++) {
    const m = makeGull();
    gulls.push({
      ...m, state: 'orbit', t: Math.random() * 10,
      oa: Math.random() * TAU, or: 9 + Math.random() * 20, oy: 15 + Math.random() * 12, os: (0.16 + Math.random() * 0.14) * (Math.random() > 0.5 ? 1 : -1),
      pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), k: 0, timer: 0, perchOn: null,
    });
  }
  // 말뚝에 앉아 있는 갈매기
  const sitters = perches.map((p) => {
    const m = makeGull();
    m.g.position.copy(p).add(new THREE.Vector3(0, 0.14, 0));
    m.g.rotation.y = Math.random() * TAU;
    m.wl.rotation.y = 1.3; m.wr.rotation.y = -1.3;
    return { ...m, t: Math.random() * 5, base: m.g.rotation.y };
  });

  const tmp = new THREE.Vector3();
  function orbitPos(b, out) {
    return out.set(Math.cos(b.oa) * b.or, b.oy + Math.sin(b.t * 0.7) * 1.2, Math.sin(b.oa) * b.or);
  }
  function face(b, target) {
    tmp.copy(target).sub(b.g.position);
    if (tmp.lengthSq() > 1e-5) b.g.rotation.y = Math.atan2(tmp.x, tmp.z);
  }

  const api = {
    gulls,
    onCry: null,
    /** 땅의 한 지점에 과자를 던졌다. headTarget 을 주면 한 마리가 머리 위에 앉는다 */
    feed(point, headTarget) {
      const free = gulls.filter((b) => b.state === 'orbit').sort((a, b) => a.g.position.distanceToSquared(point) - b.g.position.distanceToSquared(point));
      free.slice(0, 6).forEach((b, i) => {
        b.state = 'dive'; b.k = 0;
        b.from.copy(b.g.position);
        const u = Math.random() * TAU, rr = 0.5 + Math.random() * 1.6;
        b.to.set(point.x + Math.cos(u) * rr, point.y + 0.14, point.z + Math.sin(u) * rr);
        b.dur = 1.6 + i * 0.25 + Math.random() * 0.4;
        b.perchOn = i === 0 ? headTarget : null;
      });
      return free.length;
    },
    update(dt) {
      for (const b of gulls) {
        b.t += dt;
        let flap = 0.5;
        if (b.state === 'orbit') {
          b.oa += b.os * dt;
          orbitPos(b, tmp);
          b.g.position.lerp(tmp, Math.min(1, dt * 2));
          b.g.rotation.y = Math.atan2(-Math.sin(b.oa) * Math.sign(b.os), Math.cos(b.oa) * Math.sign(b.os));
          b.g.rotation.z = -0.25 * Math.sign(b.os);
          b.g.rotation.x = 0;
          flap = 0.35 + Math.max(0, Math.sin(b.t * 0.5)) * 0.4;
          if (api.onCry && Math.random() < dt * 0.012) api.onCry();
        } else if (b.state === 'dive' || b.state === 'rise') {
          b.k = Math.min(1, b.k + dt / b.dur);
          const e = b.k * b.k * (3 - 2 * b.k);
          const prev = tmp.copy(b.g.position);
          b.g.position.lerpVectors(b.from, b.to, e);
          b.g.position.y += Math.sin(e * Math.PI) * (b.state === 'dive' ? 2.5 : 4);
          const dx = b.g.position.x - prev.x, dz = b.g.position.z - prev.z;
          if (dx * dx + dz * dz > 1e-6) b.g.rotation.y = Math.atan2(dx, dz);
          b.g.rotation.z = 0;
          flap = 0.9;
          if (b.k >= 1) {
            if (b.state === 'dive') { b.state = 'peck'; b.timer = 3.2 + Math.random() * 1.5; }
            else b.state = 'orbit';
          }
        } else if (b.state === 'peck') {
          b.timer -= dt;
          b.g.rotation.x = Math.max(0, Math.sin(b.t * 9)) * 0.7;
          flap = 0;
          if (b.timer <= 0) {
            b.g.rotation.x = 0;
            if (b.perchOn) { b.state = 'toHead'; b.k = 0; b.from.copy(b.g.position); b.dur = 0.9; }
            else { b.state = 'rise'; b.k = 0; b.from.copy(b.g.position); orbitPos(b, b.to); b.dur = 2.4; }
          }
        } else if (b.state === 'toHead') {
          b.k = Math.min(1, b.k + dt / b.dur);
          const hp = b.perchOn();
          b.g.position.lerpVectors(b.from, hp, b.k);
          b.g.position.y += Math.sin(b.k * Math.PI) * 1.2;
          face(b, hp);
          flap = 1;
          if (b.k >= 1) { b.state = 'head'; b.timer = 14; if (api.onLand) api.onLand(); }
        } else if (b.state === 'head') {
          b.timer -= dt;
          b.g.position.copy(b.perchOn());
          b.g.rotation.y += Math.sin(b.t * 1.3) * dt * 0.8;
          flap = 0;
          if (b.timer <= 0) { b.perchOn = null; b.state = 'rise'; b.k = 0; b.from.copy(b.g.position); orbitPos(b, b.to); b.dur = 2.6; }
        }
        const ang = flap === 0 ? 1.25 : Math.sin(b.t * (8 + flap * 8)) * (0.25 + flap * 0.6);
        // 앉아 있을 때는 날개를 몸 뒤로 접는다
        b.wl.rotation.set(0, flap === 0 ? 1.3 : 0, flap === 0 ? 0 : ang);
        b.wr.rotation.set(0, flap === 0 ? -1.3 : 0, flap === 0 ? 0 : -ang);
      }
      for (const s of sitters) {
        s.t += dt;
        s.g.rotation.y = s.base + Math.sin(s.t * 0.6) * 0.5;
        s.g.rotation.x = Math.max(0, Math.sin(s.t * 0.9 + 2)) > 0.95 ? 0.4 : 0;
      }
    },
  };
  void lerp;
  return api;
}
