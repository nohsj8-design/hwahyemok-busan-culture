import * as THREE from 'three';
import { FLOOR } from './floor.js?v=8e1289266ede';
import { QUALITY } from './quality.js?v=8e1289266ede';
import { applyDecals } from './decals.js?v=8e1289266ede';
import { applyTrees2 } from './billboards.js?v=8e1289266ede';      // 판 나무 (?tree=flat)
import { applyTreeCards } from './treecards.js?v=8e1289266ede';      // 잎 뭉치 카드 나무 (?tree=card, 시험)
import { restyleWalls } from './walls.js?v=8e1289266ede';      // 자유 벽을 갤러리 벽으로
import { applyImpostorTrees } from './impostor.js?v=8e1289266ede';      // 3D 나무 임포스터 (기본)
const TREE = new URLSearchParams(location.search).get('tree') || 'impostor';

/**
 * 사진 자료 입히기 (기본. ?art=v1 이면 예전). 하늘·바닥·잔디·데칼 이미지를 쓴다.
 *   1) 밤하늘: assets/sky/night-haze.webp (16:9 한 장). 코드로 칠한 세 색 그라데이션 하늘을 대신한다.
 *      360도를 두르려면 가로가 모자라서, 원본과 좌우 뒤집은 것을 번갈아 이어 붙인다 (이음매가 생기지 않는다. 구름 사진이라 대칭이 거의 티 나지 않는다).
 *      사진 맨 아래의 얇은 도시 띠는 잘라 내고 지평선 바로 아래에 둔다 (우리 3D 건물 뒤에 가려진다).
 *   2) 바닥: 광장 assets/floor/plaza-granite.webp, 인도 assets/floor/walk-granite-rustic.webp (둘 다 이음매 없이 반복되는 그림).
 *      사진을 그대로 칠하지 않고 '밝기 무늬'로만 쓴다. 광장의 색 띠·별 모양 길 같은 원래 바닥 그림은 그대로 두고 그 위에 돌의 결과 줄눈을 곱한다.
 *      밝기의 평균을 1 로 맞춰서 바닥 전체가 밝아지거나 어두워지지 않는다.
 * 고친 곳 없이 floor.js 의 FLOOR 입력만 바꿔 끼운다. mood.js 의 하늘 돔에서 지평선 빛은 사진에 이미 있으므로 끈다(달과 달무리는 둔다).
 */
export const ART_V2 = new URLSearchParams(location.search).get('art') !== 'v1';      // 기본 켬. ?art=v1 이면 예전 하늘·바닥·나무·벽

const load = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });

/* ---------- 1) 밤하늘 ---------- */
function photoSky(scene, img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;      // 하늘은 늘 멀리 있어 밉맵이 필요 없다 (그림 메모리 절약)
  tex.needsUpdate = true;
  const U = {
    uSky: { value: tex },
    uEl: { value: new THREE.Vector4(-0.035, 1.15, 0.06, 1.0) },      // 사진 아래 끝이 놓일 높이각(rad), 위 끝 높이각, 사진에서 잘라 낼 아래 비율, 쓸 위 비율
    uK: { value: 1.35 },      // 밝기
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1280, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uSky; uniform vec4 uEl; uniform float uK; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          float t = fract(atan(d.z, d.x) / 6.2831853 + 0.25) * 2.0;      // 한 바퀴에 사진 두 장
          float u = t < 1.0 ? t : 2.0 - t;                                  // 두 번째 장은 좌우 뒤집기 → 이음매 없음
          float e = asin(clamp(d.y, -1.0, 1.0));
          float v = mix(uEl.z, uEl.w, clamp((e - uEl.x) / (uEl.y - uEl.x), 0.0, 1.0));
          vec3 c = texture2D(uSky, vec2(u, v)).rgb * uK;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -9.5;      // world.js 의 그라데이션 하늘(-10) 위, mood.js 의 달·별(-9) 아래
  sky.frustumCulled = false;
  sky.name = 'photo-sky';
  scene.add(sky);
  // mood.js 의 하늘 돔: 지평선 빛 두 줄을 끈다 (사진에 이미 있다). 달·달무리는 그대로
  scene.traverse((o) => {
    const m = o.material;
    if (m && m.isShaderMaterial && m.uniforms && m.uniforms.uMoon) {
      m.fragmentShader = m.fragmentShader.replace('* exp(-h * 8.0) * 0.17;', '* exp(-h * 8.0) * 0.0;').replace('* exp(-h * 2.6) * 0.05;', '* exp(-h * 2.6) * 0.0;');
      m.needsUpdate = true;
    }
  });
  return { sky, U };
}

/* ---------- 1-2) 먼 산: 피라미드 → 능선 ---------- */
/* 예전 산은 6~8각 원뿔 30개라 사진 하늘 앞에서 피라미드처럼 보였다.
 * 원뿔은 숨기고, 둘레를 한 바퀴 도는 부드러운 능선 두 겹(가까운 600m, 먼 720m)으로 바꾼다. 바다 쪽(95도)은 낮게 열어 둔다.
 * 송신탑(318도)은 원뿔 위에 서 있었으므로 그 자리만 능선을 높여 받친다. 부산 서면을 둘러싼 산(황령산 등)의 느낌. */
function ridges(scene) {
  scene.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'ConeGeometry' && o.geometry.parameters.radius >= 80) { o.getWorldPosition(wp); if (Math.hypot(wp.x, wp.z) > 400) o.visible = false; } });
  const D = Math.PI / 180, SEA = 95 * D, MAST = 318 * D;
  const ang = (a, b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const height = (a, seed, base) => {
    let h = base + 38 * Math.sin(a * 3 + seed) + 24 * Math.sin(a * 7 + seed * 2.1) + 12 * Math.sin(a * 13 + seed * 0.7) + 6 * Math.sin(a * 29 + seed * 3.3);
    h *= 0.15 + 0.85 * Math.min(1, Math.max(0, (ang(a, SEA) - 9 * D) / (12 * D)));      // 바다 쪽은 낮게
    return Math.max(8, h);
  };
  const band = (r, seed, base, color, mast) => {
    const N = 360, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      let h = height(a, seed, base);
      if (mast) h = Math.max(h, 205 * Math.exp(-((ang(a, MAST) / (7 * D)) ** 2)) + h * (1 - Math.exp(-((ang(a, MAST) / (7 * D)) ** 2))));
      pos.push(Math.cos(a) * r, -12, Math.sin(a) * r, Math.cos(a) * r, h, Math.sin(a) * r);
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.name = 'ridge'; m.frustumCulled = false; scene.add(m);
  };
  band(720, 2.3, 130, 0x3a4652, false);      // 먼 능선 (안개에 더 묻혀 옅게 보인다)
  band(600, 0.9, 95, 0x2c3840, true);        // 가까운 능선, 송신탑을 받친다
}

/* ---------- 2) 바닥 무늬 ---------- */
/** 사진을 밝기 무늬로: 회색으로 바꾸고 평균이 128(=1배)이 되게 맞춘다 */
function lumaTexture(img, maxW, contrast = 1, minV = 0) {      // contrast: 128 을 중심으로 대비를 누르는 배율, minV: 가장 어두운 값의 바닥 (2026-11-16: 아주 어두운 점이 멀리서 검은 자국·점박이로 보였다)
  const W0 = Math.min(img.width, maxW), H0 = Math.round(img.height * W0 / img.width);
  // 그림 크기는 2의 거듭제곱으로 (1024×573 같은 크기는 인텔 내장 그래픽(ANGLE/D3D11)에서 밉맵이 깨져, 멀리서만 각진 검은 무늬가 보이고 가까이 가면 사라졌다. 2026-11-16)
  const pot = (n) => 2 ** Math.round(Math.log2(n)), W = pot(W0), H = pot(H0);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const k = 128 / (sum / (W * H));
  for (let i = 0; i < d.length; i += 4) { const y0 = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * k, y = Math.max(minV, Math.min(255, 128 + (y0 - 128) * contrast)); d[i] = d[i + 1] = d[i + 2] = y; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;      // 색이 아니라 밝기 배율이라 색 공간 변환을 하지 않는다
  return { t, aspect: H0 / W0 };      // 한 장이 덮는 크기는 원래 사진 비율로
}
function photoFloor(slot, img, widthM, k, maxW, mirror = false, contrast = 1, minV = 0) {
  if (!slot) return;
  const { t, aspect } = lumaTexture(img, maxW, contrast, minV);
  if (mirror) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;      // 이음매 없는 타일이 아닌 사진: 거울처럼 뒤집어 이어 붙여 경계를 없앤다
  slot.uDet.value = t;
  // 처음 그래픽카드에 올릴 때 만들어진 밉맵(멀리서 쓰는 축소본)이 맵을 세우느라 바쁜 순간이면 깨지는 일이 있었다 (인텔 내장 그래픽, 2026-11-16: 멀리서만 각진 검은 무늬, 가까이 가면 사라짐).
  // 다시 올리면 깨끗해서, 맵이 자리 잡은 뒤 두 번 더 올린다 (대기 화면 안에서 지나간다)
  for (const ms of [2500, 8000]) setTimeout(() => { t.needsUpdate = true; }, ms);
  slot.uFlT.value.set(1 / widthM, 1 / (widthM * aspect));      // 사진 한 장이 덮는 크기: 가로 widthM 미터, 세로는 사진 비율대로
  slot.uFl.value.z = k;
}

export function applyPhotos(scene) {
  if (!ART_V2) return null;
  const out = { ready: false };
  ridges(scene);
  const maxW = QUALITY.light ? 1024 : 1500;      // 가벼운 단계는 바닥 사진을 줄여 그림 메모리를 아낀다
  out.promise = Promise.all([
    load('assets/sky/night-haze.webp').then((img) => { out.sky = photoSky(scene, img); }),
    load('assets/floor/plaza-granite.webp').then((img) => photoFloor(FLOOR.plaza, img, 3.0, 0.9, maxW, false, 0.8, 55)),      // 판석 한 장 약 60×30cm. 줄눈은 살리되 검정까지는 안 떨어지게
    load('assets/floor/walk-granite-rustic.webp').then((img) => { photoFloor(FLOOR.walkRing, img, 2.6, 0.85, maxW, false, 0.8, 55); photoFloor(FLOOR.walkStreet, img, 2.6, 0.85, maxW, false, 0.8, 55); }),
    load('assets/floor/lawn-grass.webp').then((img) => photoFloor(FLOOR.lawn, img, 2.4, 0.8, QUALITY.light ? 768 : 1125, true, 0.5, 95)),      // 풀잎 사이의 아주 어두운 틈이 검은 자국으로 보여 대비를 반으로·바닥값을 올림      // 잔디: 받은 그림이 이음매 없는 타일이 아니라 거울 반복
    applyDecals(scene).then((d) => { out.decals = d; }),      // 바닥 데칼 (js/decals.js)
    restyleWalls(scene).then((w) => { out.walls = w; }),      // 자유 벽 3개: 뒷면 인디 거리 패턴, 액자·갤러리 조명 (js/walls.js)
    (TREE === 'card' ? applyTreeCards(scene) : TREE === 'flat' ? applyTrees2(scene) : applyImpostorTrees(scene)).then((t) => { out.trees = t; }),      // 가로수: 3D 나무 임포스터 (js/impostor.js, 기본). ?tree=flat 판 나무, ?tree=card 잎 카드 나무
  ]).then(() => { out.ready = true; }).catch((e) => { console.warn('사진 자료를 읽지 못했다', e); });
  return out;
}
