import * as THREE from 'three';
import { TAU, deg, angDiff } from './util.js';
import { makePerson, makeKeyboard, SIZE } from './people.js';

/**
 * 광장과 거리의 시민 21명 (접속자가 아니라 풍경).
 * 3D 캐릭터 일곱 종류를 세 가지 모습(원본, 옷 색·소품을 바꾼 둘)으로 한 번씩 쓴다.
 * js/avatar.js 의 예전 makeCrowd 와 쓰는 법이 같다.
 *
 * 누가 어디를 걷는지는 맵이 정한다 (layout). 서면은 js/maps/seomyeon/crowd.js.
 *  layout.walkers: [{ type, variant, zone, slow? ... }]   걷는 사람
 *  layout.players: [{ type, variant, gear }]                 공연 자리마다 서는 연주자 (순서대로 돌려 쓴다)
 *  layout.y: 바닥 높이, layout.yOf(w): 사람마다 다른 바닥 높이 (없으면 y)
 *  layout.pick(w, ring, rand): 다음에 갈 곳 {x, z}.  ring(r0, r1, a0, a1) 은 장애물을 피한 고리 안의 한 점
 *  layout.keep(w): 걷는 중 들어가면 안 되는 곳에서 밀어내기 (선택)
 *  layout.pauseFace(w): 멈춰 섰을 때 볼 방향 (선택, 없으면 그대로)
 *  layout.arrive(w): 목적지에 닿았을 때 { pause, mode } (선택)
 *  layout.yAt(x, z): 바닥 높이가 자리마다 다를 때 (선택, 모래 비탈 등. 없으면 사람마다 고정 높이)
 *  layout.longShadow: { dir: [x, z], len } 해가 낮은 맵에서 발밑에 길게 늘어진 그림자 판 (선택. 사람을 그림자용으로 한 번 더 그리지 않는다)
 *
 * 관객 모으기 (setAttraction): 무대에서 가까운 사람부터 7명, 걸음은 평소의 두 배 남짓(빠른 걸음). 16m보다 먼 사람은
 *  화면 밖에 있을 때만 무대 쪽 12m 지점으로 옮겨 놓고 걸어오게 한다 (넓은 해변에서도 10초 안에 모이게). visible(x, z) 는 main.js 가 준다.
 */
const GO_FAST = 3.4, GO_SLOW = 2.7, FAR = 16, WARP = 12, REACH = 21;
function longShadowMesh(len) {
  if (!longShadowMesh.m) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 128;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(40,20,40,0.42)'); gr.addColorStop(0.5, 'rgba(40,20,40,0.22)'); gr.addColorStop(1, 'rgba(40,20,40,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(9, 0); g.lineTo(23, 0); g.lineTo(28, 128); g.lineTo(4, 128); g.closePath(); g.fill();
    longShadowMesh.m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  const geo = new THREE.PlaneGeometry(0.62, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2 - 0.1);      // 발에서 시작해 +z 로 뻗는다 (uv 위쪽이 발)
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const me = new THREE.Mesh(geo, longShadowMesh.m); me.renderOrder = 2;
  return me;
}

export function makeCrowd(scene, rand, stages, obstacles, layout) {
  const WALKERS = layout.walkers, PLAYERS = layout.players, Y = layout.y;
  const list = [];
  const clear = (x, z) => !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.2);
  const ring = (r0, r1, a0 = 0, a1 = TAU) => {
    for (let k = 0; k < 20; k++) {
      const a = a0 + rand() * (a1 - a0), r = r0 + rand() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clear(x, z)) return { x, z };
    }
    return { x: Math.cos(a0) * r1, z: Math.sin(a0) * r1 };
  };
  const pick = (w) => layout.pick(w, ring, rand);

  for (const def of WALKERS) {
    const av = makePerson({ ...def, blob: true });      // 시민의 그림자는 발밑 둥근 그림자
    const w = { av, ...def, x: 0, z: 0, y: layout.yOf ? layout.yOf(def) : Y, mode: 'walk', waveCd: 0, clapT: rand() * 3, face: rand() * TAU };
    Object.assign(w, pick(w));
    w.goal = pick(w);
    w.speed = (def.slow ? 0.72 : 1.15) + rand() * (def.slow ? 0.2 : 0.45);
    w.pause = rand() * 5;
    av.group.position.set(w.x, w.y, w.z);
    av.group.rotation.y = w.face;
    scene.add(av.group);
    if (layout.longShadow) { w.sh = longShadowMesh(layout.longShadow.len); w.sh.rotation.y = Math.atan2(layout.longShadow.dir[0], layout.longShadow.dir[1]); scene.add(w.sh); }
    list.push(w);
  }
  const players = stages.map((s, i) => {
    const def = PLAYERS[i % PLAYERS.length], av = makePerson({ ...def, blob: true }), ry = Math.atan2(-s.x, -s.z);
    av.group.position.set(s.x, (layout.yAt ? layout.yAt(s.x, s.z) : Y) + 0.05, s.z);
    av.group.rotation.y = ry;
    av.setMode('play');
    scene.add(av.group);
    if (layout.longShadow) { av.sh = longShadowMesh(layout.longShadow.len); av.sh.rotation.y = Math.atan2(layout.longShadow.dir[0], layout.longShadow.dir[1]); scene.add(av.sh); }
    if (def.gear === 'keys') {
      const kb = makeKeyboard();
      kb.scale.setScalar(SIZE);
      kb.position.set(s.x + Math.sin(ry) * 0.46 * SIZE, Y + 0.05, s.z + Math.cos(ry) * 0.46 * SIZE);
      kb.rotation.y = ry;
      scene.add(kb);
    }
    return { av, type: def.type, variant: def.variant, kb: def.gear === 'keys' ? scene.children[scene.children.length - 1] : null, home: { x: s.x, z: s.z, face: ry }, x: s.x, z: s.z, face: ry, moving: false };
  });

  const plaza = list.filter((w) => (layout.gathers ? layout.gathers(w) : true));      // 공연에 모여드는 사람 (서면은 길 건너 인도 사람은 빼고)
  let attract = null;
  return {
    list, players,
    /** 주인공과 똑같은 모습(같은 캐릭터·같은 옷차림)의 시민은 숨긴다. 시민 21명이 7종 × 3가지를 한 번씩 다 써서 꼭 한 명이 겹친다 */
    hideLike(type, variant) {
      for (const w of [...list, ...players]) {
        w.hidden = w.type === type && (w.variant || 0) === (variant || 0);
        w.av.group.visible = !w.hidden;
        const sh = w.sh || w.av.sh; if (sh) sh.visible = !w.hidden;
      }
    },
    /** 공연하는 자리로 가까운 7명을 모은다. face(관객이 설 쪽의 방향, 라디안)를 주면 그쪽으로 반원, 없으면 빙 둘러선다 */
    setAttraction(pos, face = null, visible = null) {
      if (!pos) { if (attract) { attract = null; for (const w of plaza) if (w.mode !== 'walk') { w.mode = 'walk'; w.goal = pick(w); w.av.setMode(null); } } return; }
      if (attract && Math.hypot(attract.x - pos.x, attract.z - pos.z) < 2) return;
      attract = { x: pos.x, z: pos.z };
      for (const w of plaza) if (w.mode !== 'walk') { w.mode = 'walk'; w.av.setMode(null); }
      // 가까운 사람부터, 9초 안에 올 수 있는 사람만 (가깝거나, 화면 밖이라 무대 쪽으로 옮겨 놓을 수 있는 사람). 최대 7명
      const near = [];
      for (const w of plaza.slice().sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z))) {
        if (near.length >= 7) break;
        const d = Math.hypot(w.x - pos.x, w.z - pos.z);
        if (d > FAR && visible && layout.walkable) {      // 멀리 있는 사람: 지금 자리도, 옮길 자리도 화면 밖일 때만 무대 쪽으로 옮겨 놓는다 (서면처럼 걸을 곳을 알려 주지 않는 맵은 옮기지 않는다)
          const nx = pos.x + (w.x - pos.x) / d * WARP, nz = pos.z + (w.z - pos.z) / d * WARP;
          if (layout.walkable(nx, nz) && !visible(w.x, w.z) && !visible(nx, nz)) { w.x = nx; w.z = nz; near.push(w); continue; }
        }
        if (d <= (layout.reach || REACH) || !layout.walkable) near.push(w);      // reach: 맵마다 부르는 거리 (R09 구남로는 좁고 길어서 더 멀리서)      // 옮기지 않는 맵은 예전처럼 가까운 7명
      }
      near.forEach((w, i) => {
        const u = face == null ? (i / 7) * TAU + 0.4 : face + (i / 6 - 0.5) * 2.5, rr = 4.2 + (i % 2) * 1.3;      // 반원: 정면 기준 좌우 약 70도씩
        let gx = Math.cos(u) * rr, gz = Math.sin(u) * rr;
        if (layout.walkable && !layout.walkable(pos.x + gx, pos.z + gz)) {      // R08: 관객 자리가 걸을 수 없는 곳(찻길 등)이면 무대 쪽으로 당기거나 반대편으로
          const tries = [[0.75, 1], [0.55, 1], [1, -1], [0.75, -1], [1, 0]];
          for (const [k, mx] of tries) { const tx = mx === 0 ? 0 : gx * k * mx, tz = gz * k * (mx === 0 ? 1.3 : 1); if (layout.walkable(pos.x + tx, pos.z + tz)) { gx = tx; gz = tz; break; } }
        }
        w.mode = 'go'; w.goal = { x: pos.x + gx, z: pos.z + gz }; w.pause = 0; w.av.setMode(null);      // 앉아 있던 사람도 일어선다
      });
    },
    audience() { return list.filter((w) => w.mode === 'watch' && !w.hidden); },
    update(dt, beatPhase) {
      for (const w of list) {
        w.waveCd = Math.max(0, w.waveCd - dt);
        let moving = false, want = w.face;
        if (w.mode === 'watch') {
          want = Math.atan2(attract.x - w.x, attract.z - w.z);
          w.clapT -= dt;
          if (w.clapT <= 0) { w.clapT = 3 + Math.random() * 5; w.av.play('clap', 1.6); }
        } else if (w.pause > 0) {
          w.pause -= dt;
          if (layout.pauseFace && w.mode === 'walk') { const f = layout.pauseFace(w); if (f != null) want = f; }      // 멈춰 섰을 때 볼 곳 (서면: 탑을 올려다본다)
          if (w.pause <= 0) w.av.setMode(null);
        } else if (!w.av.busy()) {
          const dx = w.goal.x - w.x, dz = w.goal.z - w.z, d = Math.hypot(dx, dz);
          if (d < 0.3) {
            if (w.mode === 'go') { w.mode = 'watch'; w.av.setMode(!w.slow && Math.random() < 0.35 ? 'dance' : 'watch'); }
            else {
              w.goal = pick(w);
              const ar = layout.arrive ? layout.arrive(w) : null;
              w.pause = ar ? ar.pause : 1 + Math.random() * 5;
              if (ar && ar.mode) w.av.setMode(ar.mode);
            }
          } else {
            const sp = w.mode === 'go' ? (w.slow ? GO_SLOW : GO_FAST) : w.speed;
            // 몸이 가는 쪽으로 어느 정도 돌아선 뒤에 걷는다
            want = Math.atan2(dx, dz);
            const turned = Math.abs(angDiff(want, w.face)) < 1.1;
            if (turned) {
              w.x += (dx / d) * sp * dt; w.z += (dz / d) * sp * dt;
              if (layout.keep) layout.keep(w);      // 들어가면 안 되는 곳 (서면: 탑 화단은 돌아서 간다)
              moving = true;
            }
          }
        }
        w.face += angDiff(want, w.face) * Math.min(1, dt * (moving ? 7 : 4));
        w.av.group.rotation.y = w.face;
        w.av.group.position.set(w.x, layout.yAt ? layout.yAt(w.x, w.z) : w.y, w.z);
        w.av.update(dt, moving, beatPhase);
        if (w.sh) w.sh.position.set(w.x, (layout.yAt ? layout.yAt(w.x, w.z) : w.y) + 0.04, w.z);
      }
      for (const p of players) { p.av.update(dt, p.moving, beatPhase); if (p.av.sh) { const g = p.av.group.position; p.av.sh.position.set(g.x, g.y + 0.0, g.z); } }      // 버스킹 무대의 연주자는 자리를 비켜 걸을 수 있다 (js/busking.js)
    },
    greet(pos, radius = 8) {
      const out = [];
      for (const w of list) {
        if (!w.hidden && w.waveCd <= 0 && w.mode === 'walk' && Math.hypot(w.x - pos.x, w.z - pos.z) < radius) {
          w.pause = 2.6; w.waveCd = 6;
          w.face = Math.atan2(pos.x - w.x, pos.z - w.z);
          setTimeout(() => w.av.play('wave'), 350 + Math.random() * 300);
          out.push(w);
        }
      }
      return out;
    },
  };
}
