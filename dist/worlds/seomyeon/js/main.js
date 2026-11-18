import * as THREE from 'three';
import { input } from './input.js?v=f9367074cdac';
import { bindEntry } from './screen.js?v=f9367074cdac';
import { createVisit, josa } from './visit.js?v=f9367074cdac';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

import { TAU, clamp, angDiff, rng, deg } from './util.js?v=f9367074cdac';
import { R, ROADS, CHEERS, DAY_LEN, DAY_PHASES, instOf, mediumOf, allText } from './data.js?v=f9367074cdac';
import { save, persist } from './store.js?v=f9367074cdac';
import { audioInit, audioSet, sfx } from './audio.js?v=f9367074cdac';
import { getBillboard } from './feeds.js?v=f9367074cdac';
import { buildWorld } from './world.js?v=f9367074cdac';
import { buildTower } from './tower.js?v=f9367074cdac';
import { buildProps } from './props.js?v=f9367074cdac';
import { buildTraffic } from './traffic.js?v=f9367074cdac';
import { buildBirds } from './birds.js?v=f9367074cdac';
import { buildFx } from './fx.js?v=f9367074cdac';
import { buildMusic } from './music.js?v=f9367074cdac';
import { buildArt } from './art.js?v=f9367074cdac';
import { buildLights } from './lights.js?v=f9367074cdac';
import { buildXmas } from './xmas.js?v=f9367074cdac';
import { buildStreets } from './streets.js?v=f9367074cdac';
import { makeHero, heroLook } from './hero.js?v=f9367074cdac';   // 주인공도 3D 캐릭터 (예전 도형 아바타는 avatar.js 의 makeAvatar 에 그대로 남아 있다)
import { makeCrowd } from './citizens.js?v=f9367074cdac';      // 시민은 3D 캐릭터 (예전 도형 시민은 avatar.js 의 makeCrowd 에 그대로 남아 있다)
import { setViewer } from './people.js?v=f9367074cdac';
import { applyModels, updateModels } from './models.js?v=f9367074cdac';   // 3D 건물·소품
import { applyFloor, bakeLamps } from './floor.js?v=f9367074cdac';
import { applyTrees } from './trees.js?v=f9367074cdac';
import { applyCars } from './cars.js?v=f9367074cdac';
import { applyMood } from './mood.js?v=f9367074cdac';
import { applyNightV2 } from './nightlight.js?v=f9367074cdac';      // 밤 조명 2판 (기본, ?night=v1 이면 예전)
import { applyPhotos } from './photos.js?v=f9367074cdac';      // 사진 자료 (기본, ?art=v1 이면 예전)
import { mergeStatic } from './batch.js?v=f9367074cdac';
import { instanceMirror } from './instance.js?v=f9367074cdac';
import { captureEnv } from './reflect.js?v=f9367074cdac';
import { READY_ON, waitReady } from './ready.js?v=f9367074cdac';
import { PANO_ON, buildSkyline } from './skyline.js?v=f9367074cdac';
import { skylineParts } from './models.js?v=f9367074cdac';
import { QUALITY, rememberLight } from './quality.js?v=f9367074cdac';
import * as ui from './ui.js?v=f9367074cdac';
import { applyUiV2 } from './ui2.js?v=f9367074cdac';      // 화면 단추 2판 (기본, ?ui=v1 이면 예전)
applyUiV2();

const $ = (id) => document.getElementById(id);
const DEBUG = new URLSearchParams(location.search).has('debug');      // 개발용 확인 도구는 js/devtools.js (공개본 검사: main.js 에 디버그 전역을 두지 않는다)
const P = save.profile;
const visit = createVisit();
let enteredThisVisit = false;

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
const SHARP_Q = new URLSearchParams(location.search).get('sharp');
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
const AA = new URLSearchParams(location.search).get('aa');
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

/* ---------- 세계 ---------- */
const world = buildWorld(scene, quality);
const tower = buildTower(scene);
const props = buildProps(scene, world);
const lights = buildLights(scene);
const nXmas = scene.children.length;
const xmas = buildXmas(scene);
const xmasRoots = scene.children.slice(nXmas);          // 성탄 장식 (전구만 움직이고 그건 따로 그린다)
const nStreets = scene.children.length;
const streets = buildStreets(scene, world);
const streetRoots = scene.children.slice(nStreets).filter((o) => !(streets.speaker && o === streets.speaker.cones));      // 포장마차·카페·안내판 (음악에 맞춰 움직이는 스피커는 뺀다)
world.obstacles.push({ x: 0, z: 0, r: R.towerBlock });
props.stations.push({ id: 'tower', pos: tower.plaquePos, r: 3, label: '탑 표석 읽기 · 소원 빌기' });
const traffic = buildTraffic(scene, props.tramStopA);
const birds = buildBirds(scene, []);
const fx = buildFx(scene, null);
const crowd = makeCrowd(scene, rng(5), props.stages, world.obstacles);
applyModels(scene, world, props, renderer);
applyFloor(scene);      // 바닥 돌 포장·아스팔트 무늬
if (new URLSearchParams(location.search).get('lamps') === 'baked') bakeLamps(world.lampLights);      // 시험: 가로등 점조명을 끄고 바닥에서 직접 계산 (js/floor.js)
const photos = applyPhotos(scene);      // 시험: 사진 밤하늘·바닥 포장 (?art=v2, js/photos.js)
const night2 = applyNightV2(scene, world, traffic);      // 시험: 바닥 빛 지도 굽기 (소품을 합치기 전에 빛나는 것들의 자리를 모은다)
applyTrees(scene);      // 가로수 잎 뭉치를 나무답게
applyCars(traffic);     // 승용차·택시·버스의 몸통을 둥근 차체로
const batchStats = mergeStatic(scene, [...xmasRoots, ...streetRoots], 'streets');      // 움직이지 않는 소품을 재질별로 합쳐 그린다 (js/batch.js)
// 차와 갈매기: 같은 조각을 대수와 상관없이 한 번에 그린다 (js/instance.js, ?inst=off 로 끄면 예전처럼 차 한 대 안에서만 합친다)
const instCars = instanceMirror(scene, traffic.vehicles.map((v) => v.g), 'car');
// 갈매기는 5마리만, 더 높고 넓게 돌아 머리 위를 가리지 않게. 과자 던지기는 남은 5마리가 한다
for (const b of birds.gulls.splice(5)) b.g.visible = false;
{ const gr = rng(9); for (const b of birds.gulls) { b.or = 24 + gr() * 22; b.oy = 26 + gr() * 9; b.os *= 0.8; } }
const instBirds = instanceMirror(scene, birds.gulls.map((b) => b.g), 'gull');
if (!instCars) for (const v of traffic.vehicles) { const s = mergeStatic(scene, [v.g], 'car', v.g); batchStats.meshes += s.meshes; batchStats.groups += s.groups; }      // 차 한 대 안의 조각도 재질별로 (차와 함께 움직인다)
const moodFx = applyMood(scene, world, composer);
if (night2) night2.afterMood(scene);
// 유리창 반사용 주변 사진: 건물 모델이 읽힌 뒤에 찍는다 (늦게 읽히는 것이 있어 한 번 더). js/reflect.js
// 먼 스카이라인 파노라마 (js/skyline.js): 건물이 다 읽힌 뒤 한 번 찍는다
let skyline = null;
const makeSkyline = () => { if (!PANO_ON || skyline) return; skyline = buildSkyline(renderer, scene, skylineParts()); if (night2) night2.hazeSkyline(skyline); if (DEBUG) console.log('skyline', skyline); };
// 2026-11-16: 예전엔 입장 6·9·15초 뒤에 찍어 그때마다 끊겼다. 이제 대기 화면 안에서 모델이 다 읽힌 뒤 한 번 찍는다 (js/ready.js)
const prepareHeavy = () => { captureEnv(renderer, scene); makeSkyline(); };
if (!READY_ON) { for (const ms of [6000, 15000]) setTimeout(() => captureEnv(renderer, scene), ms); setTimeout(makeSkyline, 9000); }   // 밤 분위기: 가로등 빛 웅덩이, 달과 도시 빛, 화면 가장자리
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
  if (moodFx && moodFx.vignette) { moodFx.vignette.enabled = false; sharpen.material.uniforms.uVig.value = 0.3; }
}
getBillboard().then((items) => { world.news = items; }).catch(() => {});

const avatar = makeHero(heroLook(P));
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
  onPlace: (rec) => { visit.add('recordings', rec.id); sfx.stamp(); ui.toast('연주를 이 자리에 남겼습니다. 떠나도 계속 울립니다', true); fx.sparkle(new THREE.Vector3(rec.x, R.y + 1, rec.z)); },
});
const art = buildArt(scene, props, world, {
  playerPos: () => player.pos,
  playerFace: () => player.face,
  toast: (m) => ui.toast(m),
  onArt: (item) => { visit.add('drawings', item.id); sfx.stamp(); ui.toast('종이를 내려놓았습니다. 건물 전광판에도 걸립니다', true); refreshBag(); },
  onPick: (it) => { sfx.open(); ui.toast(`종이를 주웠습니다 · ${it.title || '무제'} (${it.by})`); refreshBag(); },
  onHang: () => { sfx.stamp(); ui.toast('벽에 걸었습니다', true); refreshBag(); },
});
function refreshBag() { $('bagBadge').textContent = art.bagCount(); $('bagBadge').style.display = art.bagCount() ? '' : 'none'; }
function applyProfile() {
  avatar.apply(heroLook(P));
  crowd.hideLike(P.char || '06', P.outfit || 0);      // 주인공과 똑같은 시민은 숨긴다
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
const TOWER_FRONT_YAW = Math.PI / 2 - 137.5 * Math.PI / 180;      // 부산탑 정면(넓은 면)이 보는 방향 = 서면역 출구 137.5도 (게임 배치, 실제 방위 주장 아님)
const CAM0 = { pitch: 0.08, dist: 6.2 };    // 사람 눈높이에 맞춘 거리. 도형 아바타 때는 11.5 였다
const LOOK_UP = 2.25;                       // 카메라가 바라보는 높이 (발에서부터). 머리 바로 위다. 키 큰 도형 아바타 때는 3.4 라 사람들이 내려다보여 작아 보였다
const cam = { yaw: Math.atan2(props.spawn.x, props.spawn.z), carOff: 0, ...CAM0, pos: new THREE.Vector3(props.spawn.x * 1.3, 3, props.spawn.z * 1.3), look: props.spawn.clone().setY(1.5), savedPitch: null };
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vDir = new THREE.Vector3();
function cameraUpdate(dt) {
  let dist = cam.dist, pitch = cam.pitch, kPos = 6, kLook = 9;
  if (!S.started) {
    // 사이트 입장 화면(#loading)이 덮고 있는 동안: 실제로 그려지는 광장 위에서 부산탑 정면을 멀리서 비춘다
    if ($('loading') && !$('loading').classList.contains('out')) {
      const distance = window.innerWidth < 700 ? 47 : 43;
      cam.pos.set(Math.sin(TOWER_FRONT_YAW) * distance, 14.5, Math.cos(TOWER_FRONT_YAW) * distance);
      cam.look.set(0, 11.5, 0); camera.position.copy(cam.pos); camera.lookAt(cam.look);
      return;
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
  vA.copy(player.pos); vA.y += (S.lying ? 1.2 : LOOK_UP) + avatar.state.jumpY * 0.5;
  if (music.open) vA.y -= 0.45;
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
    if (e.type !== 'pointercancel' && !drag.moved && S.started && !S.riding && !S.photo && !ui.panelOpen()) clickMove(e.clientX, e.clientY);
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
    save.laps++; persist(); visit.add('laps');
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
  if (name === 'bow') crowd.greet(player.pos).forEach((w) => setTimeout(() => ui.bubble('👋', () => new THREE.Vector3(w.x, R.y + 2.55, w.z), 1.8), 500));
}
document.querySelectorAll('.emo[data-e]').forEach((b) => b.addEventListener('click', () => emote(b.dataset.e)));
$('runBtn').onclick = () => { if (!run.ok) { ui.toast('숨이 찹니다. 조금만 쉬었다가 달릴 수 있습니다'); return; } S.runBtn = !S.runBtn; if (S.runBtn) ui.toast(input.touch ? '달리기를 켰습니다. 한 번 더 누르면 걷습니다. 숨이 차면 잠시 쉽니다.' : '달리기를 켰습니다. 숨이 차면 저절로 걷습니다 (Shift 를 누르고 걸어도 달립니다)'); };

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
        list: save.wishes, placeholder: '소원 한 줄 (24자)', button: '빌기', hint: '다른 방문자와 공유되지 않습니다. 이름이나 연락처는 쓰지 마세요.',
        onAdd: () => { visit.add('wishes'); fx.addWish(player.pos.clone().setY(1.8), save.wishes.length - 1); sfx.wish(); },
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

/* ---------- 지나가는 차 타기: 지붕 위에 앉아 간다 ---------- */
function boardCar(v) {
  if (music.open) music.close();
  if (S.sitting) standUp();
  setLie(false); setDance(false);
  player.target = null; marker.visible = false;
  S.car = v; v.ridden = true; cam.carOff = 0; cam.pitch = 0.3;
  v.g.add(avatar.group);
  // 지붕 윗면 가운데에 앞을 보고 앉는다 (승용차 지붕은 앞뒤 -1.1~0.4m, 버스는 둥근 몸통 위 3.08m)
  avatar.group.position.set(0, v.roof + (v.kind === 'bus' ? 0.08 : 0.01), v.kind === 'bus' ? 0.6 : -0.36);
  avatar.group.rotation.set(0, 0, 0);
  avatar.setMode('sitroof');
  sfx.honk();
  ui.toast((v.kind === 'bus' ? '버스' : v.kind === 'taxi' ? '택시' : '차') + ' 지붕 위에 올라탔습니다. 로터리를 계속 돕니다. 화면을 끌어 둘러보고, ‘내리기’로 내립니다');
}

/* ---------- 벤치에 앉기 ---------- */
const BENCH_SEAT = 0.45;      // 벤치 앉는 면 높이(m). js/models.js 가 벤치를 3D 모델(landmarks/05, 길이 2.2m)로 바꿔 세운다
for (const g of world.benches || []) {
  const front = new THREE.Vector3(0, 0, 0.95).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
  props.stations.push({ id: 'bench', pos: front.setY(R.y), r: 1.5, label: '벤치에 앉기', g });
}
actions.bench = (st) => sitOn(st.g);
function sitOn(g) {
  if (music.open) music.close();
  setLie(false); setDance(false);
  player.target = null; marker.visible = false;
  S.sitting = g;
  const back = new THREE.Vector3(0, 0, -0.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);      // 앉는 면 가운데 (등받이 쪽으로 조금)
  player.pos.set(g.position.x + back.x, R.y, g.position.z + back.z);
  player.face = g.rotation.y;      // 벤치 앞(광장 가운데)을 본다
  avatar.seatH = BENCH_SEAT;
  ui.toast('벤치에 앉았습니다. 걸으면 일어납니다');
}
function standUp() {
  const g = S.sitting;
  if (!g) return;
  S.sitting = null; avatar.seatH = null;
  const f = new THREE.Vector3(0, 0, 1.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);      // 벤치 앞에 선다
  player.pos.set(g.position.x + f.x, R.y, g.position.z + f.z);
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
  if (S.sitting) { ui.setAction('일어나기', () => standUp()); return; }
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
      ui.bubble(CHEERS[Math.floor(Math.random() * CHEERS.length)], () => new THREE.Vector3(w.x, R.y + 2.6, w.z), 2.2);
    }
  }
  avatar.setMode(S.car ? 'sitroof' : S.sitting ? 'sit' : S.lying ? 'lie' : music.open ? 'play' : S.dancing ? 'dance' : ui.panelOpen() && ui.panelTitle() === '화실' ? 'paint' : null);
}

/* ---------- 사진 ---------- */
/* 그림자 지도를 두 장면에 한 번만 다시 그린다 (가벼운 단계, ?shadow=full 이면 매번).
 * 그림자 지도는 그림자를 드리우는 물체를 한 번 더 그리는 단계라 그리기 횟수가 150번쯤 더 든다.
 * 초당 30장에서 그림자가 15번 갱신되면 걷는 사람 그림자가 아주 조금 늦게 따라올 뿐 눈에 거의 띄지 않는다 (게임에서 흔히 쓰는 '그림자 갱신 주기 낮추기') */
const SHADOW_HALF = QUALITY.light && new URLSearchParams(location.search).get('shadow') !== 'full';
let shadowN = 0;
function shadowTick() { if (!SHADOW_HALF) return; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (shadowN++ & 1) === 0; }
function renderFrame() {
  if (instCars) instCars.update();
  if (instBirds) instBirds.update();
  if (photos && photos.trees && photos.trees.update) photos.trees.update(camera.position);      // 가까운 가로수만 3D 줄기로 (js/impostor.js)
  shadowTick();
  bloom.strength = world.cur.bloom;
  renderer.toneMappingExposure = world.cur.exp;
  if (fxaa && fxaa.material.uniforms.toneMappingExposure) fxaa.material.uniforms.toneMappingExposure.value = world.cur.exp;      // 색 보정을 함께 하는 FXAA 단계는 노출을 따로 받는다 (예전엔 늘 1 이라 노출을 바꿔도 화면에 반영되지 않았다)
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

document.querySelector('#tools .home-link').addEventListener('click', (event) => {
  event.preventDefault();
  if (music.open) music.close();
  player.target = null;
  marker.visible = false;
  const counts = visit.summary();
  const nodes = [];
  if (Object.values(counts).some(Boolean)) nodes.push(ui.el('p', { class: 'visit-summary', text: `이번에 남긴 것: 그림 ${counts.drawings} · 연주 ${counts.recordings} · 소원 ${counts.wishes} · 탑돌이 ${counts.laps}바퀴` }));
  nodes.push(ui.el('div', { class: 'visit-actions' }, [
    ui.el('a', { class: 'btn red', href: '/collection.html', target: '_top', text: '나의 모음집에서 보기' }),
    ui.el('a', { class: 'btn', href: '/main.html', target: '_top', text: 'MAIN으로' }),
    ui.el('button', { class: 'btn', type: 'button', text: '조금 더 머물기', onclick: ui.closePanel }),
  ]));
  ui.openPanel('광장을 나갈까요?', nodes);
  document.querySelector('#panelBody a').focus();
});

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
      const firstEntry = !enteredThisVisit;
      enteredThisVisit = true;
      applyProfile(); persist();
      S.started = true;
      audioInit(save.sound);
      sfx.open();
      player.face = Math.atan2(-player.pos.x, -player.pos.z);
      cam.yaw = Math.atan2(player.pos.x, player.pos.z); cam.pitch = CAM0.pitch; cam.dist = CAM0.dist;
      if (nameTag) nameTag.remove();
      nameTag = P.nick ? ui.bubble(P.nick, headPos, 0, 'tag') : null;
      const what = P.role === 'music' ? `${josa(instOf(P.inst).name)} 들고` : `${mediumOf(P.medium).name} 도구를 챙겨`;
      if (firstEntry) ui.showPlacesOnce();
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
  setViewer(camera.position, camera.getWorldDirection(vDir));
  updateModels(camera.position);
  if (skyline && skyline.update && S.started) skyline.update(player.pos);      // 거리 따라 멀리 가면 그 자리에서 먼 스카이라인을 다시 찍는다 (js/skyline.js)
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
 * 단추가 없는 예전 입장 화면이면 바로 연다 */
const openLoading = (result = { ready: false, reason: 'skipped' }) => {
  const entry = $('loading'), start = $('entry-start');
  const hide = () => { window.HWM_LOADING?.destroy(); entry.classList.add('out'); setTimeout(() => { entry.remove(); document.querySelector('#gate button, #gate input')?.focus(); }, 700); };
  if (!start) { hide(); return; }
  entry.classList.add('is-ready');
  window.HWM_LOADING?.finish(result);
  bindEntry({ entry, start, wide: $('entry-wide'), onEnter: hide });
  if (!entry.contains(document.activeElement)) start.focus();
};
if (READY_ON) {
  const sub = document.querySelector('#loading .ld-sub');
  waitReady({ renderer, scene, camera, prepare: prepareHeavy, setText: (t) => { if (!window.HWM_LOADING && sub && sub.textContent !== t) sub.textContent = t; }, setProgress: (stage, ratio) => window.HWM_LOADING?.progress(stage, ratio) })
    .then(result => { if (DEBUG) console.log('ready', Math.round(performance.now()) + 'ms'); openLoading(result); });
} else openLoading();

if (DEBUG) {
  import('./devtools.js?v=f9367074cdac').then((m) => m.attach({
    QUALITY, renderer, composer, sharpen, resize, batchStats, captureEnv, get skyline() { return skyline; }, night2, photos, instCars, instBirds, birds, shadowTick, scene, camera, S, player, save, world, tower, traffic, fx, props, cam, actions, quality, music, art, crowd, avatar, make, emote, dayState,
    step(n = 60, dt = 1 / 30) { for (let i = 0; i < n; i++) tick(dt); renderFrame(); return { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2) }; },
    tp(x, z) { player.pos.set(x, R.y, z); player.target = null; },
    time(m) { S.timeOverride = m; timeUpdate(0, true); },
  }));
}
