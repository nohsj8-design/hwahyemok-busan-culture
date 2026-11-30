import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 버스킹 무대 (모든 맵 공통).
 * 맵이 고른 공연 자리(stages[i])에서 평소에는 NPC 버스커가 연주한다. 이용자가 다가가 '이 자리에서 연주하기'를 누르면
 *  NPC 가 관객 쪽으로 비켜서고 → 이용자가 그 자리에서 기존 연주 창으로 연주하고 → 관객이 반원으로 모여 반응하고
 *  → 후원함에 가상 코인이 쌓이고 → 연주 창을 닫거나 무대를 떠나면 NPC 가 자리로 돌아온다.
 * 코인은 실제 돈이 아닌 가상 재화이고 이 브라우저에만 저장된다 (save.coins). 꾸미기와 잇는 것은 나중 단계.
 *
 * 쓰는 법 (main.js): const busk = buildBusking(api, M.busk) → stations 에 무대가 들어가고, actions.busk, busk.update(dt)
 */
const NPC_SPEED = 1.4;

function coinBoxTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#2a1d14'; g.fillRect(0, 0, 128, 48);
  g.fillStyle = '#e9c77a'; g.font = '28px "Jua", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('후원함', 64, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBusking(api, indices) {
  const { scene, ui, sfx, save, persist, crowd, music, stages, floorY } = api;
  if (save.coins == null) save.coins = 0;
  const hud = document.getElementById('coins');
  const syncHud = () => { if (hud) { hud.querySelector('b').textContent = save.coins; hud.classList.remove('hidden'); } };
  syncHud();

  const woodM = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.75 });
  const feltM = new THREE.MeshStandardMaterial({ color: 0x6b1f2a, roughness: 1 });
  const coinM = new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 0.6, roughness: 0.35, emissive: 0x3a2a08 });
  const labelM = new THREE.MeshBasicMaterial({ map: coinBoxTex(), toneMapped: true });
  const vTmp = new THREE.Vector3();

  const list = (indices || []).filter((i) => stages[i]).map((i) => {
    const s = stages[i], npc = crowd.players[i];
    const face = npc ? npc.home.face : Math.atan2(-s.x, -s.z);       // 연주자가 보는 쪽 = 관객이 서는 쪽
    const fx = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face);
    /* 후원함: 연주자 앞 오른쪽 바닥의 작은 나무 상자 (안에 코인이 쌓인다) */
    const box = new THREE.Group();
    const gy = (x, z) => (api.groundY ? api.groundY(x, z) : floorY);      // 바닥 높이가 자리마다 다른 맵(모래 비탈 등)
    box.position.set(s.x + fx * 1.25 + rx * 0.9, 0, s.z + fz * 1.25 + rz * 0.9); box.position.y = gy(box.position.x, box.position.z);
    box.rotation.y = face;
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; box.add(o); return o; };
    // 상자 몸통(바닥 + 네 벽)은 한 덩어리로 합쳐 한 번에 그린다
    const parts = [new THREE.BoxGeometry(0.62, 0.05, 0.42).translate(0, 0.025, 0)];
    for (const sx of [-1, 1]) parts.push(new THREE.BoxGeometry(0.04, 0.2, 0.42).translate(sx * 0.29, 0.12, 0));
    for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(0.62, 0.2, 0.04).translate(0, 0.12, sz * 0.19));
    add(mergeGeometries(parts), woodM, 0, 0, 0);
    add(new THREE.BoxGeometry(0.54, 0.02, 0.34), feltM, 0, 0.06, 0);
    const pile = add(new THREE.SphereGeometry(0.22, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), coinM, 0, 0.065, 0);      // 낮은 둥근 코인 더미
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), labelM);
    label.position.set(0, 0.12, 0.215); box.add(label);
    scene.add(box);
    const st = { id: 'busk', index: i, pos: new THREE.Vector3(s.x, floorY, s.z), r: 3.2, label: '버스킹 무대 · 이 자리에서 연주하기' };
    api.stations.push(st);
    const src = music.sources ? music.sources.find((q) => q.id === 'npc' + i) : null;
    const tag = npc ? ui.bubble('버스커 · NPC', () => vTmp.set(npc.x, floorY + 2.25, npc.z), 0, 'tag npc', 24) : null;
    return { i, s, npc, face, box, pile, src, tag, aside: { x: s.x + fx * 3.4 + rx * 2.4, z: s.z + fz * 3.4 + rz * 2.4 } };
  });

  /* 무대 위 사람 밝히기 (맵이 stageLight 를 줄 때만. 서면은 주지 않아 예전 그대로).
   * 점조명 없이: 무대 반지름 안에 선 사람의 재질에 자기 옷·피부 색을 따라 따뜻한 빛을 조금 더한다 (사람마다 재질이 따로라 다른 사람에게 번지지 않는다) */
  const SL = api.stageLight || null;
  const slColor = SL ? new THREE.Color(SL.color ?? 0xffb27a) : null;
  function stageLit(dt) {
    if (!SL) return;
    const people = [...crowd.list, ...crowd.players, api.avatar];
    for (const p of people) {
      const m = p.av ? p.av.material : p.material; if (!m) continue;
      const g = p.av ? p.av.group : p.group, x = g.position.x, z = g.position.z;
      let want = 0;
      for (const s of stages) { const d = Math.hypot(x - s.x, z - s.z); if (d < (SL.r ?? 3.4)) want = Math.max(want, 1 - Math.max(0, d - 1.6) / 2.4); }
      if (!m.userData.slReady) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0, 0, 0); m.userData.slReady = true; m.userData.slK = 0; m.needsUpdate = true; }
      const k = m.userData.slK += (want - m.userData.slK) * Math.min(1, dt * 4);
      m.emissive.copy(slColor).multiplyScalar(k * (SL.k ?? 0.42));
    }
  }

  let cur = null;      // { b, coins, t, next }
  let meTag = null;

  function walkTo(npc, goal, dt) {
    const dx = goal.x - npc.x, dz = goal.z - npc.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { npc.moving = false; return true; }
    const step = Math.min(d, NPC_SPEED * dt);
    npc.x += (dx / d) * step; npc.z += (dz / d) * step;
    npc.face = Math.atan2(dx, dz); npc.moving = true;
    return false;
  }
  function placeNpc(b) {
    const n = b.npc; if (!n) return;
    n.av.group.position.set(n.x, (api.groundY ? api.groundY(n.x, n.z) : floorY) + 0.05, n.z);
    n.av.group.rotation.y = n.face;
    if (n.kb) n.kb.visible = n.state === 'home';
  }

  function start(index) {
    const b = list.find((q) => q.i === index);
    if (!b || cur) return;
    const { S, player, marker, P } = api;
    if (P.role !== 'music') { ui.toast('버스킹 무대는 음악인이 연주하는 자리입니다. 가까이에서 들어 보세요'); return; }
    if (S.sitting) api.standUp();
    api.setLie(false); api.setDance(false);
    player.target = null; marker.visible = false;
    cur = { b, coins: 0, next: 2.5 };
    if (b.npc) { b.npc.state = 'aside'; b.npc.av.setMode(null); }
    if (b.src) b.src.muted = true;
    player.pos.set(b.s.x, floorY, b.s.z);
    player.face = b.face;
    api.cam.yaw = b.face + Math.PI * 0.82;      // 연주자 뒤 조금 옆에서 관객 쪽을 본다
    if (!music.open) api.make();
    meTag = ui.bubble(`나 · ${P.nick || '예비 예술가'}`, api.headPos, 0, 'tag me');
    if (api.nameTag) api.nameTag.remove();
    sfx.open();
    ui.toast('무대에 섰습니다. 연주를 시작하면 사람들이 모이고 후원함에 코인이 쌓입니다');
  }
  function end(note = true) {
    if (!cur) return;
    const { b, coins } = cur;
    cur = null;
    if (b.npc) { b.npc.state = 'back'; b.npc.av.setMode(null); }
    if (b.src) b.src.muted = false;
    if (meTag) { meTag.remove(); meTag = null; }
    api.restoreNameTag();
    if (note) ui.toast(coins ? `버스킹을 마쳤습니다 · 후원 +${coins} 코인 (모두 ${save.coins})` : '버스킹을 마쳤습니다. 연주가 이어지면 후원함에 코인이 쌓입니다', !!coins);
  }

  return {
    list,
    get active() { return cur ? cur.b : null; },
    start, end,
    /** 관객이 반원으로 설 방향 (citizens.setAttraction 의 각도: x = cos, z = sin) */
    audienceFace() { if (!cur) return null; return Math.atan2(Math.cos(cur.b.face), Math.sin(cur.b.face)); },
    update(dt) {
      stageLit(dt);
      const { player } = api;
      if (cur) {
        const b = cur.b;
        // 연주 창을 닫았거나 무대를 떠나면 끝
        if (!music.open || Math.hypot(player.pos.x - b.s.x, player.pos.z - b.s.z) > 4) end();
      }
      if (cur) {
        const aud = crowd.audience().length;
        if (music.performAt() && aud > 0) {
          cur.next -= dt;
          if (cur.next <= 0) {
            cur.next = 2.6 + Math.random() * 2.2;
            const gain = 1 + Math.floor(aud / 3) + (music.level > 0.5 ? 1 : 0);      // 관객이 많고 소리가 클수록 조금 더
            cur.coins += gain; save.coins += gain; persist(); syncHud();
            const bp = cur.b.box.position;
            const at = bp.clone(); at.y += 0.55;      // 후원함 바로 위에서 "+n" 이 떠올랐다 사라진다 (css/world.css 의 coin-rise)
            ui.bubble(`+${gain}`, () => at, 1.3, 'coin');
            sfx.tick();
          }
        }
      }
      for (const b of list) {
        const n = b.npc; if (!n) continue;
        const k = 0.45 + 0.55 * Math.min(1, (cur && cur.b === b ? cur.coins : 0) / 30);      // 이번 연주의 코인만큼 상자 속 더미가 넓고 높아진다
        b.pile.scale.set(k, k * 0.42, k);
        if (n.state === 'aside') {
          if (walkTo(n, b.aside, dt)) { n.face = Math.atan2(b.s.x - n.x, b.s.z - n.z); n.av.setMode('watch'); }
          placeNpc(b);
        } else if (n.state === 'back') {
          if (walkTo(n, n.home, dt)) { n.state = 'home'; n.face = n.home.face; n.x = n.home.x; n.z = n.home.z; n.av.setMode('play'); }
          placeNpc(b);
        }
      }
    },
  };
}
