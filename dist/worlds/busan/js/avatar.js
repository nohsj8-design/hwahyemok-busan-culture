import * as THREE from 'three';
import { add, lerp, TAU } from './util.js';
import { COLORS, SKINS, HAIR_COLORS, HAIRS, BODIES, AGES, INSTRUMENTS, MEDIA } from './data.js';
import { PLACE } from './place.js';

const dark = new THREE.MeshLambertMaterial({ color: 0x22252e });
const shoe = new THREE.MeshLambertMaterial({ color: 0x3a3f4d });
const woodM = new THREE.MeshLambertMaterial({ color: 0xc98a4a });
const whiteM = new THREE.MeshLambertMaterial({ color: 0xf4f2ec });
const metalM = new THREE.MeshLambertMaterial({ color: 0xc9ced6 });
const eyeM = new THREE.MeshLambertMaterial({ color: 0x1c1d22 });

/**
 * 작고 둥근 아바타. 앞은 +z.
 * look: { skin, hair, hairColor, body, age, color, hat, gear }
 *   gear: 'guitar' | 'keys' | 'wind' | 'stick' | 'brush' | 'spray' | null
 */
export function makeAvatar(look = {}) {
  const g = new THREE.Group();
  const root = new THREE.Group();
  g.add(root);
  const cloth = new THREE.MeshLambertMaterial({ color: COLORS[0] });
  const skin = new THREE.MeshLambertMaterial({ color: SKINS[1] });
  const cheek = new THREE.MeshLambertMaterial({ color: 0xf2a09a });
  const hairM = new THREE.MeshLambertMaterial({ color: HAIR_COLORS[0] });
  const hatMat = new THREE.MeshLambertMaterial({ color: 0x232a4d });

  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.15, 0.5, 0);
    add(hip, new THREE.CylinderGeometry(0.1, 0.1, 0.42, 8), dark, 0, -0.2, 0, { cast: true });
    add(hip, new THREE.BoxGeometry(0.2, 0.12, 0.3), shoe, 0, -0.44, 0.05, { cast: true });
    root.add(hip);
    legs.push(hip);
  }
  const upper = new THREE.Group();
  upper.position.y = 0.5;
  root.add(upper);
  const torso = add(upper, new THREE.CapsuleGeometry(0.31, 0.38, 4, 12), cloth, 0, 0.42, 0, { cast: true });
  const skirt = add(upper, new THREE.CylinderGeometry(0.24, 0.45, 0.4, 14), cloth, 0, 0.1, 0, { cast: true });
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.36, 0.68, 0);
    add(sh, new THREE.CapsuleGeometry(0.085, 0.3, 3, 8), cloth, 0, -0.2, 0, { cast: true });
    add(sh, new THREE.SphereGeometry(0.095, 8, 6), skin, 0, -0.42, 0);
    upper.add(sh);
    arms.push(sh);
  }
  const head = new THREE.Group();
  head.position.y = 1.14;
  upper.add(head);
  add(head, new THREE.SphereGeometry(0.37, 18, 14), skin, 0, 0, 0, { cast: true });
  for (const sx of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.045, 8, 6), eyeM, sx * 0.13, 0.03, 0.335);
    add(head, new THREE.SphereGeometry(0.06, 8, 6), cheek, sx * 0.22, -0.08, 0.28).scale.set(1, 0.6, 0.5);
  }
  // 안경 (어르신)
  const glasses = new THREE.Group();
  for (const sx of [-1, 1]) add(glasses, new THREE.TorusGeometry(0.075, 0.012, 6, 14), eyeM, sx * 0.13, 0.03, 0.35);
  add(glasses, new THREE.BoxGeometry(0.1, 0.012, 0.012), eyeM, 0, 0.04, 0.36);
  head.add(glasses);

  /* 머리 모양 */
  const cap = (r, frac, y = 0.02) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, TAU, 0, Math.PI * frac), hairM); m.position.y = y; m.rotation.x = -0.25; m.castShadow = true; return m; };
  const hairs = HAIRS.map(() => new THREE.Group());
  hairs[0].add(cap(0.385, 0.52));
  hairs[1].add(cap(0.4, 0.62));
  hairs[2].add(cap(0.4, 0.6)); add(hairs[2], new THREE.CapsuleGeometry(0.2, 0.42, 3, 8), hairM, 0, -0.34, -0.22, { cast: true }).scale.set(1.5, 1, 0.7);
  hairs[3].add(cap(0.385, 0.52)); add(hairs[3], new THREE.CapsuleGeometry(0.09, 0.3, 3, 8), hairM, 0, -0.08, -0.42, { rx: 0.5, cast: true });
  for (let i = 0; i < 9; i++) { const u = (i / 9) * TAU, top = i % 3 === 0; add(hairs[4], new THREE.SphereGeometry(0.17, 8, 6), hairM, Math.cos(u) * (top ? 0.14 : 0.3), top ? 0.34 : 0.16, Math.sin(u) * (top ? 0.14 : 0.3) - 0.05, { cast: true }); }
  hairs[5].add(cap(0.385, 0.52)); add(hairs[5], new THREE.SphereGeometry(0.15, 10, 8), hairM, 0, 0.42, -0.08, { cast: true });
  hairs.forEach((h) => head.add(h));

  /* 모자 */
  const hats = [null, new THREE.Group(), new THREE.Group(), new THREE.Group()];
  add(hats[1], new THREE.SphereGeometry(0.41, 16, 8, 0, TAU, 0, Math.PI * 0.5), hatMat, 0, 0.06, 0);
  add(hats[1], new THREE.CylinderGeometry(0.26, 0.26, 0.04, 12, 1, false, 0, Math.PI), hatMat, 0, 0.1, 0.3, { ry: -Math.PI / 2 }).scale.z = 1.2;
  add(hats[2], new THREE.SphereGeometry(0.41, 16, 8, 0, TAU, 0, Math.PI * 0.55), cloth, 0, 0.04, 0);
  add(hats[2], new THREE.SphereGeometry(0.09, 8, 6), whiteM, 0, 0.47, 0);
  add(hats[3], new THREE.SphereGeometry(0.38, 12, 8), new THREE.MeshLambertMaterial({ color: 0xff4f6d }), 0.05, 0.31, 0).scale.set(1.12, 0.34, 1.12);
  hats.forEach((h) => { if (h) head.add(h); });

  /* 소품 */
  const gear = {};
  gear.guitar = new THREE.Group();
  add(gear.guitar, new THREE.CylinderGeometry(0.23, 0.23, 0.09, 14), woodM, 0, -0.1, 0, { rx: Math.PI / 2 });
  add(gear.guitar, new THREE.CylinderGeometry(0.17, 0.17, 0.09, 14), woodM, 0, 0.14, 0, { rx: Math.PI / 2 });
  add(gear.guitar, new THREE.BoxGeometry(0.06, 0.55, 0.04), dark, 0, 0.5, 0);
  gear.keys = new THREE.Group();
  add(gear.keys, new THREE.BoxGeometry(0.9, 0.07, 0.26), dark, 0, 0, 0);
  add(gear.keys, new THREE.BoxGeometry(0.84, 0.03, 0.16), whiteM, 0, 0.045, 0.03);
  upper.add(gear.guitar, gear.keys);
  gear.wind = add(arms[1], new THREE.CylinderGeometry(0.025, 0.035, 0.6, 8), metalM, 0, -0.45, 0.2, { rx: Math.PI / 2 });
  gear.stick = [0, 1].map((i) => add(arms[i], new THREE.CylinderGeometry(0.015, 0.02, 0.45, 6), woodM, 0, -0.5, 0.18, { rx: Math.PI / 2 - 0.4 }));
  gear.brush = new THREE.Group();
  add(gear.brush, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), woodM, 0, 0, 0);
  add(gear.brush, new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshLambertMaterial({ color: 0x2bd4ff }), 0, 0.27, 0);
  gear.brush.position.set(0, -0.5, 0.05);
  arms[1].add(gear.brush);
  gear.spray = add(arms[1], new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10), new THREE.MeshLambertMaterial({ color: 0xff5fa8 }), 0, -0.52, 0.04);

  let gearId = null, stoop = 0;
  function poseGear(playing) {
    if (playing) { gear.guitar.position.set(0.02, 0.38, 0.33); gear.guitar.rotation.set(0, 0, 1.15); gear.keys.position.set(0, 0.36, 0.5); gear.keys.rotation.set(0.25, 0, 0); }
    else { gear.guitar.position.set(0, 0.5, -0.34); gear.guitar.rotation.set(0, 0, 0.5); gear.keys.position.set(0, 0.45, -0.36); gear.keys.rotation.set(Math.PI / 2, 0, 0.5); }
  }

  const st = { phase: Math.random() * 6, emote: null, et: 0, moveK: 0, jumpY: 0, mode: null, hitT: 9, lieK: 0 };
  const api = {
    group: g, head, upper, arms, legs, state: st, look: {},
    /** 모습을 통째로 바꾼다 (입장 화면에서 고를 때마다 불린다) */
    apply(L) {
      const k = Object.assign({ skin: 1, hair: 0, hairColor: 0, body: 'n', age: 'young', color: 0, hat: 0, gear: null }, api.look, L);
      api.look = k;
      cloth.color.setHex(COLORS[k.color % COLORS.length]);
      skin.color.setHex(SKINS[k.skin % SKINS.length]);
      cheek.color.setHex(SKINS[k.skin % SKINS.length]).lerp(new THREE.Color(0xff7a7a), 0.38);
      hairM.color.setHex(HAIR_COLORS[k.hairColor % HAIR_COLORS.length]);
      hairs.forEach((h, i) => { h.visible = i === k.hair; });
      hats.forEach((h, i) => { if (h) h.visible = i === k.hat; });
      skirt.visible = k.body === 'f';
      torso.scale.set(k.body === 'm' ? 1.14 : k.age === 'middle' ? 1.07 : 1, 1, k.age === 'middle' ? 1.08 : 1);
      arms.forEach((a, i) => { a.position.x = (i ? 1 : -1) * (k.body === 'm' ? 0.4 : 0.36); });
      const child = k.age === 'child';
      root.scale.setScalar((child ? 0.72 : 1) * (k.scale || 1));
      head.scale.setScalar(child ? 1.2 : 1);
      glasses.visible = k.age === 'senior';
      stoop = k.age === 'senior' ? 0.16 : 0;
      gearId = k.gear;
      gear.guitar.visible = gearId === 'guitar';
      gear.keys.visible = gearId === 'keys';
      gear.wind.visible = gearId === 'wind';
      gear.stick.forEach((s) => { s.visible = gearId === 'stick'; });
      gear.brush.visible = gearId === 'brush';
      gear.spray.visible = gearId === 'spray';
      poseGear(st.mode === 'play');
    },
    play(name, dur) { st.emote = name; st.et = 0; st.dur = dur || { wave: 1.6, bow: 1.3, jump: 0.55 }[name] || 1; },
    /** 'play'(연주) | 'dance'(춤) | 'paint'(그리기) | 'lie'(눕기) | null */
    setMode(m) { if (st.mode !== m) { st.mode = m; poseGear(m === 'play'); } },
    strum() { st.hitT = 0; },
    busy() { return !!st.emote; },
    update(dt, moving, beatPhase = 0) {
      st.moveK = lerp(st.moveK, moving ? 1 : 0, Math.min(1, dt * 10));
      if (moving) st.phase += dt * 10.5;
      st.hitT += dt;
      st.lieK = lerp(st.lieK, st.mode === 'lie' && !moving ? 1 : 0, Math.min(1, dt * 5));
      const sw = Math.sin(st.phase) * st.moveK;
      let lL = sw * 0.75, lR = -sw * 0.75;
      let aL = -sw * 0.6, aR = sw * 0.6, aLz = 0.12, aRz = -0.12, bend = stoop, headX = 0, twist = 0, lift = 0;
      const bob = Math.abs(Math.cos(st.phase)) * 0.05 * st.moveK;
      const idle = Math.sin(performance.now() * 0.002 + st.phase) * 0.012 * (1 - st.moveK);
      const b = Math.sin(beatPhase * TAU), b2 = Math.sin(beatPhase * TAU * 2);
      const still = 1 - st.moveK;
      const k = Math.max(0, 1 - st.hitT * 5);
      if (st.mode === 'play' && still > 0.5) {
        if (gearId === 'guitar') { aL = -1.1; aLz = 0.5; aR = -0.75 - k * 0.5; aRz = -0.55; }
        else if (gearId === 'wind') { aL = -1.5; aR = -1.5; aLz = -0.35; aRz = 0.35; headX = -0.05; }
        else if (gearId === 'stick') { aL = -1.0 - (k > 0.5 ? 0.6 : 0); aR = -1.0 - k * 0.6; aLz = -0.1; aRz = 0.1; }
        else { aL = -1.15 - k * 0.25; aR = -1.15 - k * 0.25; aLz = -0.15; aRz = 0.15; }
        headX += 0.06 + b * 0.05; lift = Math.max(0, b) * 0.02;
      } else if (st.mode === 'dance' && still > 0.5) {
        aL = -1.6 + b * 1.0; aR = -1.6 - b * 1.0; aLz = 0.5 + b2 * 0.3; aRz = -0.5 + b2 * 0.3;
        twist = b * 0.45; lift = Math.abs(b2) * 0.1; lL = b * 0.35; lR = -b * 0.35; headX = b2 * 0.08;
      } else if (st.mode === 'paint' && still > 0.5) {
        aR = -1.5 + b2 * 0.25; aRz = -0.2 + b * 0.25;
      }
      if (st.lieK > 0.01) {          // 드러눕기: 팔을 벌리고 하늘을 본다
        const q = st.lieK;
        aL = lerp(aL, 0.1, q); aR = lerp(aR, 0.1, q); aLz = lerp(aLz, 1.25, q); aRz = lerp(aRz, -1.25, q);
        lL = lerp(lL, -0.12, q); lR = lerp(lR, 0.12, q); bend = lerp(bend, 0, q); lift = 0;
      }
      st.jumpY = 0;
      if (st.emote) {
        st.et += dt;
        const e = st.et / st.dur;
        if (st.emote === 'wave') { aR = 0; aRz = -2.5 + Math.sin(st.et * 12) * 0.35; headX = -0.08; }
        if (st.emote === 'bow') bend += Math.sin(Math.min(1, e) * Math.PI) * 0.75;
        if (st.emote === 'jump') { st.jumpY = Math.sin(Math.min(1, e) * Math.PI) * 0.95; aL = aR = -2.4; }
        if (st.emote === 'clap') { const c = Math.sin(st.et * 16) * 0.2; aL = -1.25; aR = -1.25; aLz = -0.42 + c; aRz = 0.42 - c; }
        if (e >= 1) st.emote = null;
      }
      legs[0].rotation.x = lL; legs[1].rotation.x = lR;
      arms[0].rotation.x = aL; arms[0].rotation.z = aLz;
      arms[1].rotation.x = aR; arms[1].rotation.z = aRz;
      upper.rotation.x = bend; upper.rotation.y = twist;
      upper.position.y = 0.5 + bob + idle + lift;
      head.rotation.x = headX;
      root.rotation.x = -st.lieK * Math.PI / 2;
      root.position.y = st.jumpY + st.lieK * 0.32;
      root.position.z = st.lieK * 0.85;
    },
  };
  api.apply(look);
  return api;
}

/** 프로필(저장된 설정)에서 아바타 모습을 만든다 */
export function lookOf(p) {
  const gear = p.role === 'music' ? (INSTRUMENTS.find((i) => i.id === p.inst) || INSTRUMENTS[0]).gear : (MEDIA.find((m) => m.id === p.medium) || MEDIA[2]).gear;
  return { skin: p.skin, hair: p.hair, hairColor: p.hairColor, body: p.body, age: p.age, color: p.color, hat: p.hat, gear };
}

/** 광장을 오가는 시민과 거리의 연주자 (접속자가 아니라 풍경) */
export function makeCrowd(scene, rand, stages, obstacles) {
  const list = [];
  const ri = (n) => Math.floor(rand() * n);
  const randomLook = () => ({
    skin: ri(SKINS.length), hair: ri(HAIRS.length), hairColor: rand() < 0.75 ? ri(3) : ri(HAIR_COLORS.length), body: BODIES[ri(3)].id,
    age: AGES[[1, 1, 1, 2, 2, 3, 0][ri(7)]].id, color: ri(COLORS.length), hat: rand() < 0.3 ? 1 + ri(3) : 0,
    gear: rand() < 0.3 ? ['guitar', 'keys', 'brush', 'spray', 'wind'][ri(5)] : null, scale: 0.94 + rand() * 0.1,
  });
  const pick = () => {
    for (let k = 0; k < 20; k++) {
      const a = rand() * TAU, r = 13 + rand() * 31, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.2)) return { x, z };
    }
    return { x: 20, z: 0 };
  };
  for (let i = 0; i < 18; i++) {
    const look = randomLook();
    if (look.age === 'senior' && rand() < 0.8) look.hairColor = 4 + ri(2);
    const av = makeAvatar(look);
    const p = pick();
    av.group.position.set(p.x, PLACE.y, p.z);
    scene.add(av.group);
    list.push({ av, x: p.x, z: p.z, goal: pick(), speed: (look.age === 'senior' ? 0.9 : 1.2) + rand() * 0.7, pause: rand() * 4, mode: 'walk', waveCd: 0, clapT: rand() * 3 });
  }
  const players = stages.map((s, i) => {
    const av = makeAvatar({ ...randomLook(), age: 'young', gear: ['guitar', 'keys', 'keys'][i % 3], color: [3, 1, 6][i % 3], scale: 1 });
    av.group.position.set(s.x, PLACE.y + 0.05, s.z);
    av.group.rotation.y = Math.atan2(-s.x, -s.z);
    av.setMode('play');
    scene.add(av.group);
    return { av };
  });

  let attract = null;
  return {
    list, players,
    setAttraction(pos) {
      if (!pos) { if (attract) { attract = null; for (const w of list) if (w.mode !== 'walk') { w.mode = 'walk'; w.goal = pick(); w.av.setMode(null); } } return; }
      if (attract && Math.hypot(attract.x - pos.x, attract.z - pos.z) < 2) return;
      attract = { x: pos.x, z: pos.z };
      for (const w of list) if (w.mode !== 'walk') { w.mode = 'walk'; w.av.setMode(null); }
      const near = list.slice().sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z)).slice(0, 7);
      near.forEach((w, i) => {
        const u = (i / 7) * TAU + 0.4, rr = 4.2 + (i % 2) * 1.3;
        w.mode = 'go'; w.goal = { x: pos.x + Math.cos(u) * rr, z: pos.z + Math.sin(u) * rr }; w.pause = 0;
      });
    },
    audience() { return list.filter((w) => w.mode === 'watch'); },
    update(dt, beatPhase) {
      for (const w of list) {
        w.waveCd = Math.max(0, w.waveCd - dt);
        let moving = false;
        if (w.mode === 'watch') {
          w.av.group.rotation.y = Math.atan2(attract.x - w.x, attract.z - w.z);
          w.clapT -= dt;
          if (w.clapT <= 0) { w.clapT = 3 + Math.random() * 5; w.av.play('clap', 1.6); }
        } else if (w.pause > 0) w.pause -= dt;
        else if (!w.av.busy()) {
          const dx = w.goal.x - w.x, dz = w.goal.z - w.z, d = Math.hypot(dx, dz);
          if (d < 0.3) {
            if (w.mode === 'go') { w.mode = 'watch'; w.av.setMode(Math.random() < 0.45 ? 'dance' : null); }
            else { w.goal = pick(); w.pause = 1 + Math.random() * 5; }
          } else {
            const sp = w.mode === 'go' ? 3.2 : w.speed;
            w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt;
            const rr = Math.hypot(w.x, w.z);
            if (rr < 11.6) { w.x *= 11.6 / rr; w.z *= 11.6 / rr; }   // 탑 화단은 돌아서 간다
            w.av.group.rotation.y = Math.atan2(dx, dz);
            moving = true;
          }
        }
        w.av.group.position.set(w.x, PLACE.y, w.z);
        w.av.update(dt, moving, beatPhase);
      }
      for (const p of players) p.av.update(dt, false, beatPhase);
    },
    greet(pos, radius = 8) {
      const out = [];
      for (const w of list) {
        if (w.waveCd <= 0 && w.mode === 'walk' && Math.hypot(w.x - pos.x, w.z - pos.z) < radius) {
          w.pause = 2.2; w.waveCd = 6;
          w.av.group.rotation.y = Math.atan2(pos.x - w.x, pos.z - w.z);
          setTimeout(() => w.av.play('wave'), 350 + Math.random() * 300);
          out.push(w);
        }
      }
      return out;
    },
  };
}
