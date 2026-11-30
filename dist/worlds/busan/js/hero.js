import * as THREE from 'three';
import { makePerson, makeKeyboard, SIZE, BONE } from './people.js';
import { INSTRUMENTS, MEDIA } from './data.js';

/**
 * 주인공(접속한 사람 본인)을 시민과 같은 3D 캐릭터로 그린다.
 * js/avatar.js 의 makeAvatar 와 쓰는 법이 같아서 main.js 에서 바꿔 끼우기만 하면 된다
 * (group, head, state.jumpY, state.emote, apply, play, setMode, strum, busy, update).
 * 예전 도형 아바타는 avatar.js 에 그대로 남아 있다.
 */

/** 저장된 설정에서 주인공 모습을 만든다. char: 캐릭터 '01'~'07', outfit: 옷차림 0~2 */
export function heroLook(p) {
  const gear = p.role === 'music' ? (INSTRUMENTS.find((i) => i.id === p.inst) || INSTRUMENTS[0]).gear : (MEDIA.find((m) => m.id === p.medium) || MEDIA[2]).gear;
  return { type: p.char || '06', variant: p.outfit || 0, gear };
}

const Y = new THREE.Vector3(0, 1, 0);
const wood = new THREE.MeshStandardMaterial({ color: 0xc98a4a, roughness: 0.6 });
const metal = new THREE.MeshStandardMaterial({ color: 0xe6dfc8, roughness: 0.45, metalness: 0.15 });      // 밤에도 보이게 밝은 색, 금속 느낌은 약하게
const part = (parent, geo, material, y = 0) => { const m = new THREE.Mesh(geo, material); m.position.y = y; m.castShadow = true; parent.add(m); return m; };

/** 손에 쥐는 것: 팔이 뻗은 방향으로 손바닥에서 이어진다. k: 0 왼손, 1 오른손 */
function held(p, k, build) {
  const A = p.type.A, sh = A.J[k ? BONE.ARM_R : BONE.ARM_L], tip = A.side.tip[k];
  const g = new THREE.Group(), arm = tip.clone().sub(sh);
  g.position.copy(arm).multiplyScalar(0.14);                 // 손뼈(팔의 0.8 지점)에서 손바닥까지
  g.quaternion.setFromUnitVectors(Y, arm.clone().normalize());
  g.scale.setScalar(p.unit);
  build(g);
  p.bones[k ? BONE.HAND_R : BONE.HAND_L].add(g);
  return g;
}

export function makeHero(look) {
  const group = new THREE.Group();
  const state = { jumpY: 0, emote: null };
  const standIn = new THREE.Object3D();      // 모델을 읽는 동안 머리 자리를 대신한다
  standIn.position.y = 1.85;
  group.add(standIn);
  let person = null, cur = {}, mode = null, playOnly = [];

  const kb = makeKeyboard();                 // 건반 연주자는 연주할 때만 앞에 건반을 세운다
  kb.scale.setScalar(SIZE);
  kb.position.z = 0.46 * SIZE;
  kb.visible = false;
  group.add(kb);

  function gearUp(p, gear) {
    playOnly = [];
    if (gear === 'stick') for (const k of [0, 1]) held(p, k, (g) => part(g, new THREE.CylinderGeometry(0.011, 0.014, 0.4, 6), wood, 0.17));
    if (gear === 'brush') held(p, 1, (g) => { part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), wood, 0.12); part(g, new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2bd4ff, roughness: 0.5 }), 0.28); });
    if (gear === 'spray') held(p, 1, (g) => { part(g, new THREE.CylinderGeometry(0.033, 0.033, 0.19, 12), new THREE.MeshStandardMaterial({ color: 0xff5fa8, roughness: 0.4, metalness: 0.3 }), 0.07); part(g, new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8), metal, 0.18); });
    if (gear === 'wind') {                    // 관악기: 연주할 때만 입 앞에서 앞 아래로 뻗는다
      const A = p.type.A, J = A.J[BONE.HEAD], hd = A.head, g = new THREE.Group();
      g.position.set(hd.x - J.x, hd.noseY - 0.035 * A.H - J.y, hd.noseZ - J.z);
      g.rotation.x = 2.2;
      g.scale.setScalar(p.unit);
      part(g, new THREE.CylinderGeometry(0.016, 0.026, 0.56, 12), metal, 0.29);
      g.visible = false;
      p.bones[BONE.HEAD].add(g);
      playOnly.push(g);
    }
  }
  function build(L) {
    if (person) { group.remove(person.group); if (person.material) person.material.dispose(); }
    const p = makePerson({ type: L.type, variant: L.variant, gear: L.gear, hero: true, strideK: 1.7 });
    p.track = group.position;
    p.setMode(mode);
    p.onReady = () => gearUp(p, L.gear);
    group.add(p.group);
    person = p;
  }

  const api = {
    group, state, look: {},
    head: { getWorldPosition: (v) => (person && person.bones ? person.bones[BONE.HEAD] : standIn).getWorldPosition(v) },
    /** 모습을 바꾼다 (입장 화면에서 고를 때마다 불린다). 달라진 것이 있을 때만 다시 만든다 */
    apply(L) {
      if (L.type !== cur.type || L.variant !== cur.variant || L.gear !== cur.gear) { cur = { ...L }; build(cur); }
      api.look = cur;
    },
    play(name, dur) { person.play(name, dur); },
    /** 'play'(연주) | 'dance'(춤) | 'paint'(그리기) | 'lie'(눕기) | null */
    setMode(m) { mode = m; person.setMode(m); },
    strum() { person.strum(); },
    busy() { return person.busy(); },
    get material() { return person ? person.material : null; },      // 무대 보조광(js/busking.js)이 쓴다
    seatH: null,      // 앉을 자리 높이(m, 선 자리 기준). 'sit' 자세에서 쓴다 (null 이면 0.45)
    update(dt, moving, beatPhase = 0) {
      person.seatH = api.seatH;
      person.update(dt, moving, beatPhase);
      state.jumpY = person.state.jumpY || 0;
      state.emote = person.state.emote;
      const playing = mode === 'play' && !moving;
      kb.visible = playing && cur.gear === 'keys';
      for (const g of playOnly) g.visible = playing;
    },
  };
  api.apply(look);
  return api;
}
