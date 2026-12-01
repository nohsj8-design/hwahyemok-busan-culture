import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

/*
 * 공용 엔진. 렌더러·후처리, 성능 단계, 대기 화면, 주인공·시민, 연주, 그림, UI, 소리, 저장, 버스킹, 이동 지점.
 * 맵(지형·상징물·시간대·배치)은 js/maps/<이름>/ 이 맡는다. 엔진은 맵 목록(js/maps/index.js)만 알고 맵 속은 모른다.
 * 어떤 맵을 열지는 주소의 ?map= 으로 고른다 (없으면 서면). 맵 사이 이동은 주소를 바꿔 새로 연다 (js/portal.js).
 */
import { angDiff, rng } from './util.js';
import { CHEERS, instOf, mediumOf, allText } from './data.js';
import { save, persist } from './store.js';
import { PLACE } from './place.js';
import { audioInit, audioSet, sfx } from './audio.js';
import { buildFx } from './fx.js';
import { buildMusic } from './music.js';
import { buildArt } from './art.js';
import { makeHero, heroLook } from './hero.js';   // 주인공도 3D 캐릭터 (예전 도형 아바타는 avatar.js 의 makeAvatar 에 그대로 남아 있다)
import { makeCrowd } from './citizens.js';      // 시민은 3D 캐릭터 (예전 도형 시민은 avatar.js 의 makeCrowd 에 그대로 남아 있다)
import { setViewer } from './people.js';
import { READY_ON, waitReady } from './ready.js';
import { QUALITY, rememberLight } from './quality.js';
import { buildPortals, travel, ARRIVE } from './portal.js';
import { buildTaxiRide } from './taxi.js';
import { buildSit } from './sit.js';
import { buildChat } from './chat.js';
import { buildVisitors } from './visitors.js';
import { inZone } from './hangout.js';
import { buildBusking } from './busking.js';
import { MAPS, pickMap, mapName } from './maps/index.js';
import * as ui from './ui.js';
import { applyUiV2 } from './ui2.js';      // 화면 단추 2판 (기본, ?ui=v1 이면 예전)
applyUiV2();

const $ = (id) => document.getElementById(id);
const QS = new URLSearchParams(location.search);
const DEBUG = QS.has('debug');      // 개발용 확인 도구는 js/devtools.js (공개본 검사: main.js 에 디버그 전역을 두지 않는다)
const P = save.profile;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- 맵 고르기 ---------- */
const MAP_ID = pickMap();
const MAPDEF = (await MAPS[MAP_ID].load()).default;
const FROM = QS.get('from');                  // 다른 맵에서 이동해 왔으면 그 맵 이름 (그 맵 쪽 이동 지점 앞에서 시작한다)
const ARRIVING = !!(FROM && save.entered);    // 이동해 왔고 캐릭터가 이미 있으면 캐릭터 고르기를 건너뛴다
PLACE.y = MAPDEF.floorY || 0;
const FLOOR_Y = PLACE.y;
// 맵 이름·대기 화면 글 (서면은 index.html 에 적힌 그대로)
if (MAPDEF.brand) { const b = document.querySelector('#brand b'); if (b) b.textContent = MAPDEF.brand; }
if (MAPDEF.copy) Object.assign(ui.COPY, MAPDEF.copy);      // 캐릭터 고르기·도움말·사진 도장 문구 (없으면 서면 글)
const ENTRY = MAPDEF.entry || null;      // 첫 대기 화면 문구 (없으면 index.html 에 적힌 서면 글 그대로)
if (ENTRY && !ARRIVING) {
  const set = (sel, t) => { const n = document.querySelector(sel); if (n && t != null) n.textContent = t; };
  set('#loading .entry-brand', ENTRY.brand); set('#loading .entry-era', ENTRY.era); set('#loading .entry-caption', ENTRY.caption); set('#loading .ld-sub', ENTRY.loading);
  const lines = (t) => t.split('\n').flatMap((s, i) => (i ? [document.createElement('br'), s] : [s]));      // 줄바꿈은 <br> 로
  const h = $('entry-title'); if (h && ENTRY.title) h.replaceChildren(...lines(ENTRY.title));
  const note = document.querySelector('#loading .entry-note'); if (note && ENTRY.note) note.replaceChildren(...lines(ENTRY.note));
  const marks = document.querySelectorAll('#loading .entry-marks img'); if (marks[1]) { if (ENTRY.emblem) marks[1].src = ENTRY.emblem; else marks[1].remove(); }
}
{ const note = document.querySelector('#loading .entry-note'); if (note) note.append(document.createElement('br'), '광장의 방문자 몇 명은 둘러보기를 돕는 예시 인물입니다.'); }      // R13: 예시 방문자 안내 (정직하게)
if (ARRIVING) {      // 이동해 오는 길: 대기 화면을 '이동 중' 모습으로 (시작 단추 없이 준비되면 바로 들어간다)
  const ld = $('loading');
  if (ld) { ld.classList.add('travel'); const h = $('entry-title'); if (h) h.textContent = mapName(MAP_ID); const s = ld.querySelector('.ld-sub'); if (s) s.textContent = `${mapName(MAP_ID)}(으)로 이동하는 중…`; }
}

/* ---------- 글꼴을 먼저 불러온다 (표지판을 캔버스에 그리기 때문) ---------- */
try {
  await Promise.race([
    Promise.all([document.fonts.load('40px "Jua"', allText(MAPDEF.text || '')), document.fonts.load('700 20px "Noto Sans KR"', '서면로터리')]),
    new Promise((r) => setTimeout(r, 4000)),
  ]);
} catch (e) { /* 글꼴이 없어도 기본 글꼴로 진행 */ }

/* ---------- 렌더러 ---------- */
const W0 = window.innerWidth || 1280, H0 = window.innerHeight || 720;
const small = Math.min(W0, H0) < 700;
// 성능이 낮은 기기는 가벼운 단계로 연다 (js/quality.js). 그림자·화면 배율·계단 현상 줄이기를 낮춘다
const quality = { shadows: true, shadowSize: Math.min(small ? 1024 : 2048, QUALITY.shadow), bloom: true, pr: Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2, QUALITY.prMax) };

// 가벼운 단계에서는 그리는 점의 수를 1280×720 정도로 묶는다 (저사양에서 큰 화면은 화면 크기가 가장 큰 부담이었다)
const prBase = quality.pr;
let prCut = 1;      // 느려서 더 줄인 배율 (아래 frame 에서 줄인다)
// 아무리 느려도 화면의 70% 아래로는 내리지 않는다 (예전엔 49%까지 내려가 맵 전체와 표지판 글자가 흐렸다)
const prFor = (w, h) => { const base = QUALITY.light ? Math.min(prBase, Math.sqrt(1382400 / (w * h))) : prBase; return Math.max(base * prCut, Math.min(base, 0.7)); };
quality.pr = prFor(W0, H0);
/* 선명하게 키우기: 가벼운 단계는 장면을 낮은 배율로 그리되, 화면(캔버스)은 실제 크기로 두고 마지막 단계에서 윤곽을 되살리며 키운다.
 * 예전엔 작은 캔버스를 브라우저가 그냥 늘려서 흐렸다. ?sharp=off 로 끄고 ?sharp=on 으로 높은 단계에서도 켠다 */
const SHARP_Q = QS.get('sharp');
const SHARP = SHARP_Q === 'on' || (SHARP_Q !== 'off' && QUALITY.light);
const outPr = (pr) => (SHARP ? Math.max(pr, Math.min(window.devicePixelRatio || 1, 1)) : pr);      // 캔버스의 배율
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(outPr(quality.pr));
renderer.setSize(W0, H0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('stage').appendChild(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, W0 / H0, 0.3, 2600);
const rt = new THREE.WebGLRenderTarget(W0 * quality.pr, H0 * quality.pr, { type: THREE.HalfFloatType, samples: QUALITY.msaa });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W0, H0), 0.3, 0.55, 1.0);
composer.addPass(bloom);
/* 가벼운 안티앨리어싱(FXAA): 계단 현상과 자글거림을 줄인다. 가벼운 단계에서 켜고, ?aa=off 로 끄고 ?aa=on 으로 어디서나 켠다.
 * 색 보정(톤 매핑·sRGB, 원래 OutputPass)을 같은 단계에서 함께 해서 화면 전체 그리기를 한 번 줄였다 (저사양에서 단계 하나가 2~4ms).
 * ?aa=classic 이면 예전처럼 OutputPass + three.js FXAA 두 단계로 그린다 (비교용) */
const AA = QS.get('aa');
const AA_ON = AA === 'on' || AA === 'classic' || (AA !== 'off' && QUALITY.light);
let fxaa = null;
if (AA_ON && AA !== 'classic') {
  fxaa = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, toneMappingExposure: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 resolution; varying vec2 vUv;
      #include <tonemapping_pars_fragment>
      vec3 tm(vec3 c) { return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb; }
      vec3 S(vec2 o) { return tm(texture2D(tDiffuse, vUv + o * resolution).rgb); }
      void main() {
        const vec3 L = vec3(0.299, 0.587, 0.114);
        vec3 rgbM = S(vec2(0.0)), rgbNW = S(vec2(-1.0, -1.0)), rgbNE = S(vec2(1.0, -1.0)), rgbSW = S(vec2(-1.0, 1.0)), rgbSE = S(vec2(1.0, 1.0));
        float lM = dot(rgbM, L), lNW = dot(rgbNW, L), lNE = dot(rgbNE, L), lSW = dot(rgbSW, L), lSE = dot(rgbSE, L);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin < max(0.0312, lMax * 0.125)) { gl_FragColor = vec4(rgbM, 1.0); return; }      // 경계가 아닌 곳은 그대로 (대부분의 화면)
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * resolution;
        vec3 A = 0.5 * (tm(texture2D(tDiffuse, vUv - dir / 6.0).rgb) + tm(texture2D(tDiffuse, vUv + dir / 6.0).rgb));
        vec3 B = A * 0.5 + 0.25 * (tm(texture2D(tDiffuse, vUv - dir * 0.5).rgb) + tm(texture2D(tDiffuse, vUv + dir * 0.5).rgb));
        float lB = dot(B, L);
        gl_FragColor = vec4((lB < lMin || lB > lMax) ? A : B, 1.0);
      }`,
  });
  fxaa.material.toneMapped = false;      // 톤 매핑은 셰이더 안에서 직접 한다 (three 가 한 번 더 넣지 않게)
  composer.addPass(fxaa);
} else {
  composer.addPass(new OutputPass());
  if (AA_ON) { fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa); }
}

/* ---------- 맵을 세운다 ----------
 * api: 맵 모듈이 엔진의 것(장면, 주인공, UI…)을 쓰는 창구. 아래에서 만들어지는 대로 채운다 (맵은 쓸 때 꺼내 쓴다) */
const S = { started: false, riding: false, car: null, photo: null, time: 0, dancing: false, lying: false, cheerT: 3, timeOverride: null, fest: 0 };
const api = { THREE, scene, renderer, composer, camera, quality, DEBUG, ui, sfx, save, persist, P, S, floorY: FLOOR_Y, mapId: MAP_ID };
const M = MAPDEF.build(api);
for (const k of ['obstacles', 'stations', 'stages', 'benches', 'walls', 'columns', 'portals', 'busk']) if (!M[k]) M[k] = [];
M.actions = M.actions || {};
const env = M.env;      // env.cur: { bloom, exp, night }
const fx = buildFx(scene, null);
const crowd = makeCrowd(scene, rng(MAPDEF.crowdSeed ?? 5), M.stages, M.obstacles, MAPDEF.crowd);
Object.assign(api, { fx, crowd, stations: M.stations, stages: M.stages });
if (M.decorate) M.decorate();
/* 마지막 단계: 낮은 배율 그림을 실제 화면 크기로 키우며 대비에 맞춰 윤곽을 세운다 (AMD FSR 의 샤프닝(RCAS)·CAS 와 같은 원리).
 * 주변 다섯 점의 밝기 폭을 보고 세기를 정해서, 이미 또렷한 곳은 덜 세우고 번진 곳만 세운다 (하얀 테두리·번쩍임이 적다) */
const sharpen = SHARP ? new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uSharp: { value: 0.85 }, uVig: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uSharp; uniform float uVig; varying vec2 vUv;
    void main(){
      vec4 cc = texture2D(tDiffuse, vUv); vec3 c = cc.rgb;
      vec3 a = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      vec3 b = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
      vec3 d = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
      vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e)));
      vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
      vec3 w = -amp / mix(8.0, 4.5, uSharp);
      vec3 col = clamp((c + (a + b + d + e) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
      col *= 1.0 - uVig * smoothstep(0.36, 0.86, length((vUv - 0.5) * vec2(1.0, 0.88)));      // 화면 가장자리 (mood.js 의 단계를 여기서 함께)
      gl_FragColor = vec4(col, cc.a);
    }`,
}) : null;
if (sharpen) {
  composer.addPass(sharpen);
  if (M.vignette) { M.vignette.enabled = false; sharpen.material.uniforms.uVig.value = 0.3; }
}

const avatar = makeHero(heroLook(P));
scene.add(avatar.group);
const spawn0 = M.spawn.clone();
/* 이동 지점은 맵마다 하나 (M.portal). 다른 맵에서 왔으면 그 앞에서 시작한다 */
if (!M.portal && M.portals.length) M.portal = M.portals[0];      // 예전 모양(목록)도 받아 준다
let arriveFace = null;
if (FROM && M.portal) {
  const p = M.portal, f = p.face != null ? p.face : Math.atan2(p.pos.x, p.pos.z);
  spawn0.set(p.pos.x + Math.sin(f) * ARRIVE, FLOOR_Y, p.pos.z + Math.cos(f) * ARRIVE); arriveFace = f;
  if (p.arrive) { spawn0.set(p.arrive.x, FLOOR_Y, p.arrive.z); if (p.arrive.face != null) arriveFace = p.arrive.face; }      // 맵이 도착 자리를 따로 정하면 (광안리: 택시에서 내려 물가로) 그곳에서 시작
}
/* R14: 사이트에서 그 자리로 바로 (?spot=). 맵이 M.spots 에 자리를 준다. 모르는 이름이면 기본 자리 (오류 없이) */
const SPOT_ID = QS.get('spot');
const SPOT = SPOT_ID && M.spots && Object.prototype.hasOwnProperty.call(M.spots, SPOT_ID) ? M.spots[SPOT_ID] : null;
const SPOT_DIRECT = !!(SPOT && save.entered && !ARRIVING);      // 캐릭터가 이미 있으면 입장 화면의 시작 단추 한 번으로 그 자리에
if (SPOT) spawn0.set(SPOT.x, SPOT.y ?? FLOOR_Y, SPOT.z);
const outFace = () => (M.outFace ? M.outFace(player.pos) : (arriveFace ?? M.spawnFace ?? 0));
const player = { pos: spawn0.clone(), face: 0, target: null, moving: false, stuck: 0, stepT: 0 };
player.face = outFace();
avatar.group.position.copy(player.pos);

const marker = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, depthWrite: false }));
marker.visible = false;
scene.add(marker);
const fill = new THREE.PointLight(0xfff0e0, 0, 16, 1.4);
scene.add(fill);
Object.assign(api, { avatar, player, marker });

/* ---------- 걸을 수 있는 곳과 발밑 높이는 맵이 정한다 ---------- */
const walkable = (x, z) => M.walkable(x, z);
const groundY = (x, z) => M.groundY(x, z);
api.groundY = groundY;

if (M.afterHero) M.afterHero();

const music = buildMusic(scene, M.stages, {
  mapId: MAP_ID,
  markerDisc: M.markerDisc,
  onInstrument: (id) => { P.inst = id; persist(); applyProfile(); },
  playerPos: () => player.pos,
  toast: (m) => ui.toast(m),
  onHit: () => avatar.strum(),
  onPlace: (rec) => { sfx.stamp(); ui.toast('연주를 이 자리에 남겼습니다. 떠나도 계속 울립니다', true); fx.sparkle(new THREE.Vector3(rec.x, FLOOR_Y + 1, rec.z)); },
});
const art = buildArt(scene, { walls: M.walls, columns: M.columns }, M.world || {}, {
  mapId: MAP_ID,
  clampDrop: M.clampDrop,
  playerPos: () => player.pos,
  playerFace: () => player.face,
  toast: (m) => ui.toast(m),
  onArt: () => { sfx.stamp(); ui.toast('종이를 내려놓았습니다. 건물 전광판에도 걸립니다', true); refreshBag(); },
  onPick: (it) => { sfx.open(); ui.toast(`종이를 주웠습니다 · ${it.title || '무제'} (${it.by})`); refreshBag(); },
  onHang: () => { sfx.stamp(); ui.toast('벽에 걸었습니다', true); refreshBag(); },
  onArtroom: () => { sfx.stamp(); ui.toast('서면 예술방에 걸었습니다. 오른쪽 벽 액자에 걸립니다', true); refreshBag(); if (M.refreshArtroom) M.refreshArtroom(); },      // R14
});
Object.assign(api, { music, art });
function refreshBag() { $('bagBadge').textContent = art.bagCount(); $('bagBadge').style.display = art.bagCount() ? '' : 'none'; }
function applyProfile() {
  P.inst = instOf(P.inst).id; P.medium = mediumOf(P.medium).id;      // 목록에서 빠진 예전 악기·재료는 통기타·붓으로
  avatar.apply(heroLook(P));
  crowd.hideLike(P.char || '06', P.outfit || 0);      // 주인공과 똑같은 시민은 숨긴다
  music.setInstrument(P.inst);
  const isMusic = P.role === 'music';
  $('makeIcon').textContent = isMusic ? instOf(P.inst).icon : mediumOf(P.medium).icon;
  $('makeLabel').textContent = isMusic ? '연주' : '그리기';
  $('bMake').classList.toggle('art', !isMusic);
  if (M.setTicker) M.setTicker(isMusic ? `${P.nick || '익명의 연주자'} · ${instOf(P.inst).name}` : `${P.nick || '익명의 작가'} · ${mediumOf(P.medium).name}`);
}
applyProfile();
refreshBag();

/* ---------- 시간대: 맵마다 고정 ---------- */
function timeUpdate(dt, instant = false) { if (M.timeUpdate) M.timeUpdate(dt, instant); }
timeUpdate(0, true);

/* ---------- 카메라 ---------- */
const CAM0 = { pitch: 0.08, dist: 6.2 };    // 사람 눈높이에 맞춘 거리. 도형 아바타 때는 11.5 였다
const LOOK_UP = 2.25;                       // 카메라가 바라보는 높이 (발에서부터). 머리 바로 위다. 키 큰 도형 아바타 때는 3.4 라 사람들이 내려다보여 작아 보였다
const cam = { yaw: Math.atan2(spawn0.x, spawn0.z), carOff: 0, ...CAM0, pos: new THREE.Vector3(spawn0.x * 1.3, 3, spawn0.z * 1.3), look: spawn0.clone().setY(1.5), savedPitch: null };
const camArrive = () => {      // 이동해 왔을 때: 보통은 이동 지점을 등지고 앞을 보고, 맵이 'front' 면 앞쪽에서 주인공과 뒤의 상징물을 함께 비춘다
  if (arriveFace == null) return;
  const v = M.portal.arriveView;
  if (v === 'front') { cam.yaw = arriveFace; cam.pitch = M.portal.arrivePitch ?? -0.12; cam.dist = M.portal.arriveDist ?? 11; }
  else { cam.yaw = arriveFace + Math.PI; cam.pitch = M.portal.arrivePitch ?? CAM0.pitch; cam.dist = M.portal.arriveDist ?? CAM0.dist; }      // 맵이 거리·각도를 주면 그대로
};
camArrive();
Object.assign(api, { cam, CAM0 });
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vDir = new THREE.Vector3();
function cameraUpdate(dt) {
  let dist = cam.dist, pitch = cam.pitch, kPos = 6, kLook = 9;
  if (!S.started) {
    // 사이트 입장 화면(#loading)이 덮고 있는 동안: 실제로 그려지는 맵을 멀리서 비춘다 (어디를 비출지는 맵이 정한다)
    if ($('loading') && !$('loading').classList.contains('out') && M.introCam) { M.introCam(cam, camera); return; }
    // 입장 화면: 내 아바타를 가까이에서
    const o = vC.set(player.pos.x, 0, player.pos.z);
    if (o.lengthSq() < 1e-6) o.set(Math.sin(player.face), 0, Math.cos(player.face)); else o.normalize();
    const wide = window.innerWidth > 760;
    const sway = Math.sin(S.time * 0.35) * 0.5;
    const gd = wide ? 5.4 : 6.6;
    vB.set(player.pos.x + o.x * gd + o.z * sway, FLOOR_Y + (wide ? 1.9 : 2.2), player.pos.z + o.z * gd - o.x * sway);
    vA.set(player.pos.x - o.z * (wide ? 1.55 : 0), FLOOR_Y + (wide ? 1.35 : -1.7), player.pos.z + o.x * (wide ? 1.55 : 0));
    cam.pos.lerp(vB, 1 - Math.exp(-dt * 3));
    cam.look.lerp(vA, 1 - Math.exp(-dt * 4));
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    return;
  }
  if (S.photo) {
    if (M.photoCam) M.photoCam(cam, camera, dt);
    return;
  }
  if (M.cameraOverride && M.cameraOverride(dt, cam, camera)) return;      // 탈것 (서면: 차 지붕, 전차)
  vA.copy(player.pos); vA.y += (S.lying ? 1.2 : LOOK_UP) + avatar.state.jumpY * 0.5;
  if (music.open) vA.y -= 0.45;
  // 고개를 드는 각도: 카메라가 바닥에 닿으면 더 내려가지 않고, 남은 각도만큼 시선을 위로 든다
  const floorPitch = Math.asin(clamp((FLOOR_Y + 0.5 - vA.y) / dist, -1, 1));
  const eff = Math.max(pitch, floorPitch), extra = eff - pitch;
  const cp = Math.cos(eff);
  vB.set(vA.x + Math.sin(cam.yaw) * cp * dist, vA.y + Math.sin(eff) * dist, vA.z + Math.cos(cam.yaw) * cp * dist);
  if (M.camClamp) M.camClamp(vA, vB);      // 카메라가 건물 속으로 들어가지 않게 (맵이 정한다)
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
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR_Y);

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
  if (!M.clickTarget(hit)) return;      // 걸어갈 수 있는 곳으로 맞춘다 (맵이 정한다)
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
  if (!S.started || S.taxi || ui.panelOpen()) return;
  if (music.keyDown(e)) { e.preventDefault(); return; }
  const k = KEYMAP[e.code];
  if (k) { keys[k] = true; e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'Enter') ui.fireAction();
  if (e.code === 'KeyM' && P.role === 'music') make();
  if (e.code === 'KeyP' && P.role === 'art') make();
  if (e.code === 'KeyB') art.openBag();
  if (e.code === 'KeyC') toggleSit();
  if (e.code === 'KeyT') { chat.show(); e.preventDefault(); }
  if (e.code === 'Digit1') emote('bow');
  if (e.code === 'Digit2') emote('lie');
  if (e.code === 'Digit3' || e.code === 'Space') { emote('jump'); e.preventDefault(); }
  if (e.code === 'Digit4') emote('dance');
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = true;
});
window.addEventListener('keyup', (e) => { music.keyUp(e); const k = KEYMAP[e.code]; if (k) keys[k] = false; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
api.keys = keys;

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
  if (taxiRide && taxiRide.playerOverride(dt)) return;      // 택시에 타러 가는 중
  if (M.playerOverride && M.playerOverride(dt)) return;      // 탈것 (서면: 전차, 차 지붕)
  avatar.group.visible = true;
  if (S.sitting) {      // 벤치에 앉아 있다: 걸으려고 하면(방향키·땅 누르기) 일어난다
    if (keys.f || keys.b || keys.l || keys.r || player.target) standUp();
    else { avatar.group.position.copy(player.pos); avatar.group.rotation.y = player.face; player.moving = false; return; }
  }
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
    for (const o of M.obstacles) {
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
api.headPos = headPos;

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
  if (S.sitting && (name === 'lie' || name === 'dance' || name === 'jump')) standUp();      // 앉은 채 인사는 그대로, 눕기·춤·점프는 일어나서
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
  if (name === 'bow') crowd.greet(player.pos).forEach((w) => setTimeout(() => ui.bubble('👋', () => new THREE.Vector3(w.x, FLOOR_Y + 2.55, w.z), 1.8), 500));
}
document.querySelectorAll('.emo[data-e]').forEach((b) => b.addEventListener('click', () => emote(b.dataset.e)));
$('runBtn').onclick = () => { if (!run.ok) { ui.toast('숨이 찹니다. 조금만 쉬었다가 달릴 수 있습니다'); return; } S.runBtn = !S.runBtn; if (S.runBtn) ui.toast('달리기를 켰습니다. 숨이 차면 저절로 걷습니다 (Shift 를 누르고 걸어도 달립니다)'); };
Object.assign(api, { setLie, setDance });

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
api.make = make;

/* ---------- 장소별 행동 (공통 + 맵이 더한 것) ---------- */
const actions = {
  story() { if (M.story) { sfx.open(); ui.openPanel('이 광장 이야기', ui.storyPanel(M.story)); } },
  wall(st) {
    if (music.open) music.close();
    sfx.open();
    if (art.bagCount()) art.openBag(st.index);
    else ui.toast('작품집이 비어 있습니다. 광장의 종이를 줍거나 그려서 가져오세요');
  },
  poster() { if (music.open) music.close(); sfx.open(); art.openPoster(); },
  photo() { startPhoto(); },
  ...M.actions,
};
fx.onPop = () => sfx.pop();

/* ---------- 앉기 (R13: 어디서나. C 키·"앉기" 단추. 벤치는 E 로도) ---------- */
const BENCH_SEAT = 0.45;      // 벤치 앉는 면 높이(m). js/models.js 가 벤치를 3D 모델(landmarks/05, 길이 2.2m)로 바꿔 세운다
for (const g of M.benches || []) {
  const front = new THREE.Vector3(0, 0, 0.95).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
  M.stations.push({ id: 'bench', pos: front.setY(FLOOR_Y), r: 1.5, label: '벤치에 앉기', g });
}
const sitter = buildSit({ M, groundY, stages: M.stages });
let visitors = null;      // 예시 방문자 (아래 '대화와 예시 방문자')
actions.bench = (st) => sitOn(st.g);
function sitOn(g) {      // 벤치 바로 앞에서 E: 그 벤치에 앉는다
  const ry = g.rotation.y;
  sitDown({ kind: 'bench', mode: 'sit', x: g.position.x - Math.sin(ry) * 0.08, z: g.position.z - Math.cos(ry) * 0.08, y: groundY(g.position.x, g.position.z), face: ry, seatH: BENCH_SEAT });
}
function sitDown(seat) {
  if (music.open) music.close();
  setLie(false); setDance(false);
  player.target = null; marker.visible = false;
  S.sitting = { ...seat, from: player.pos.clone() };
  player.pos.set(seat.x, seat.y, seat.z);
  player.face = seat.face;
  avatar.seatH = seat.seatH;
  $('sitBtn').classList.add('on');
  if (visitors) visitors.onSit(player.pos);
}
function toggleSit() {
  if (!S.started || S.taxi || S.car || S.riding || S.photo) return;
  if (S.sitting) { standUp(); return; }
  const seat = sitter.find(player.pos, player.face);
  if (seat.no) { ui.toast(seat.no); return; }
  sitDown(seat);
}
function standUp() {
  const s = S.sitting;
  if (!s) return;
  S.sitting = null; avatar.seatH = null;
  $('sitBtn').classList.remove('on');
  const back = s.kind === 'floor' ? player.pos : s.from;      // 바닥이면 그 자리에서, 벤치·턱·끝이면 앉기 전 자리로
  player.pos.set(back.x, groundY(back.x, back.z), back.z);
}
api.standUp = standUp;
$('sitBtn').onclick = () => { sfx.tick(); toggleSit(); };

/* ---------- 대화와 예시 방문자 (R13: 이 브라우저 안에서만) ---------- */
const zoneOf = (p) => { for (const H of M.hangouts || []) if (inZone(H.zone, p.x, p.z, p.y)) return H.id; return null; };
api.zoneOf = zoneOf;
const chat = buildChat({ ui, player, zoneOf, myName: () => P.nick || '나', headPos: () => avatar.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.55, 0)), onSend: (t) => { if (visitors) visitors.reply(t); } });      // 말풍선은 앉아도 머리 위
visitors = buildVisitors({ scene, M, groundY, ui, chat, player, light: QUALITY.light });

/* ---------- 이동 지점과 버스킹 무대 (모든 맵 공통) ---------- */
const portals = buildPortals(scene, M.portal ? [M.portal] : [], { groundY });
const taxiRide = M.portal ? buildTaxiRide({ scene, taxi: M.portal.taxi, groundY, player, avatar, cars: M.taxiCars }) : null;      // R12: 택시가 와서 태워 간다 (맵이 길을 주면)
api.stageLight = M.stageLight || null;
const busk = buildBusking(api, M.busk);
actions.busk = (st) => busk.start(st.index);
/** 이동 지점: 갈 수 있는 맵 목록(지금 맵 빼고, 맵 목록에 등록된 순서대로). 시험 맵은 ?debug 일 때만 */
function destinations() { return Object.entries(MAPS).filter(([id, m]) => id !== MAP_ID && (!m.debugOnly || DEBUG)); }
function openTravel() {
  if (music.open) music.close();
  sfx.open();
  const list = destinations();
  ui.openPanel('어디로 갈까요?', [
    ui.el('p', { class: 'muted', text: '고르면 택시가 와서 태워 갑니다. 요금은 없습니다. 캐릭터와 작품집, 코인은 그대로 이어집니다.' }),
    ui.el('div', { class: 'travel-list' }, list.map(([id, m]) => ui.el('div', { class: 'travel-to' }, [      // R14: 맵 이름 아래 '광장 / 아지트' 둘 중 고른다
      ui.el('b', { text: m.name }), m.line ? ui.el('small', { text: m.line }) : null,
      ui.el('div', { class: 'travel-pick' }, [ui.el('button', { class: 'btn', text: '광장', onclick: () => goTo(id) }), m.hangout ? ui.el('button', { class: 'btn', text: m.hangout.name, onclick: () => goTo(id, m.hangout.id) }) : null]),
    ]))),
  ]);
}
function goTo(id, spot = null) {
  ui.closePanel();
  busk.end(false);
  persist();
  ui.setAction(null);
  if (music.open) music.close();
  setDance(false); setLie(false);
  player.target = null; marker.visible = false;
  if (taxiRide) { S.taxi = true; taxiRide.start(() => { S.started = false; travel(id, MAP_ID, spot); }); return; }      // 택시가 와서 서고, 타면 출발 (누르면 바로 넘어간다)
  S.started = false;
  travel(id, MAP_ID, spot);
}
api.goTo = goTo;

function stationUpdate() {
  if (M.stationFirst && M.stationFirst()) return;      // 탈것에 타 있을 때 (서면)
  if (S.taxi) { ui.setAction(null); return; }
  if (S.sitting) { ui.setAction(null); return; }      // 일어나기는 '앉기' 단추·C 키·걷기로
  if (!S.started || S.photo || music.open) { ui.setAction(null); return; }
  if (M.stationMid && M.stationMid()) return;          // 전차·지나가는 차 (서면)
  // 발밑의 종이가 먼저
  const paper = art.nearPaper(player.pos);
  if (paper) { ui.setAction(`종이 줍기 · ${paper.title || '무제'}`, () => art.pickUp(paper)); return; }
  const gate = portals.near(player.pos);
  if (gate) { ui.setAction(gate.label, openTravel); return; }
  let best = null, bd = 1e9;
  for (const s of M.stations) {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    if (d < s.r && d < bd) { best = s; bd = d; }
  }
  if (!best) { ui.setAction(null); return; }
  let label = (M.stationLabel && M.stationLabel(best)) || best.label;
  if (best.id === 'wall') label = '자유 벽에 종이 걸기';
  if (best.id === 'busk' && P.role !== 'music') label = '버스킹 무대 · 음악인이 연주하는 자리';
  ui.setAction(label, () => actions[best.id](best));
}

/* ---------- 공연과 관객 ---------- */
const frus = new THREE.Frustum(), frusM = new THREE.Matrix4(), frusV = new THREE.Vector3();
function onScreen(x, z) {      // 관객 모으기: 화면에 보이는 자리인지 (보이는 사람은 순간이동시키지 않는다)
  frus.setFromProjectionMatrix(frusM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return frus.containsPoint(frusV.set(x, FLOOR_Y + 1, z)) || Math.hypot(x - camera.position.x, z - camera.position.z) < 8;
}
function showUpdate(dt) {
  const at = music.performAt();
  crowd.setAttraction(S.started && at ? at : null, busk.active ? busk.audienceFace() : null, onScreen);      // 버스킹 무대에서는 관객이 앞쪽 반원으로
  S.cheerT -= dt;
  if (S.cheerT <= 0) {
    S.cheerT = 3.5 + Math.random() * 4;
    const aud = crowd.audience();
    if (aud.length) {
      const w = aud[Math.floor(Math.random() * aud.length)];
      ui.bubble(CHEERS[Math.floor(Math.random() * CHEERS.length)], () => new THREE.Vector3(w.x, FLOOR_Y + 2.6, w.z), 2.2);
    }
  }
  avatar.setMode(S.car ? 'sitroof' : S.sitting ? S.sitting.mode : S.lying ? 'lie' : music.open ? 'play' : S.dancing ? 'dance' : ui.panelOpen() && ui.panelTitle() === '화실' ? 'paint' : null);
}

/* ---------- 사진 ---------- */
/* 그림자 지도를 두 장면에 한 번만 다시 그린다 (가벼운 단계, ?shadow=full 이면 매번).
 * 그림자 지도는 그림자를 드리우는 물체를 한 번 더 그리는 단계라 그리기 횟수가 150번쯤 더 든다.
 * 초당 30장에서 그림자가 15번 갱신되면 걷는 사람 그림자가 아주 조금 늦게 따라올 뿐 눈에 거의 띄지 않는다 (게임에서 흔히 쓰는 '그림자 갱신 주기 낮추기') */
const SHADOW_HALF = QUALITY.light && QS.get('shadow') !== 'full';
let shadowN = 0;
function shadowTick() { if (!SHADOW_HALF) return; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (shadowN++ & 1) === 0; }
function renderFrame() {
  if (M.beforeRender) M.beforeRender(camera);
  shadowTick();
  bloom.strength = env.cur.bloom;
  renderer.toneMappingExposure = env.cur.exp;
  if (fxaa && fxaa.material.uniforms.toneMappingExposure) fxaa.material.uniforms.toneMappingExposure.value = env.cur.exp;      // 색 보정을 함께 하는 FXAA 단계는 노출을 따로 받는다 (예전엔 늘 1 이라 노출을 바꿔도 화면에 반영되지 않았다)
  if (quality.bloom) composer.render(); else renderer.render(scene, camera);
}
const today = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const PT = M.photoText || { title: '화혜목', place: mapName(MAP_ID), file: MAP_ID };
function shoot(title) {
  renderFrame();
  const url = ui.composePhoto(dom, PT.title, `${today()} · ${PT.place}${P.nick ? ' · ' + P.nick : ''}`);
  ui.flash(); sfx.shutter();
  setTimeout(() => ui.openPanel(title, ui.imagePanel(url, `${PT.file}-${today()}.jpg`, '사진은 서버로 보내지 않습니다. 저장을 누르면 이 기기에만 내려받습니다.')), 350);
}
function startPhoto() {
  if (S.photo || !M.photo) return;
  if (music.open) music.close();
  setDance(false); setLie(false);
  S.photo = { t: 0, n: 3, done: false };
  player.target = null; marker.visible = false;
  player.pos.x = M.photo.stand.x; player.pos.z = M.photo.stand.z;
  player.face = Math.atan2(M.photo.cam.x - player.pos.x, M.photo.cam.z - player.pos.z);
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
  ui.confirmBox('캐릭터 재설정', '캐릭터를 변경하시겠습니까? 처음 화면으로 돌아가 역할, 악기 또는 재료, 모습을 다시 고릅니다. 광장에 남긴 연주와 그림은 그대로 남습니다.', '변경하기', () => { busk.end(false); openGate(0); });
};

/* ---------- 입장 ---------- */
let nameTag = null;
api.restoreNameTag = () => { if (nameTag) nameTag.remove(); nameTag = P.nick ? ui.bubble(P.nick, headPos, 0, 'tag') : null; api.nameTag = nameTag; };
function enter(arrived) {
  applyProfile(); persist();
  S.started = true;
  audioInit(save.sound);
  sfx.open();
  player.face = arrived ? arriveFace : M.enterFace ? M.enterFace(player.pos) : outFace();
  cam.yaw = player.face + Math.PI; cam.pitch = CAM0.pitch; cam.dist = CAM0.dist;      // 주인공 뒤에서 같은 쪽을 본다
  if (arrived) camArrive();
  api.restoreNameTag();
  if (SPOT) {      // 그 아지트 자리에 서서, 안과 바깥 풍경이 함께 보이는 구도
    if (SPOT.enter) SPOT.enter();
    player.pos.set(SPOT.x, SPOT.y ?? groundY(SPOT.x, SPOT.z), SPOT.z); player.face = SPOT.face; player.target = null;
    avatar.group.position.copy(player.pos); avatar.group.rotation.y = player.face;
    const c = SPOT.cam || {}; cam.yaw = c.yaw ?? player.face + Math.PI; cam.pitch = c.pitch ?? CAM0.pitch; cam.dist = c.dist ?? CAM0.dist;
    setTimeout(() => ui.toast(`${SPOT.name}에 들어왔습니다`), 600);
    return;
  }
  if (arrived) { setTimeout(() => ui.toast(`${mapName(MAP_ID)}에 도착했습니다`), 500); return; }
  const what = P.role === 'music' ? `${instOf(P.inst).name}을(를) 들고` : `${mediumOf(P.medium).name} 도구를 챙겨`;
  setTimeout(() => ui.toast(`${what} ${M.enterToast || '도착했습니다'}`), 700);
  setTimeout(() => ui.toast(P.role === 'music' ? '오른쪽 아래 ‘연주’로 악기를 꺼내세요' : '오른쪽 아래 ‘그리기’로 화실을 여세요. 광장의 종이는 주울 수 있습니다'), 4400);
}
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
    onEnter: () => enter(false),
  });
}
if (!ARRIVING && !SPOT_DIRECT) openGate();

/* ---------- 루프 ---------- */
function tick(dt) {
  S.time += dt;
  timeUpdate(dt);
  playerUpdate(dt);
  music.update(dt, player.pos);
  showUpdate(dt);
  avatar.update(dt, player.moving, music.phase);
  photoUpdate(dt);
  stationUpdate();
  runUpdate(dt);
  if (M.update) M.update(dt);
  busk.update(dt);
  if (visitors) visitors.update(dt);
  portals.update(dt, S.started ? player.pos : null);
  if (taxiRide) taxiRide.update(dt);
  fx.update(dt);
  setViewer(camera.position, camera.getWorldDirection(vDir));
  if (M.lateUpdate) M.lateUpdate(camera.position);
  crowd.update(dt, music.phase);
  cameraUpdate(dt);
  // 밤에도 내 아바타가 보이도록 카메라 쪽에서 약하게 비춘다
  fill.position.set(cam.pos.x, cam.pos.y + 0.6, cam.pos.z);
  fill.intensity = (S.started ? 7 : 20) * env.cur.night;
  ui.updateBubbles(camera);
}

const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0, downgrades = 0;

/* 동적 해상도 (기본 켬, ?dynres=off 면 아래 예전 한 방향 낮추기, ?dynres=show 면 화면 구석에 시간·배율 표시)
 * 실제 장면 시간을 약 0.75초씩 평균 내어, 33ms 를 넘으면 장면 배율을 조금씩 낮추고 여유가 생기면(22ms 아래) 천천히 되돌린다.
 * 빠른 기기는 처음부터 여유가 있어 아무것도 바뀌지 않는다. 배율 하한은 prFor 의 화면 70%.
 * 하한에 닿고도 계속 느리면 그때만 그림자를 끈다(예전과 같은 마지막 수단). 바꾼 뒤에는 잠시 기다려 출렁이지 않게 한다. */
const DYNRES_Q = QS.get('dynres');
const DYNRES = DYNRES_Q !== 'off';
let drAcc = 0, drN = 0, drCool = 0, drFloorSlow = 0, drTag = null;
function dynRes(raw) {
  if (raw > 0.2) { drAcc = 0; drN = 0; return; }      // 탭이 숨겨졌다 돌아온 구간은 세지 않는다
  drAcc += raw; drN++; drCool -= raw;
  if (drN < 45) return;
  const avg = drAcc / drN; drAcc = 0; drN = 0;
  if (drTag) drTag.textContent = `${(avg * 1000).toFixed(1)}ms · 배율 ${prFor(window.innerWidth, window.innerHeight).toFixed(2)}${renderer.shadowMap.enabled ? '' : ' · 그림자 끔'}`;
  if (drCool > 0) return;
  const w = window.innerWidth, h = window.innerHeight, before = prFor(w, h);
  if (avg > 1 / 30) {
    const keep = prCut; prCut = Math.max(0.5, prCut - 0.08);
    if (prFor(w, h) < before - 0.001) { resize(); drCool = 2; drFloorSlow = 0; return; }
    prCut = keep;      // 이미 하한: 해상도는 더 못 내린다
    if (++drFloorSlow >= 3 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); rememberLight(); drCool = 3; }
  } else if (avg < 1 / 45 && prCut < 1) {
    prCut = Math.min(1, prCut + 0.05);
    if (prFor(w, h) > before + 0.001) { resize(); drCool = 3; }
  }
}
if (DYNRES && DYNRES_Q === 'show') {
  drTag = document.createElement('div');
  drTag.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;font:12px/1.4 monospace;color:#fff;background:rgba(0,0,0,.55);padding:4px 8px;border-radius:6px;pointer-events:none';
  document.body.appendChild(drTag);
}

function frame() {
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.05);
  tick(dt);
  renderFrame();
  if (S.started && DYNRES) dynRes(raw);
  else if (S.started && downgrades < 3) {      // 느린 기기에서는 효과를 줄인다 (갱신이 멈춘 구간은 세지 않는다)
    if (raw > 0.2) { fpsAcc = 0; fpsN = 0; } else { fpsAcc += raw; fpsN++; }
    if (fpsN >= 90) {
      if (fpsAcc / fpsN > 1 / 26) {
        downgrades++;
        // 빛 번짐(블룸)은 이 광장의 얼굴이라 끝까지 끄지 않는다. 느리면 해상도와 그림자부터 줄인다
        // 지금 배율에서 더 줄인다 (가벼운 단계는 이미 1보다 낮을 수 있어서 정해진 값으로 맞추면 오히려 올라간다)
        // 해상도는 prFor 가 화면의 70% 아래로 내리지 않는다. 더 느리면 해상도 대신 그림자를 끈다 (흐림이 그림자보다 훨씬 눈에 띈다)
        if (downgrades === 1) { prCut = QUALITY.light ? 0.8 : Math.min(1, 1 / prBase); resize(); }
        else if (downgrades === 2) { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); rememberLight(); }      // 여기까지 왔으면 다음 접속부터는 가벼운 단계로 연다
        else { prCut *= 0.75; resize(); }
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
  const pr = prFor(w, h);      // 창 크기가 바뀌면 그리는 점의 수도 다시 맞춘다
  renderer.setPixelRatio(outPr(pr)); composer.setPixelRatio(pr);      // 선명하게 키우기가 켜져 있으면 캔버스는 실제 크기, 장면은 pr 배율
  renderer.setSize(w, h);
  composer.setSize(w, h);
  if (fxaa) fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));   // FXAA 는 화면 한 점의 크기를 알아야 한다
  if (sharpen) sharpen.material.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr));      // 장면 그림 한 점의 크기
}
window.addEventListener('resize', resize);
resize();

tick(0.016);
renderFrame();
requestAnimationFrame(frame);
// 대기 화면은 맵이 다 읽히고 고르게 그려질 때까지 남는다 (js/ready.js). 그동안에도 맵은 뒤에서 돌아간다
/* 준비가 끝나면(js/ready.js: 다 그려지고 고르게 돌 때까지) 사이트 입장 화면의 시작 단추를 켠다. 누르면 입장 화면을 걷고 캐릭터 고르기로.
 * 단추가 없는 예전 입장 화면이면 바로 연다. 다른 맵에서 이동해 왔으면 단추 없이 바로 들어간다 */
const openLoading = () => {
  document.dispatchEvent(new Event('taxi-ready'));      // 택시 안 화면(이동해 왔을 때)은 지도 선을 다 그린 뒤 이 위에서 사라진다
  const entry = $('loading'), start = $('entry-start');
  const hide = () => { entry.classList.add('out'); setTimeout(() => { entry.remove(); document.querySelector('#gate button, #gate input')?.focus(); }, 700); };
  if (ARRIVING) { hide(); $('ui').classList.remove('hidden'); enter(true); return; }
  if (!start) { hide(); return; }
  entry.classList.add('is-ready');
  const sub = entry.querySelector('.ld-sub'); if (sub) sub.textContent = (ENTRY && ENTRY.ready) || '광장이 준비되었습니다. 나만의 캐릭터로 들어가세요.';
  start.disabled = false; start.textContent = (ENTRY && ENTRY.start) || '광장으로 들어가기 →';
  start.onclick = SPOT_DIRECT ? () => { hide(); $('ui').classList.remove('hidden'); enter(false); } : hide;      // R14: 캐릭터가 있고 ?spot= 이면 바로 그 자리로
  start.focus();
};
if (READY_ON) {
  const sub = document.querySelector('#loading .ld-sub');
  waitReady({ renderer, scene, camera, prepare: M.prepareHeavy, setText: (t) => { if (sub && sub.textContent !== t) sub.textContent = t; } })
    .then(() => { if (DEBUG) console.log('ready', Math.round(performance.now()) + 'ms'); openLoading(); });
} else openLoading();

if (DEBUG) {
  import('./devtools.js').then((m) => m.attach({
    QUALITY, renderer, composer, sharpen, resize, dynRes, get pr() { return prFor(window.innerWidth, window.innerHeight); }, shadowTick, scene, camera, S, player, save, cam, actions, quality, music, art, crowd, avatar, make, emote, fx, M, mapId: MAP_ID, busk, portals, ui, chat, get visitors() { return visitors; }, toggleSit,
    ...(M.debug || {}),
    step(n = 60, dt = 1 / 30) { for (let i = 0; i < n; i++) tick(dt); renderFrame(); return { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2) }; },
    tp(x, z) { player.pos.set(x, groundY(x, z), z); player.target = null; },
    time(m) { S.timeOverride = m; timeUpdate(0, true); },
    /** 고정 시점에서 한 장 그린다 (tools/shots.js). 가까운 모델 자세히 보기도 그 시점에 맞춘다 */
    viewAt(p, t) {
      if (p) { camera.position.set(...p); camera.lookAt(...t); camera.updateMatrixWorld(); }
      setViewer(camera.position, camera.getWorldDirection(vDir)); if (M.viewUpdate) M.viewUpdate(camera.position);
      renderFrame(); renderFrame();      // 그림자 지도가 두 장에 한 번 갱신되므로 두 번 그린다
    },
  }));
}
