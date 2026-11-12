import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { TAU, clamp, angDiff, rng, deg } from './util.js?v=2dc94ba0912d';
import { R, ROADS, CHEERS, DAY_LEN, DAY_PHASES, instOf, mediumOf, allText } from './data.js?v=2dc94ba0912d';
import { save, persist } from './store.js?v=2dc94ba0912d';
import { audioInit, audioSet, sfx } from './audio.js?v=2dc94ba0912d';
import { getBillboard } from './feeds.js?v=2dc94ba0912d';
import { buildWorld } from './world.js?v=2dc94ba0912d';
import { buildTower, TOWER_FRONT_YAW } from './tower.js?v=2dc94ba0912d';
import { buildProps } from './props.js?v=2dc94ba0912d';
import { buildTraffic } from './traffic.js?v=2dc94ba0912d';
import { buildBirds } from './birds.js?v=2dc94ba0912d';
import { buildFx } from './fx.js?v=2dc94ba0912d';
import { buildMusic } from './music.js?v=2dc94ba0912d';
import { buildArt } from './art.js?v=2dc94ba0912d';
import { buildLights } from './lights.js?v=2dc94ba0912d';
import { buildXmas } from './xmas.js?v=2dc94ba0912d';
import { buildStreets } from './streets.js?v=2dc94ba0912d';
import { makeAvatar, makeCrowd, lookOf } from './avatar.js?v=2dc94ba0912d';
import * as ui from './ui.js?v=2dc94ba0912d';

const $ = (id) => document.getElementById(id);
// Public build: developer console helpers are intentionally omitted.
const P = save.profile;

/* ---------- 글꼴을 먼저 불러온다 (표지판을 캔버스에 그리기 때문) ---------- */
try {
  await Promise.race([
    Promise.all([document.fonts.load('40px "Jua"', allText()), document.fonts.load('700 20px "Noto Sans KR"', '서면로터리')]),
    new Promise((r) => setTimeout(r, 4000)),
  ]);
} catch (e) { /* 글꼴이 없어도 기본 글꼴로 진행 */ }

/* ---------- 렌더러 ---------- */
const W0 = window.innerWidth || 1280, H0 = window.innerHeight || 720;
const small = Math.min(W0, H0) < 700;
const quality = { shadows: true, shadowSize: small ? 1024 : 2048, bloom: true, pr: Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2) };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(quality.pr);
renderer.setSize(W0, H0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('stage').appendChild(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, W0 / H0, 0.3, 2600);
const rt = new THREE.WebGLRenderTarget(W0 * quality.pr, H0 * quality.pr, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W0, H0), 0.3, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- 세계 ---------- */
const world = buildWorld(scene, quality);
const tower = buildTower(scene);
const props = buildProps(scene, world);
const lights = buildLights(scene);
const xmas = buildXmas(scene);
const streets = buildStreets(scene, world);
world.obstacles.push({ x: 0, z: 0, r: R.towerBlock });
props.stations.push({ id: 'tower', pos: tower.plaquePos, r: 3, label: '탑 표석 읽기 · 소원 빌기' });
const traffic = buildTraffic(scene, props.tramStopA);
const birds = buildBirds(scene, []);
const fx = buildFx(scene, null);
const crowd = makeCrowd(scene, rng(5), props.stages, world.obstacles);
getBillboard().then((items) => { world.news = items; }).catch(() => {});

const avatar = makeAvatar(lookOf(P));
scene.add(avatar.group);
const outFace = () => Math.atan2(player.pos.x, player.pos.z);
const player = { pos: props.spawn.clone(), face: 0, target: null, moving: false, stuck: 0, stepT: 0 };
player.face = outFace();
avatar.group.position.copy(player.pos);

const marker = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, depthWrite: false }));
marker.visible = false;
scene.add(marker);
const fill = new THREE.PointLight(0xfff0e0, 0, 16, 1.4);
scene.add(fill);

/* ---------- 걸을 수 있는 곳: 광장 + 둘레 찻길 + 길 건너 인도 + 다섯 갈래 거리 ---------- */
const RING_OUT = 80.5;                         // 둘레 인도 바깥 끝 (그 너머는 건물)
const STREET = { from: 70, to: 212, half: 18.4 };   // 갈래 길 (찻길 12.5 + 인도)
const ROAD_DIR = ROADS.map((r) => ({ c: Math.cos(deg(r.a)), s: Math.sin(deg(r.a)) }));
function streetOf(x, z) {
  for (const d of ROAD_DIR) {
    const al = x * d.c + z * d.s, lt = -x * d.s + z * d.c;
    if (al > STREET.from && al < STREET.to && Math.abs(lt) < STREET.half) return { al, lt };
  }
  return null;
}
function walkable(x, z) { return Math.hypot(x, z) <= RING_OUT || !!streetOf(x, z); }
/** 발밑 높이: 광장 단, 찻길, 인도가 서로 다르다 */
function groundY(x, z) {
  const r = Math.hypot(x, z);
  if (r < R.plaza) return R.y;
  const st = r > 82 ? streetOf(x, z) : null;
  if (st) return Math.abs(st.lt) > 12.6 ? 0.29 : 0.15;
  if (r < R.roadOut) return 0.02;
  return 0.14;
}

const S = { started: false, riding: false, car: null, photo: null, time: 0, dancing: false, lying: false, cheerT: 3, timeOverride: null, lap: { start: null, acc: 0, last: null, lit: 0, out: 0 } };
save.wishes.forEach((w, i) => fx.addWish(null, i));
tower.setFlame(Math.min(3, save.laps));

const music = buildMusic(scene, props.stages, {
  speaker: streets.speaker,
  onInstrument: (id) => { P.inst = id; persist(); applyProfile(); },
  playerPos: () => player.pos,
  toast: (m) => ui.toast(m),
  onHit: () => avatar.strum(),
  onPlace: (rec) => { sfx.stamp(); ui.toast('연주를 이 자리에 남겼습니다. 떠나도 계속 울립니다', true); fx.sparkle(new THREE.Vector3(rec.x, R.y + 1, rec.z)); },
});
const art = buildArt(scene, props, world, {
  playerPos: () => player.pos,
  playerFace: () => player.face,
  toast: (m) => ui.toast(m),
  onArt: () => { sfx.stamp(); ui.toast('종이를 내려놓았습니다. 건물 전광판에도 걸립니다', true); refreshBag(); },
  onPick: (it) => { sfx.open(); ui.toast(`종이를 주웠습니다 · ${it.title || '무제'} (${it.by})`); refreshBag(); },
  onHang: () => { sfx.stamp(); ui.toast('벽에 걸었습니다', true); refreshBag(); },
});
function refreshBag() { $('bagBadge').textContent = art.bagCount(); $('bagBadge').style.display = art.bagCount() ? '' : 'none'; }
function applyProfile() {
  avatar.apply(lookOf(P));
  music.setInstrument(P.inst);
  const isMusic = P.role === 'music';
  $('makeIcon').textContent = isMusic ? instOf(P.inst).icon : mediumOf(P.medium).icon;
  $('makeLabel').textContent = isMusic ? '연주' : '그리기';
  $('bMake').classList.toggle('art', !isMusic);
  world.ticker = isMusic ? `${P.nick || '익명의 연주자'} · ${instOf(P.inst).name}` : `${P.nick || '익명의 작가'} · ${mediumOf(P.medium).name}`;
}
applyProfile();
refreshBag();

/* ---------- 시간: 24분에 한 바퀴, 모두가 같은 시각 ---------- */
const FADE = 45;   // 다음 시간대로 넘어가는 데 걸리는 초
function dayState() {
  let t = (Date.now() / 1000) % DAY_LEN;
  for (let i = 0; i < DAY_PHASES.length; i++) {
    const ph = DAY_PHASES[i];
    if (t < ph.sec) return { ph, next: DAY_PHASES[(i + 1) % DAY_PHASES.length], left: ph.sec - t, k: clamp((t - (ph.sec - FADE)) / FADE, 0, 1) };
    t -= ph.sec;
  }
  return { ph: DAY_PHASES[0], next: DAY_PHASES[1], left: 0, k: 0 };
}
let clockT = 0;
/** 빛 축제의 밝기: 노을 동안 하나둘 켜지고, 밤에 모두 켜지고, 새벽 동안 하나둘 꺼지고, 낮엔 꺼진다 */
function festivalLevel(d) {
  const p = 1 - d.left / d.ph.sec;            // 지금 시간대의 진행도 0~1
  if (d.ph.id === 'night') return 1;
  if (d.ph.id === 'sunset') return 0.08 + 0.72 * p;
  if (d.ph.id === 'dawn') return 0.85 * (1 - p);
  return 0;
}
const FEST = { night: 1, sunset: 0.6, dawn: 0.35, day: 0 };
S.fest = 0;
function timeUpdate(dt, instant = false) {
  // 이 광장은 늘 밤이다. 빛 축제가 꺼지지 않는다 (새벽·낮·노을은 없앴다)
  if (!S.timeOverride) { world.setTime('night', instant); S.fest = 1; if (clockT <= 0) { clockT = 1e9; $('clock').textContent = '빛 축제의 밤'; } return; }
  if (S.timeOverride) { world.setTime(S.timeOverride, instant); S.fest = FEST[S.timeOverride]; return; }
  const d = dayState();
  world.setMix(d.ph.id, d.next.id, d.k, instant);
  S.fest = festivalLevel(d);
  clockT -= dt;
  if (clockT <= 0 || instant) {
    clockT = 1;
    const m = Math.floor(d.left / 60), s = Math.floor(d.left % 60);
    $('clock').textContent = `${d.ph.name} · ${d.next.name}까지 ${m ? m + '분 ' : ''}${s}초`;
  }
}
timeUpdate(0, true);

/* ---------- 카메라 ---------- */
const CAM0 = { pitch: 0.08, dist: 11.5 };
const cam = { yaw: Math.atan2(props.spawn.x, props.spawn.z), carOff: 0, ...CAM0, pos: new THREE.Vector3(props.spawn.x * 1.3, 3, props.spawn.z * 1.3), look: props.spawn.clone().setY(1.5), savedPitch: null };
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
function cameraUpdate(dt) {
  let dist = cam.dist, pitch = cam.pitch, kPos = 6, kLook = 9;
  if (!S.started) {
    if ($('loading') && !$('loading').classList.contains('out')) {
      const distance=window.innerWidth<700?47:43;
      cam.pos.set(Math.sin(TOWER_FRONT_YAW)*distance,14.5,Math.cos(TOWER_FRONT_YAW)*distance);
      cam.look.set(0,11.5,0);camera.position.copy(cam.pos);camera.lookAt(cam.look);return;
    }
    // 입장 화면: 내 아바타를 가까이에서, 탑을 배경으로
    const o = vC.set(player.pos.x, 0, player.pos.z).normalize();
    const wide = window.innerWidth > 760;
    const sway = Math.sin(S.time * 0.35) * 0.5;
    const gd = wide ? 5.4 : 6.6;
    vB.set(player.pos.x + o.x * gd + o.z * sway, R.y + (wide ? 1.9 : 2.2), player.pos.z + o.z * gd - o.x * sway);
    vA.set(player.pos.x - o.z * (wide ? 1.55 : 0), R.y + (wide ? 1.35 : -1.7), player.pos.z + o.x * (wide ? 1.55 : 0));
    cam.pos.lerp(vB, 1 - Math.exp(-dt * 3));
    cam.look.lerp(vA, 1 - Math.exp(-dt * 4));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    return;
  }
  if (S.photo) {
    cam.pos.lerp(props.photo.cam, 1 - Math.exp(-dt * 5));
    cam.look.lerp(vA.set(0, 11.5, 0), 1 - Math.exp(-dt * 5));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    return;
  }
  if (S.car) {                            // 차를 중심으로 끌어서 둘러본다 (차 방향을 기준으로)
    const v = S.car, back = (v.kind === 'bus' ? 1.45 : 1) * cam.dist;
    const yaw = v.h + Math.PI + cam.carOff, pc = clamp(cam.pitch, -0.5, 1.2);
    const cp = Math.cos(pc), up = Math.max(1.2, v.roof + 1.4 + Math.sin(pc) * back);
    vB.set(v.x + Math.sin(yaw) * cp * back, up, v.z + Math.cos(yaw) * cp * back);
    vA.set(v.x, v.roof + 0.8 + (pc < 0 ? -pc * 9 : 0), v.z);
    cam.pos.lerp(vB, 1 - Math.exp(-dt * 3.5));
    cam.look.lerp(vA, 1 - Math.exp(-dt * 6));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    return;
  }
  if (S.riding) {
    traffic.tram.seat(vA); vA.y = 4;
    const a = traffic.tram.midAngle() + 0.33;
    vB.set(Math.cos(a) * 61, 13, Math.sin(a) * 61);
    cam.pos.lerp(vB, 1 - Math.exp(-dt * 3));
    cam.look.lerp(vA.lerp(vC.set(0, 9, 0), 0.25), 1 - Math.exp(-dt * 6));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    return;
  }
  vA.copy(player.pos); vA.y += (S.lying ? 1.4 : 3.4) + avatar.state.jumpY * 0.5;
  if (music.open) vA.y -= 1.2;
  // 고개를 드는 각도: 카메라가 바닥에 닿으면 더 내려가지 않고, 남은 각도만큼 시선을 위로 든다
  const floorPitch = Math.asin(clamp((R.y + 0.5 - vA.y) / dist, -1, 1));
  const eff = Math.max(pitch, floorPitch), extra = eff - pitch;
  const cp = Math.cos(eff);
  vB.set(vA.x + Math.sin(cam.yaw) * cp * dist, vA.y + Math.sin(eff) * dist, vA.z + Math.cos(cam.yaw) * cp * dist);
  const rr = Math.hypot(vB.x, vB.z);
  // 카메라가 건물 속으로 들어가지 않게: 둘레 인도나 거리 안쪽에 머문다
  if (rr > RING_OUT + 4 && !streetOf(vB.x, vB.z)) { const k = (RING_OUT + 4) / rr; if (!streetOf(vA.x, vA.z)) { vB.x *= k; vB.z *= k; } else { vB.lerp(vA, 0.5); } }
  if (rr > 48.5 && rr < R.roadOut + 1) vB.y = Math.max(vB.y, 6.5);
  if (extra > 0) vA.y += Math.tan(Math.min(extra, 1.35)) * dist;
  cam.pos.lerp(vB, 1 - Math.exp(-dt * kPos));
  cam.look.lerp(vA, 1 - Math.exp(-dt * kLook));
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
}

/* ---------- 입력 ---------- */
const keys = {};
const pointers = new Map();
let drag = null, pinch = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R.y);

dom.addEventListener('pointerdown', (e) => {
  dom.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (drag) drag.moved = true; }
});
dom.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0) cam.dist = clamp(cam.dist * (pinch / d), 4, 48);
    pinch = d;
    return;
  }
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.moved = true;
  if (drag.moved && S.started) {
    if (S.car) cam.carOff -= dx * 0.0055; else cam.yaw -= dx * 0.0055;
    cam.pitch = clamp(cam.pitch + dy * 0.0045, -1.3, 1.3);   // 위로 끌면 올려다본다
  }
});
function pointerEnd(e) {
  if (!pointers.delete(e.pointerId)) return;
  if (drag && drag.id === e.pointerId) {
    if (!drag.moved && S.started && !S.riding && !S.photo && !ui.panelOpen()) clickMove(e.clientX, e.clientY);
    drag = null;
  }
  if (pointers.size < 2) pinch = 0;
}
dom.addEventListener('pointerup', pointerEnd);
dom.addEventListener('pointercancel', pointerEnd);
dom.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 4, 48); }, { passive: false });
dom.addEventListener('contextmenu', (e) => e.preventDefault());

function clickMove(cx, cy) {
  const r = dom.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.ray.intersectPlane(groundPlane, vC);
  if (!hit) return;
  const d = Math.hypot(hit.x, hit.z);
  if (d > 240) return;
  if (!walkable(hit.x, hit.z)) {                 // 건물 쪽을 누르면 그 앞 인도까지
    if (d > RING_OUT) { hit.x *= RING_OUT / d; hit.z *= RING_OUT / d; }
    if (!walkable(hit.x, hit.z)) return;
  }
  player.target = new THREE.Vector3(hit.x, 0, hit.z);
  player.stuck = 0;
  marker.position.set(hit.x, groundY(hit.x, hit.z) + 0.06, hit.z);
  marker.visible = true;
  sfx.tick();
}

const KEYMAP = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === 'Escape') { if (ui.panelOpen()) ui.closePanel(); else if (music.open) music.close(); return; }
  if (!S.started || ui.panelOpen()) return;
  if (music.keyDown(e)) { e.preventDefault(); return; }
  const k = KEYMAP[e.code];
  if (k) { keys[k] = true; e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'Enter') ui.fireAction();
  if (e.code === 'KeyM' && P.role === 'music') make();
  if (e.code === 'KeyP' && P.role === 'art') make();
  if (e.code === 'KeyB') art.openBag();
  if (e.code === 'Digit1') emote('bow');
  if (e.code === 'Digit2') emote('lie');
  if (e.code === 'Digit3' || e.code === 'Space') { emote('jump'); e.preventDefault(); }
  if (e.code === 'Digit4') emote('dance');
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = true;
});
window.addEventListener('keyup', (e) => { music.keyUp(e); const k = KEYMAP[e.code]; if (k) keys[k] = false; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ---------- 걷기 ---------- */
const SPEED = 6;
/* 달리기 기운: 4초쯤 달리면 바닥나고, 쉬면 6초쯤에 다 찬다. 바닥나면 반 이상 찰 때까지 못 달린다 */
const run = { stamina: 1, ok: true, idle: 0 };
function runUpdate(dt) {
  if (S.running && player.moving) { run.stamina -= dt * 0.25; run.idle = 0; }
  else { run.idle += dt; if (run.idle > 0.8) run.stamina += dt * 0.17; }
  run.stamina = clamp(run.stamina, 0, 1);
  if (run.stamina <= 0.01 && run.ok) { run.ok = false; S.runBtn = false; ui.toast('숨이 찹니다. 잠시 걸으며 쉬세요'); }
  if (!run.ok && run.stamina >= 0.5) run.ok = true;
  const bar = $('stamina');
  bar.classList.toggle('hidden', run.stamina > 0.995 && !S.running);
  bar.firstElementChild.style.width = (run.stamina * 100).toFixed(0) + '%';
  bar.classList.toggle('tired', !run.ok);
  $('runBtn').classList.toggle('on', !!S.runBtn);
}
function playerUpdate(dt) {
  if (S.riding) { traffic.tram.seat(player.pos); avatar.group.visible = false; return; }
  if (S.car) { player.pos.set(S.car.x, S.car.roof - 1.75, S.car.z); player.moving = false; return; }
  avatar.group.visible = true;
  if (!S.started) {                       // 입장 화면에서는 카메라를 보고 천천히 몸을 돌린다
    player.face = outFace() + Math.sin(S.time * 0.6) * 0.45;
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.face;
    player.moving = false;
    return;
  }
  let vx = 0, vz = 0;
  if (!S.photo && !ui.panelOpen()) {
    const f = (keys.f ? 1 : 0) - (keys.b ? 1 : 0), s = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    if (f || s) {
      player.target = null; marker.visible = false;
      const fxv = -Math.sin(cam.yaw), fzv = -Math.cos(cam.yaw);
      vx = fxv * f - fzv * s; vz = fzv * f + fxv * s;
      const l = Math.hypot(vx, vz); vx /= l; vz /= l;
    } else if (player.target) {
      const dx = player.target.x - player.pos.x, dz = player.target.z - player.pos.z, l = Math.hypot(dx, dz);
      if (l < 0.25) { player.target = null; marker.visible = false; } else { vx = dx / l; vz = dz / l; }
    }
  }
  const moving = (vx || vz) && avatar.state.emote !== 'bow';
  if (moving) {
    if (S.dancing) setDance(false);
    if (S.lying) setLie(false);
    const ox = player.pos.x, oz = player.pos.z;
    // 달리기: Shift 를 누르거나 ‘달리기’ 버튼을 켜면 빨라지고, 숨이 차면 잠시 쉬어야 한다
    const wantRun = (keys.run || S.runBtn) && run.ok;
    S.running = wantRun;
    const sp = SPEED * (wantRun ? 1.85 : 1);
    const nx = ox + vx * sp * dt, nz = oz + vz * sp * dt;
    // 걸을 수 없는 곳이면 벽을 따라 미끄러진다
    if (walkable(nx, nz)) { player.pos.x = nx; player.pos.z = nz; }
    else if (walkable(nx, oz)) player.pos.x = nx;
    else if (walkable(ox, nz)) player.pos.z = nz;
    for (const o of world.obstacles) {
      const ex = player.pos.x - o.x, ez = player.pos.z - o.z, ed = Math.hypot(ex, ez), min = o.r + 0.36;
      if (ed < min) { const k = min / Math.max(ed, 1e-4); player.pos.x = o.x + ex * k; player.pos.z = o.z + ez * k; }
    }
    const prog = Math.hypot(player.pos.x - ox, player.pos.z - oz);
    if (player.target) { player.stuck = prog < SPEED * dt * 0.2 ? player.stuck + dt : 0; if (player.stuck > 0.9) { player.target = null; marker.visible = false; } }
    player.face += angDiff(Math.atan2(vx, vz), player.face) * Math.min(1, dt * 12);
    player.stepT += dt;
    if (player.stepT > 0.3) { player.stepT = 0; sfx.step(); }
  }
  player.moving = !!moving;
  const gy = groundY(player.pos.x, player.pos.z);
  player.pos.y += (gy - player.pos.y) * Math.min(1, dt * 14);
  avatar.group.position.copy(player.pos);
  avatar.group.rotation.y = player.face;
  if (marker.visible) marker.rotation.y += dt * 2.5;
}
const vHead = new THREE.Vector3();
const headPos = () => vHead.set(player.pos.x, player.pos.y + (S.lying ? 0.9 : P.age === 'child' ? 1.6 : 2.05) + avatar.state.jumpY, player.pos.z);

/* ---------- 탑돌이 ---------- */
function lapUpdate(dt) {
  const L = S.lap;
  const r = Math.hypot(player.pos.x, player.pos.z);
  const inBand = !S.riding && !S.photo && r > R.lapIn && r < R.lapOut;
  if (!inBand) {
    L.last = null; L.out += dt;
    if (L.out > 10 && L.start !== null) { L.start = null; L.acc = 0; L.lit = 0; tower.setProgress(0, 0); }
    ui.setLap(0, null, false);
    return;
  }
  L.out = 0;
  const a = Math.atan2(player.pos.z, player.pos.x);
  if (L.start === null) { L.start = a; L.acc = 0; }
  if (L.last !== null) L.acc += angDiff(a, L.last);
  L.last = a;
  const lit = tower.setProgress(L.start, L.acc);
  if (lit > L.lit && lit <= 12) {
    sfx.chime(lit - 1);
    const idx = tower.lanterns.findIndex((x) => Math.abs(angDiff(x.a, a)) < TAU / 24 + 0.01);
    if (idx >= 0) fx.sparkle(vA.copy(tower.lanternPos(idx)));
  }
  L.lit = lit;
  if (Math.abs(L.acc) >= TAU - 0.03) {
    save.laps++; persist();
    L.start = a; L.acc = 0; L.lit = 0;
    tower.flash(); tower.setFlame(Math.min(3, save.laps));
    sfx.lap();
    fx.burst(vA.set(0, 25, 0), { n: 70, speed: 9, life: 1.7, size: 0.6, color: [2.4, 1.7, 0.5] });
    ui.toast(`탑돌이 ${save.laps}바퀴`, true);
    if (save.laps % 3 === 0) setTimeout(() => { fx.show(10); if (save.laps === 3) ui.toast('횃불이 활활 타오릅니다', false, 3500); }, 900);
  }
  const left = Math.max(0, 3 - save.laps);
  ui.setLap(lit, left > 0 ? `탑돌이 · 횃불까지 ${left}바퀴` : `탑돌이 ${save.laps}바퀴째`, true);
}

/* ---------- 몸짓 ---------- */
function setDance(v) { S.dancing = v; $('danceBtn').classList.toggle('on', v); }
function setLie(v) {
  if (S.lying === v) return;
  S.lying = v;
  $('lieBtn').classList.toggle('on', v);
  if (v) { cam.savedPitch = cam.pitch; cam.pitch = -0.85; }       // 누우면 하늘을 올려다본다
  else if (cam.savedPitch != null) { cam.pitch = cam.savedPitch; cam.savedPitch = null; }
}
function emote(name) {
  if (!S.started || S.riding || S.photo || S.car) return;
  if (name === 'dance') { setLie(false); setDance(!S.dancing); if (S.dancing) { player.target = null; marker.visible = false; ui.toast('박자에 맞춰 춥니다. 걸으면 멈춥니다'); } return; }
  if (name === 'lie') {
    setDance(false);
    if (music.open) music.close();
    setLie(!S.lying);
    if (S.lying) { player.target = null; marker.visible = false; ui.toast('드러누웠습니다. 걸으면 일어납니다'); }
    return;
  }
  if (avatar.busy() || S.lying) return;
  avatar.play(name);
  if (name === 'jump') sfx.jump();
  if (name === 'bow') crowd.greet(player.pos).forEach((w) => setTimeout(() => ui.bubble('👋', () => new THREE.Vector3(w.x, R.y + 2.2, w.z), 1.8), 500));
}
document.querySelectorAll('.emo[data-e]').forEach((b) => b.addEventListener('click', () => emote(b.dataset.e)));
$('runBtn').onclick = () => { if (!run.ok) { ui.toast('숨이 찹니다. 조금만 쉬었다가 달릴 수 있습니다'); return; } S.runBtn = !S.runBtn; if (S.runBtn) ui.toast('달리기를 켰습니다. 숨이 차면 저절로 걷습니다 (Shift 를 누르고 걸어도 달립니다)'); };

/* ---------- 만들기: 음악인은 악기, 미술인은 화실 ---------- */
function make() {
  if (S.car) return;
  if (!S.started || S.riding || S.photo || S.car) return;
  setLie(false);
  if (P.role === 'music') {
    if (music.open) { music.close(); return; }
    ui.closePanel();
    player.target = null; marker.visible = false;
    setDance(false);
    music.openDock();
    sfx.open();
  } else {
    sfx.open();
    art.openStudio();
  }
}
$('bMake').onclick = make;
$('bBag').onclick = () => { if (!S.started) return; if (music.open) music.close(); sfx.open(); art.openBag(); };

/* ---------- 장소별 행동 ---------- */
const actions = {
  story() { sfx.open(); ui.openPanel('이 광장 이야기', ui.storyPanel()); },
  tower() {
    sfx.open();
    ui.openPanel('부산탑', [
      ui.el('p', { text: '높이 23m. 옆에 선 사람 키의 열세 배쯤 됩니다. 네 다리가 아치를 이루고, 그 위로 두 장의 판이 솟습니다. 1968년까지는 이 아치 아래로 전차가 다녔습니다.' }),
      ui.el('p', { text: '화면을 위로 끌면 꼭대기까지 올려다볼 수 있습니다. 둘레를 한 바퀴 돌 때마다 등불이 하나씩 켜지고, 세 바퀴를 채우면 횃불이 타오릅니다.' }),
      ui.el('p', { class: 'muted', text: `지금까지 ${save.laps}바퀴 돌았습니다. 실제 역사는 서면역 출구 옆 이야기판에 있습니다.` }),
      ui.el('p', { text: '소원 한 줄을 남기면 작은 불빛이 되어 탑 둘레를 돕니다.' }),
      ui.noteEditor({
        list: save.wishes, placeholder: '소원 한 줄 (24자)', button: '빌기', hint: '이 기기에만 저장됩니다. 이름이나 연락처는 쓰지 마세요.',
        onAdd: () => { fx.addWish(player.pos.clone().setY(1.8), save.wishes.length - 1); sfx.wish(); },
      }),
    ]);
  },
  wall(st) {
    if (music.open) music.close();
    sfx.open();
    if (art.bagCount()) art.openBag(st.index);
    else ui.toast('작품집이 비어 있습니다. 광장의 종이를 줍거나 그려서 가져오세요');
  },
  poster() { if (music.open) music.close(); sfx.open(); art.openPoster(); },
  photo() { startPhoto(); },
  tram() {
    const t = traffic.tram;
    if (!t.near(player.pos)) { ui.toast('전차가 가까이 오면 탈 수 있습니다. 선로 곁에 서 있으면 전차가 멈춰 줍니다'); return; }
    if (music.open) music.close();
    setLie(false); setDance(false);
    t.board();
    S.riding = true;
    player.target = null; marker.visible = false;
    sfx.ding();
    ui.toast('전차에 탔습니다. 광장 둘레를 돕니다. 내리고 싶을 때 내리기를 누르세요');
  },
};
traffic.tram.onArrive = () => { ui.toast('전차 타는 곳입니다. 잠시 섰다가 다시 출발합니다'); };
function leaveTram() {
  const a = traffic.tram.midAngle();
  traffic.tram.leave();
  S.riding = false;
  player.pos.set(Math.cos(a) * (R.walk - 0.6), R.y, Math.sin(a) * (R.walk - 0.6));   // 광장 쪽으로 내린다
  player.face = Math.atan2(-player.pos.x, -player.pos.z);
  avatar.group.visible = true;
  sfx.ding();
}
traffic.tram.onDing = () => { if (S.started && Math.hypot(player.pos.x - props.tramStand.x, player.pos.z - props.tramStand.z) < 40) sfx.ding(); };
birds.onCry = () => { if (S.started && Math.random() < 0.5) sfx.gull(); };
fx.onPop = () => sfx.pop();

/* ---------- 지나가는 차 타기: 얼굴만 지붕 위로 나온다 ---------- */
const vW = new THREE.Vector3();
function boardCar(v) {
  if (music.open) music.close();
  setLie(false); setDance(false);
  player.target = null; marker.visible = false;
  S.car = v; v.ridden = true; cam.carOff = 0; cam.pitch = 0.3;
  v.g.add(avatar.group);
  avatar.group.position.set(0, 0, v.seatZ);
  avatar.group.rotation.set(0, 0, 0);
  avatar.update(0, false, 0);
  v.g.updateMatrixWorld(true);
  // 머리 가운데가 지붕 위 0.3m 에 오도록 키를 맞춘다 (어린이·어른 모두)
  const headY = avatar.head.getWorldPosition(vW).y - v.g.position.y;
  avatar.group.position.y = v.roof + 0.3 - headY;
  sfx.honk();
  ui.toast((v.kind === 'bus' ? '버스' : v.kind === 'taxi' ? '택시' : '차') + '에 탔습니다. 로터리를 계속 돕니다. 화면을 끌어 둘러보고, ‘내리기’로 내립니다');
}
function leaveCar(note) {
  const v = S.car;
  if (!v) return;
  traffic.releaseCar(v);
  S.car = null;
  scene.add(avatar.group);
  avatar.group.position.set(0, 0, 0);
  // 차 옆의 걸을 수 있는 자리에 내린다
  const rx = Math.cos(v.h), rz = -Math.sin(v.h);
  let spot = null;
  for (const o of [4, -4, 7, -7, 11, -11, 15, -15]) {
    const x = v.x + rx * o, z = v.z + rz * o;
    if (walkable(x, z) && !world.obstacles.some((ob) => Math.hypot(ob.x - x, ob.z - z) < ob.r + 0.5)) { spot = { x, z }; break; }
  }
  if (!spot) { const r = Math.hypot(v.x, v.z), k = Math.min(1, 46 / r); spot = { x: v.x * k, z: v.z * k }; }
  player.pos.set(spot.x, groundY(spot.x, spot.z), spot.z);
  player.face = v.h;
  cam.yaw = v.h + Math.PI; cam.pitch = CAM0.pitch;
  ui.toast(note || '내렸습니다');
}
traffic.onRideEnd = (v) => { if (S.car === v) leaveCar('거리 끝에 닿아 내렸습니다. 걸어서 광장으로 돌아갈 수 있습니다'); };

function stationUpdate() {
  if (S.car) { ui.setAction('내리기', () => leaveCar()); return; }
  if (S.riding) { ui.setAction('전차에서 내리기', () => leaveTram()); return; }
  if (!S.started || S.photo || music.open) { ui.setAction(null); return; }
  if (traffic.tram.near(player.pos)) { ui.setAction('전차 타기', () => actions.tram()); return; }
  // 찻길에 서 있으면 가까운 차를 탈 수 있다
  const pr = Math.hypot(player.pos.x, player.pos.z);
  if (pr > R.plaza - 0.5) {
    const v = traffic.nearest(player.pos);
    if (v) { ui.setAction(v.kind === 'bus' ? '버스 타기' : v.kind === 'taxi' ? '택시 타기' : '차 타기', () => boardCar(v)); return; }
  }
  // 발밑의 종이가 먼저
  const paper = art.nearPaper(player.pos);
  if (paper) { ui.setAction(`종이 줍기 · ${paper.title || '무제'}`, () => art.pickUp(paper)); return; }
  let best = null, bd = 1e9;
  for (const s of props.stations) {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    if (d < s.r && d < bd) { best = s; bd = d; }
  }
  if (!best) { ui.setAction(null); return; }
  let label = best.label;
  if (best.id === 'tram') label = '전차 타는 곳 · 전차가 오면 탈 수 있습니다';
  if (best.id === 'wall') label = '자유 벽에 종이 걸기';
  ui.setAction(label, () => actions[best.id](best));
}

/* ---------- 공연과 관객 ---------- */
function showUpdate(dt) {
  const at = music.performAt();
  crowd.setAttraction(S.started && at ? at : null);
  S.cheerT -= dt;
  if (S.cheerT <= 0) {
    S.cheerT = 3.5 + Math.random() * 4;
    const aud = crowd.audience();
    if (aud.length) {
      const w = aud[Math.floor(Math.random() * aud.length)];
      ui.bubble(CHEERS[Math.floor(Math.random() * CHEERS.length)], () => new THREE.Vector3(w.x, R.y + 2.25, w.z), 2.2);
    }
  }
  avatar.setMode(S.lying ? 'lie' : music.open ? 'play' : S.dancing ? 'dance' : ui.panelOpen() && ui.panelTitle() === '화실' ? 'paint' : null);
}

/* ---------- 사진 ---------- */
function renderFrame() {
  bloom.strength = world.cur.bloom;
  renderer.toneMappingExposure = world.cur.exp;
  if (quality.bloom) composer.render(); else renderer.render(scene, camera);
}
const today = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
function shoot(title) {
  renderFrame();
  const url = ui.composePhoto(dom, '탑 밑에서 보자', `${today()} · 서면 로터리 광장${P.nick ? ' · ' + P.nick : ''}`);
  ui.flash(); sfx.shutter();
  setTimeout(() => ui.openPanel(title, ui.imagePanel(url, `seomyeon-plaza-${today()}.jpg`, '사진은 서버로 보내지 않습니다. 저장을 누르면 이 기기에만 내려받습니다.')), 350);
}
function startPhoto() {
  if (S.photo) return;
  if (music.open) music.close();
  setDance(false); setLie(false);
  S.photo = { t: 0, n: 3, done: false };
  player.target = null; marker.visible = false;
  player.pos.x = props.photo.stand.x; player.pos.z = props.photo.stand.z;
  player.face = Math.atan2(props.photo.cam.x - player.pos.x, props.photo.cam.z - player.pos.z);
  ui.setAction(null);
  ui.countdown(3); sfx.tick();
}
function photoUpdate(dt) {
  const Ph = S.photo;
  if (!Ph || Ph.done) return;
  Ph.t += dt;
  const n = 3 - Math.floor(Ph.t / 0.85);
  if (n !== Ph.n && n > 0) { Ph.n = n; ui.countdown(n); sfx.tick(); }
  if (Ph.t > 2.2 && !avatar.busy()) avatar.play('wave', 2.2);
  if (Ph.t >= 2.75) {
    Ph.done = true;
    ui.countdown(null);
    shoot('기념사진');
    setTimeout(() => { S.photo = null; }, 700);
  }
}

/* ---------- 위쪽 메뉴 ---------- */
function setBig(v) { save.big = v; document.body.classList.toggle('big', v); $('tBig').classList.toggle('on', v); persist(); }
setBig(!!save.big);
$('tBig').onclick = () => { setBig(!save.big); sfx.tick(); };
function setSound(v) { save.sound = v; $('soundIcon').textContent = v ? '🔊' : '🔇'; audioSet(v); persist(); }
$('soundIcon').textContent = save.sound ? '🔊' : '🔇';
$('tSound').onclick = () => { setSound(!save.sound); sfx.tick(); };
function syncBgm() { $('tBgm').classList.toggle('on', save.bgm !== false); $('bgmIcon').textContent = save.bgm !== false ? '🎶' : '🔕'; }
syncBgm();
$('tBgm').onclick = () => { music.setBgm(save.bgm === false); syncBgm(); sfx.tick(); ui.toast(save.bgm ? '배경음을 켰습니다' : '배경음을 껐습니다. 악기 소리는 그대로 납니다'); };
$('tHelp').onclick = () => { sfx.open(); ui.openPanel('도움말', ui.helpPanel(P.role)); };
$('tPhoto').onclick = () => { if (!S.photo) shoot('지금 이 장면'); };
$('tMe').onclick = () => {
  if (S.riding || S.photo || S.car) { ui.toast('타고 있을 때는 바꿀 수 없습니다. 먼저 내려 주세요'); return; }
  sfx.open();
  ui.confirmBox('캐릭터 재설정', '캐릭터를 변경하시겠습니까? 처음 화면으로 돌아가 역할, 악기 또는 재료, 모습을 다시 고릅니다. 광장에 남긴 연주와 그림은 그대로 남습니다.', '변경하기', () => openGate(0));
};

/* ---------- 입장 ---------- */
let nameTag = null;
function openGate(start) {
  if (music.open) music.close();
  ui.closePanel();
  setDance(false); setLie(false);
  S.started = false;
  player.target = null; marker.visible = false;
  ui.setAction(null);
  ui.showGate({
    start,
    onLook: () => { applyProfile(); persist(); },
    onBig: setBig,
    onEnter: () => {
      applyProfile(); persist();
      S.started = true;
      audioInit(save.sound);
      sfx.open();
      player.face = Math.atan2(-player.pos.x, -player.pos.z);
      cam.yaw = Math.atan2(player.pos.x, player.pos.z); cam.pitch = CAM0.pitch; cam.dist = CAM0.dist;
      if (nameTag) nameTag.remove();
      nameTag = P.nick ? ui.bubble(P.nick, headPos, 0, 'tag') : null;
      const what = P.role === 'music' ? `${instOf(P.inst).name}을(를) 들고` : `${mediumOf(P.medium).name} 도구를 챙겨`;
      setTimeout(() => ui.toast(`${what} 광장에 올라왔습니다. 저 앞이 부산탑입니다`), 700);
      setTimeout(() => ui.toast(P.role === 'music' ? '오른쪽 아래 ‘연주’로 악기를 꺼내세요' : '오른쪽 아래 ‘그리기’로 화실을 여세요. 광장의 종이는 주울 수 있습니다'), 4400);
    },
  });
}
openGate();

/* ---------- 루프 ---------- */
function tick(dt) {
  S.time += dt;
  timeUpdate(dt);
  playerUpdate(dt);
  music.update(dt, player.pos);
  showUpdate(dt);
  avatar.update(dt, player.moving, music.phase);
  if (S.started) lapUpdate(dt);
  photoUpdate(dt);
  stationUpdate();
  world.update(dt, music);
  lights.update(dt, S.fest, music.level);
  xmas.update(dt, S.fest, music.level);
  runUpdate(dt);
  streets.speaker.ring.emissiveIntensity = 0.3 + music.bedLevel * 2.2 + world.cur.night * 0.5;
  tower.update(dt, music.level);
  traffic.update(dt, S.started && !S.riding && !S.car ? player.pos : null);
  birds.update(dt);
  fx.update(dt);
  crowd.update(dt, music.phase);
  cameraUpdate(dt);
  // 밤에도 내 아바타가 보이도록 카메라 쪽에서 약하게 비춘다
  fill.position.set(cam.pos.x, cam.pos.y + 0.6, cam.pos.z);
  fill.intensity = (S.started ? 7 : 20) * world.cur.night;
  ui.updateBubbles(camera);
}

const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0, downgrades = 0;
function frame() {
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.05);
  tick(dt);
  renderFrame();
  if (S.started && downgrades < 3) {      // 느린 기기에서는 효과를 줄인다 (갱신이 멈춘 구간은 세지 않는다)
    if (raw > 0.2) { fpsAcc = 0; fpsN = 0; } else { fpsAcc += raw; fpsN++; }
    if (fpsN >= 90) {
      if (fpsAcc / fpsN > 1 / 26) {
        downgrades++;
        // 빛 번짐(블룸)은 이 광장의 얼굴이라 끝까지 끄지 않는다. 느리면 해상도와 그림자부터 줄인다
        if (downgrades === 1) { renderer.setPixelRatio(1); composer.setPixelRatio(1); }
        else if (downgrades === 2) { renderer.setPixelRatio(0.75); composer.setPixelRatio(0.75); }
        else { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
      }
      fpsAcc = 0; fpsN = 0;
    }
  }
  requestAnimationFrame(frame);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.fov = w < h ? 72 : 58;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
window.addEventListener('resize', resize);
resize();

tick(0.016);
renderFrame();
const entry = $('loading');
entry.classList.add('is-ready');
entry.querySelector('.ld-sub').textContent = '광장이 준비되었습니다. 나만의 캐릭터로 들어가세요.';
const entryStart = $('entry-start');
entryStart.disabled = false; entryStart.textContent = '광장으로 들어가기 →';
entryStart.onclick = () => { entry.classList.add('out'); setTimeout(() => {entry.remove();document.querySelector('#gate button, #gate input')?.focus();},700); };
entryStart.focus();
requestAnimationFrame(frame);
