import * as THREE from 'three';
import { TAU, deg, lerp, rng, polar, faceCenter, faceOut, mat, glowMat, signMat, applyNight, add, setInst, canvasTex, wrapText, angDiff, env, DISPLAY_FONT } from '../../util.js';
import { ROADS, WEDGES, R } from './geo.js';

const HALF_PI = Math.PI / 2;
const flat = (geo) => geo.rotateX(-HALF_PI);
/** 바닥에 까는 부채꼴 띠. 각도는 월드 기준(도) */
function sector(r0, r1, a0, a1, seg = 24) {
  return flat(new THREE.RingGeometry(r0, r1, seg, 1, -deg(a1), deg(a1 - a0)));
}

/* 시간대 프리셋 */
export const TOD = {      // js/nightlight.js 가 밤 값을 고쳐 쓸 수 있게 내보낸다
  day:    { top: 0x3f8fe6, mid: 0xa9d4f5, bot: 0xe8f2fa, sun: 0xfff3dd, sunI: 2.7, hemiS: 0xd8eaff, hemiG: 0x9a9a8c, hemiI: 1.3,  fog: 0xd2e4f2, night: 0,    exp: 1.0,  bloom: 0.05, dir: [-0.45, 0.80, 0.40], lamp: 0 },
  sunset: { top: 0x2d3d7c, mid: 0xf2915f, bot: 0xffd6a0, sun: 0xffa868, sunI: 2.2, hemiS: 0xf3b79b, hemiG: 0x5b4b5c, hemiI: 0.9,  fog: 0xe3a586, night: 0.62, exp: 1.0,  bloom: 0.22, dir: [-0.86, 0.27, -0.22], lamp: 0.6 },
  dawn:   { top: 0x2a3a72, mid: 0xf0a3ad, bot: 0xffe2cc, sun: 0xffc4a6, sunI: 1.7, hemiS: 0xd4bcdc, hemiG: 0x4c4c62, hemiI: 0.9,  fog: 0xdab4bc, night: 0.5,  exp: 1.0,  bloom: 0.2,  dir: [0.86, 0.25, 0.22], lamp: 0.5 },
  night:  { top: 0x0a1030, mid: 0x1f2a66, bot: 0x3f3f86, sun: 0xb4c2ff, sunI: 0.9,  hemiS: 0x8a86c8, hemiG: 0x4a3c44, hemiI: 1.9,  fog: 0x202650, night: 1,    exp: 1.0,  bloom: 0.3,  dir: [0.40, 0.75, 0.50], lamp: 1 },
};

export function buildWorld(scene, quality) {
  const world = { obstacles: [], tod: 'day', lampLights: [], gallery: [], ticker: '서면 로터리 광장' };
  const rand = rng(20261110);

  /* ---------- 하늘 ---------- */
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        void main(){ float h = normalize(vP).y;
          vec3 c = mix(mid, top, smoothstep(0.02, 0.62, h));
          c = mix(bot, c, smoothstep(-0.12, 0.10, h));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const sp = [];
  for (let i = 0; i < 500; i++) {
    const a = rand() * TAU, e = 0.1 + rand() * 1.4;
    sp.push(Math.cos(a) * Math.cos(e) * 1200, Math.sin(e) * 1200, Math.sin(a) * Math.cos(e) * 1200);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(starGeo, starMat));

  /* ---------- 빛 ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -62; sc.right = 62; sc.top = 62; sc.bottom = -62; sc.near = 20; sc.far = 420;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xd2e4f2, 170, 950);

  /* ---------- 땅과 찻길 ---------- */
  const asphalt = mat(0x2b2e36), asphalt2 = mat(0x33363f), walkMat = mat(0xbdb8ad);
  add(scene, flat(new THREE.CircleGeometry(760, 64)), mat(0x3a4046), 0, -0.4, 0);
  add(scene, flat(new THREE.RingGeometry(R.plaza, R.roadOut, 128)), asphalt, 0, 0, 0, { recv: true });
  // 전차 길과 분리대
  add(scene, flat(new THREE.RingGeometry(R.tram - 1.5, R.tram + 1.5, 128)), asphalt2, 0, 0.01, 0, { recv: true });
  add(scene, flat(new THREE.RingGeometry(53.4, 54.4, 128)), mat(0x8e929a), 0, 0.09, 0);
  // 바깥 보도
  add(scene, flat(new THREE.RingGeometry(R.roadOut, 82, 128)), walkMat, 0, 0.14, 0, { recv: true });
  add(scene, new THREE.CylinderGeometry(R.roadOut, R.roadOut, 0.14, 128, 1, true), new THREE.MeshLambertMaterial({ color: 0x8b877f, side: THREE.DoubleSide }), 0, 0.07, 0);
  add(scene, flat(new THREE.RingGeometry(82, 240, 96)), mat(0x34373f), 0, 0.02, 0);

  const paint = new THREE.MeshBasicMaterial({ color: 0xe9e6dc });
  const yellow = new THREE.MeshBasicMaterial({ color: 0xf2c83a });
  const unit = new THREE.BoxGeometry(1, 0.02, 1);

  // 다섯 갈래 길
  for (const rd of ROADS) {
    const a = deg(rd.a);
    const road = add(scene, flat(new THREE.PlaneGeometry(25, 640)), asphalt, 0, 0.15, 0, { recv: true });
    const p = polar(R.roadOut - 1 + 320, a);
    road.position.set(p.x, 0.15, p.z);
    road.rotation.y = faceOut(a);
    const mid = add(scene, flat(new THREE.PlaneGeometry(0.5, 560)), yellow, 0, 0.17, 0);
    const pm = polar(84 + 280, a);
    mid.position.set(pm.x, 0.17, pm.z);
    mid.rotation.y = faceOut(a);
  }

  // 차선 점선과 횡단보도
  const ringDash = [60.25, 64.75];
  const dashN = ringDash.length * 90 + ROADS.length * 4 * 22;
  const dashes = new THREE.InstancedMesh(unit, paint, dashN);
  let di = 0;
  for (const rr of ringDash) for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU;
    const p = polar(rr, a);
    setInst(dashes, di++, p.x, 0.012, p.z, faceOut(a) + HALF_PI, 0.18, 1, 2.0);
  }
  for (const rd of ROADS) {
    const a = deg(rd.a), tx = -Math.sin(a), tz = Math.cos(a);
    for (const off of [-8.8, -5.2, 5.2, 8.8]) for (let k = 0; k < 22; k++) {
      const c = polar(90 + k * 12, a);
      setInst(dashes, di++, c.x + tx * off, 0.17, c.z + tz * off, faceOut(a), 0.18, 1, 4);
    }
  }
  scene.add(dashes);
  const zebra = new THREE.InstancedMesh(unit, paint, ROADS.length * 21);
  let zi = 0;
  for (const rd of ROADS) {
    const a = deg(rd.a), tx = -Math.sin(a), tz = Math.cos(a), c = polar(77, a);
    for (let k = -10; k <= 10; k++) setInst(zebra, zi++, c.x + tx * k * 1.15, 0.17, c.z + tz * k * 1.15, faceOut(a), 0.6, 1, 4.2);
  }
  scene.add(zebra);

  /* ---------- 광장 바닥 ---------- */
  const PT = 2048, plazaC = document.createElement('canvas');
  plazaC.width = plazaC.height = PT;
  {
    const g = plazaC.getContext('2d'), c = PT / 2, s = PT / 2 / R.plaza; // s: 1m 당 픽셀
    g.fillStyle = '#d8d3c6'; g.fillRect(0, 0, PT, PT);
    const bands = [[48, '#c9c3b4'], [46, '#dcd7ca'], [33, '#cfc9ba'], [32, '#dcd7ca'], [17.5, '#c6bfae'], [10.8, '#e6e1d4']];
    for (const [r, col] of bands) { g.fillStyle = col; g.beginPath(); g.arc(c, c, r * s, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(90,84,70,.16)'; g.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      g.beginPath(); g.moveTo(c + Math.cos(a) * 17.5 * s, c + Math.sin(a) * 17.5 * s); g.lineTo(c + Math.cos(a) * 48 * s, c + Math.sin(a) * 48 * s); g.stroke();
    }
    for (let r = 20; r < 48; r += 3) { g.beginPath(); g.arc(c, c, r * s, 0, TAU); g.stroke(); }
    // 다섯 갈래를 가리키는 별 모양 돌길
    for (const rd of ROADS) {
      const a = deg(rd.a);
      g.save(); g.translate(c, c); g.rotate(a);
      const grad = g.createLinearGradient(12 * s, 0, 48 * s, 0);
      grad.addColorStop(0, 'rgba(58,62,74,0)'); grad.addColorStop(0.25, 'rgba(58,62,74,.85)'); grad.addColorStop(1, 'rgba(58,62,74,.95)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(12 * s, 0); g.lineTo(48 * s, -3.4 * s); g.lineTo(48 * s, 3.4 * s); g.closePath(); g.fill();
      g.restore();
    }
    g.strokeStyle = 'rgba(170,150,100,.55)'; g.lineWidth = 0.35 * s;
    g.beginPath(); g.arc(c, c, 14.2 * s, 0, TAU); g.stroke();
  }
  const plazaTex = new THREE.CanvasTexture(plazaC);
  plazaTex.colorSpace = THREE.SRGBColorSpace; plazaTex.anisotropy = 8;
  add(scene, flat(new THREE.CircleGeometry(R.plaza, 128)), new THREE.MeshLambertMaterial({ map: plazaTex }), 0, R.y, 0, { recv: true });
  add(scene, new THREE.CylinderGeometry(R.plaza, R.plaza, R.y, 128, 1, true), mat(0x9a968e), 0, R.y / 2, 0);

  // 박자에 맞춰 빛나는 바닥 조명
  // 광장 바닥의 선은 빛을 내지 않는다 (색만 있다)
  const beatMat = new THREE.MeshLambertMaterial({ color: 0x4f9aa8 });
  const beatMat2 = new THREE.MeshLambertMaterial({ color: 0xc7a25c });
  for (const rd of ROADS) {
    const a = deg(rd.a), p = polar(31.5, a);
    const line = add(scene, new THREE.BoxGeometry(0.22, 0.04, 29), beatMat, p.x, R.y + 0.02, p.z);
    line.rotation.y = faceOut(a);
  }
  add(scene, new THREE.TorusGeometry(17.5, 0.09, 6, 128), beatMat2, 0, R.y + 0.03, 0, { rx: HALF_PI });
  add(scene, new THREE.TorusGeometry(47.4, 0.11, 6, 160), beatMat, 0, R.y + 0.03, 0, { rx: HALF_PI });

  /* ---------- 잔디 구역, 나무, 벤치, 조명 기둥 ---------- */
  const lawn = mat(0x8fb651), lawnEdge = mat(0xb7b2a6);
  const trunkMat = mat(0x6b4a34), leafA = mat(0xf0bf2e, true), leafB = mat(0x3f7f52, true), leafC = mat(0xe39a26, true);
  const benchMat = mat(0x8a623e), metal = mat(0x3d4354);
  for (const [w0, w1] of WEDGES) {
    const a0 = w0 + 11, a1 = w1 - 11;
    if (a1 - a0 < 12) continue;
    add(scene, sector(35.5, 45, a0, a1, 32), lawn, 0, R.y + 0.05, 0, { recv: true });
    add(scene, sector(35.2, 35.5, a0, a1, 32), lawnEdge, 0, R.y + 0.09, 0);
    const n = Math.max(2, Math.round((a1 - a0) / 13));
    for (let i = 0; i < n; i++) {
      const a = deg(a0 + 4 + (i / Math.max(1, n - 1)) * (a1 - a0 - 8)), rr = 40.5 + (i % 2 ? 2.4 : -1.2);
      const p = polar(rr, a);
      const g = new THREE.Group();
      g.position.set(p.x, R.y, p.z);
      const h = 4.6 + rand() * 1.8, kind = rand();
      add(g, new THREE.CylinderGeometry(0.16, 0.24, h, 6), trunkMat, 0, h / 2, 0, { cast: true });
      if (kind < 0.6) {
        const crown = add(g, new THREE.IcosahedronGeometry(2.2, 0), kind < 0.3 ? leafA : leafC, 0, h + 1.2, 0, { cast: true });
        crown.scale.set(1, 1.25, 1); crown.rotation.y = rand() * 3;
      } else {
        add(g, new THREE.ConeGeometry(2.1, 2.0, 7), leafB, 0, h + 0.2, 0, { cast: true });
        add(g, new THREE.ConeGeometry(1.5, 1.7, 7), leafB, 0, h + 1.3, 0, { cast: true });
        add(g, new THREE.ConeGeometry(0.9, 1.4, 7), leafB, 0, h + 2.2, 0, { cast: true });
      }
      // 광장 둘레의 나무는 치웠다 (난수 순서는 그대로 두어 다른 배치가 바뀌지 않게 한다)
    }
    for (const off of [0.28, 0.72]) {
      const a = deg(a0 + (a1 - a0) * off), p = polar(34.4, a);
      const g = new THREE.Group();
      g.position.set(p.x, R.y, p.z); g.rotation.y = faceCenter(a);
      add(g, new THREE.BoxGeometry(3.4, 0.12, 0.6), benchMat, 0, 0.46, 0, { cast: true });
      for (const sx of [-1.4, 1.4]) add(g, new THREE.BoxGeometry(0.1, 0.46, 0.5), metal, sx, 0.23, 0);
      scene.add(g);
      world.obstacles.push({ x: p.x, z: p.z, r: 1.1 });
      (world.benches ||= []).push(g);
    }
  }
  const fallen = new THREE.InstancedMesh(new THREE.CircleGeometry(0.16, 5).rotateX(-HALF_PI), new THREE.MeshLambertMaterial({ color: 0xf2c236 }), 260);
  for (let i = 0; i < 260; i++) {
    const a = rand() * TAU, rr = 33 + rand() * 13;
    setInst(fallen, i, Math.cos(a) * rr, R.y + 0.07, Math.sin(a) * rr, rand() * 3);
  }
  // 나무를 치웠으므로 낙엽도 놓지 않는다

  // 높은 조명 기둥 (사람 키와 탑 높이를 가늠하게 하는 기준, 높이 9m)
  const lampGlow = glowMat(0xffe6bf, 2.4, 0.15, 0xfff3d8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.17;
    if (ROADS.some((r) => Math.abs(angDiff(a, deg(r.a))) < deg(7))) continue;
    const p = polar(46.2, a);
    const g = new THREE.Group();
    g.position.set(p.x, R.y, p.z); g.rotation.y = faceCenter(a);
    add(g, new THREE.CylinderGeometry(0.09, 0.14, 9, 8), metal, 0, 4.5, 0, { cast: true });
    add(g, new THREE.BoxGeometry(0.1, 0.1, 2.2), metal, 0, 8.95, 1.0);
    add(g, new THREE.BoxGeometry(0.5, 0.12, 0.9), lampGlow, 0, 8.86, 1.9);
    scene.add(g);
    world.obstacles.push({ x: p.x, z: p.z, r: 0.35 });
    (world.lampPosts ||= []).push(g);
  }
  for (let i = 0; i < 5; i++) {
    const p = polar(27, (i / 5) * TAU + 0.6);
    const L = new THREE.PointLight(0xffd6a0, 0, 48, 1.7);
    L.position.set(p.x, 7, p.z);
    scene.add(L);
    world.lampLights.push(L);
  }

  /* ---------- 바깥 보도의 가로수와 가로등 ---------- */
  const sideSlots = [];
  for (let d = 0; d < 360; d += 7.5) {
    if (ROADS.some((r) => Math.abs(angDiff(deg(d), deg(r.a))) < deg(12.5))) continue;
    sideSlots.push(deg(d));
  }
  const sTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 4.4, 6), trunkMat, sideSlots.length);
  const sCrown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 0), leafA, sideSlots.length);
  const sPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), metal, sideSlots.length);
  const sHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), lampGlow, sideSlots.length);
  sideSlots.forEach((a, i) => {
    const p = polar(74.5, a), q = polar(72.4, a + deg(3.6));
    setInst(sTrunk, i, p.x, 2.34, p.z);
    setInst(sCrown, i, p.x, 5.6, p.z, rand() * 3, 1, 1.2, 1);
    setInst(sPole, i, q.x, 3.64, q.z);
    setInst(sHead, i, q.x, 7.2, q.z);
    world.obstacles.push({ x: p.x, z: p.z, r: 0.4 }, { x: q.x, z: q.z, r: 0.25 });
  });
  scene.add(sTrunk, sCrown, sPole, sHead);

  /* ---------- 길 건너 거리: 다섯 갈래 길을 따라 난 인도 (걸어서 갈 수 있다) ---------- */
  {
    const curbMat = mat(0x8b877f), stripMat = mat(0xc4beb1), planter = mat(0x5a5f6a);
    const LEN = 132, MID = 82 + LEN / 2;
    const slots = [];
    for (const rd of ROADS) {
      const a = deg(rd.a), ux = Math.cos(a), uz = Math.sin(a), tx = -Math.sin(a), tz = Math.cos(a);
      for (const side of [-1, 1]) {
        const off = side * 15.5;
        const strip = add(scene, new THREE.BoxGeometry(6, 0.29, LEN), stripMat, ux * MID + tx * off, 0.145, uz * MID + tz * off, { recv: true });
        strip.rotation.y = faceOut(a);
        const curb = add(scene, new THREE.BoxGeometry(0.3, 0.31, LEN), curbMat, ux * MID + tx * side * 12.6, 0.155, uz * MID + tz * side * 12.6);
        curb.rotation.y = faceOut(a);
        for (let k = 0; k < 11; k++) slots.push([ux * (90 + k * 11.5) + tx * side * 17.2, uz * (90 + k * 11.5) + tz * side * 17.2, k]);
        // 거리 끝: 화단으로 막아 걸어갈 수 있는 끝을 알려 준다
        const end = add(scene, new THREE.BoxGeometry(6, 0.7, 1.2), planter, ux * 213.5 + tx * off, 0.5, uz * 213.5 + tz * off);
        end.rotation.y = faceOut(a);
      }
    }
    const trees = slots.filter((s) => s[2] % 2 === 0), lamps = slots.filter((s) => s[2] % 2 === 1);
    const tT = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 4.4, 6), trunkMat, trees.length);
    const tC = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 0), leafA, trees.length);
    trees.forEach(([x, z], i) => { setInst(tT, i, x, 2.5, z); setInst(tC, i, x, 5.8, z, rand() * 3, 1, 1.2, 1); });
    const lP = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), metal, lamps.length);
    const lH = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), lampGlow, lamps.length);
    lamps.forEach(([x, z], i) => { setInst(lP, i, x, 3.8, z); setInst(lH, i, x, 7.35, z); });
    scene.add(tT, tC, lP, lH);
    for (const [x, z] of slots) world.obstacles.push({ x, z, r: 0.4 });
  }

  /* ---------- 방면 표지 (교통의 요지) ---------- */
  for (const rd of ROADS) {
    const a = deg(rd.a);
    const g = new THREE.Group();
    const p = polar(88, a);
    g.position.set(p.x, 0.15, p.z);
    g.rotation.y = faceCenter(a);
    for (const sx of [-13.2, 13.2]) {
      add(g, new THREE.CylinderGeometry(0.22, 0.26, 9.4, 8), metal, sx, 4.7, 0);
      const w = new THREE.Vector3(sx, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
      world.obstacles.push({ x: w.x, z: w.z, r: 0.4 });
    }
    add(g, new THREE.BoxGeometry(26.8, 0.5, 0.5), metal, 0, 9.3, 0);
    const { g: cg, t } = canvasTex(1024, 256);
    cg.fillStyle = '#12703f'; cg.fillRect(0, 0, 1024, 256);
    cg.strokeStyle = '#fff'; cg.lineWidth = 8; cg.strokeRect(10, 10, 1004, 236);
    cg.fillStyle = '#fff'; cg.textBaseline = 'middle';
    cg.textAlign = 'left'; cg.font = `120px ${DISPLAY_FONT}`; cg.fillText('↑', 40, 132);
    cg.font = `104px ${DISPLAY_FONT}`; cg.fillText(rd.to, 150, 96);
    cg.fillStyle = '#ffe36a'; cg.font = `64px ${DISPLAY_FONT}`; cg.fillText(rd.name, 154, 198);
    add(g, new THREE.BoxGeometry(11.4, 3.0, 0.2), metal, 6.2, 8.6, 0.2);
    add(g, new THREE.PlaneGeometry(11.2, 2.8), signMat(t, 0.95, 1.25), 6.2, 8.6, 0.32);
    scene.add(g);
  }

  /* ---------- 빌딩 숲 ---------- */
  const facade = makeFacades(rand);
  const roofMat = mat(0x4a4e58);
  const lobby = [glowMat(0xffe7c0, 1.5, 0.3, 0x8a8576), glowMat(0xd9efff, 1.4, 0.3, 0x7b8794)];
  const redLight = glowMat(0xff2a2a, 4, 0.6, 0x330000);
  const edgeCols = [0x58e6ff, 0xff5fa8, 0xffc46a, 0xffffff];
  const edges = edgeCols.map((c) => ({ mat: glowMat(c, 2.6, 0.12, 0x20242c), list: [] }));
  const screens = [];
  const Y = new THREE.Vector3(0, 1, 0);

  function uvBox(w, h, d, colsW, colsD, rowsN) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4);
      if (face === 2 || face === 3) { uv.setXY(i, 0.01, 0.01); continue; }
      uv.setXY(i, uv.getX(i) * (face < 2 ? colsD : colsW) / 4, uv.getY(i) * rowsN / 8);
    }
    return g;
  }
  function tower(a, rc, w, h, d, front) {
    const g = new THREE.Group();
    const p = polar(rc, a);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = faceCenter(a);
    add(g, uvBox(w, h, d, Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(d / 3)), Math.max(2, Math.round(h / 3.6))), facade[Math.floor(rand() * facade.length)], 0, h / 2, 0);
    add(g, new THREE.BoxGeometry(w + 0.5, 0.6, d + 0.5), roofMat, 0, h + 0.3, 0);
    if (rand() < 0.45) add(g, new THREE.BoxGeometry(w * 0.45, 4 + rand() * 6, d * 0.45), roofMat, 0, h + 3, 0);
    if (h > 120) add(g, new THREE.SphereGeometry(0.7, 8, 6), redLight, w / 2 - 1, h + 1.2, 0);
    if (front) add(g, new THREE.PlaneGeometry(w - 1.2, 4.2), lobby[Math.floor(rand() * 2)], 0, 2.5, d / 2 + 0.06);
    if (rand() < 0.5) {
      const e = edges[Math.floor(rand() * edges.length)];
      for (const sx of [-1, 1]) {
        const v = new THREE.Vector3(sx * (w / 2 + 0.05), h / 2, d / 2 + 0.05).applyAxisAngle(Y, g.rotation.y).add(g.position);
        e.list.push([v.x, v.y, v.z, h]);
      }
    }
    g.userData.tower = { w, h, d, front, shell: g.children.slice() };   // js/models.js 가 이 자리에 3D 건물을 세운다
    (world.towers ||= []).push(g);
    scene.add(g);
    return g;
  }

  const rowDefs = [[94, 40, 96], [121, 70, 150], [152, 100, 195], [188, 80, 160]];
  WEDGES.forEach(([w0, w1], wi) => {
    rowDefs.forEach(([rr, hMin, hMax], k) => {
      const margin = Math.asin(Math.min(0.9, 21 / rr));
      const s = deg(w0) + margin, e = deg(w1) - margin, arc = (e - s) * rr;
      if (arc < 16) return;
      const n = Math.max(1, Math.floor(arc / 26));
      const slot = arc / n;
      const midJ = Math.floor(n / 2);
      for (let j = 0; j < n; j++) {
        const a = s + ((j + 0.5) * slot) / rr;
        let w = Math.min(30, slot - 3.5 - rand() * 3), d = 17 + rand() * 7, h = hMin + rand() * (hMax - hMin);
        const isScreen = k === 0 && j === midJ;
        if (isScreen) { w = Math.min(28, slot - 3); h = Math.max(h, 78); d = 22; }
        const g = tower(a, rr + (k === 0 ? 0 : (rand() - 0.5) * 6), w, h, d, k === 0);
        if (isScreen) { g.userData.tower.screen = true; screens.push(makeScreen(g, d / 2, Math.min(w - 3, 20), 30, wi)); }
      }
    });
  });
  for (const rd of ROADS) for (let k = 0; k < 9; k++) for (const side of [-1, 1]) {
    const a = deg(rd.a), c = polar(230 + k * 34, a);
    const off = side * (25 + rand() * 6), h = 40 + rand() * 120;
    const g = new THREE.Group();
    g.position.set(c.x - Math.sin(a) * off, 0, c.z + Math.cos(a) * off);
    g.rotation.y = faceOut(a);
    add(g, uvBox(22, h, 28, 7, 9, Math.round(h / 3.6)), facade[Math.floor(rand() * facade.length)], 0, h / 2, 0);
    g.userData.tower = { w: 22, h, d: 28, far: true, shell: g.children.slice() };
    (world.towers ||= []).push(g);
    scene.add(g);
  }
  for (const e of edges) {
    if (!e.list.length) continue;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 1, 0.35), e.mat, e.list.length);
    e.list.forEach(([x, y, z, h], i) => setInst(im, i, x, y, z, 0, 1, h, 1));
    scene.add(im);
    (world.neon ||= []).push(im);
  }

  /* ---------- 먼 풍경: 산, 송신탑, 바다, 다리 ---------- */
  const mtn = [mat(0x3d5c55, true), mat(0x34524f, true), mat(0x466659, true)];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU + (rand() - 0.5) * 0.08;
    if (Math.abs(angDiff(a, deg(95))) < deg(13)) continue;
    const rr = 560 + rand() * 120, h = 110 + rand() * 130;
    const m = add(scene, new THREE.ConeGeometry(130 + rand() * 110, h, 6 + Math.floor(rand() * 3)), mtn[i % 3], 0, 0, 0);
    const p = polar(rr, a);
    m.position.set(p.x, h / 2 - 6, p.z);
    m.rotation.y = rand() * 3; m.scale.z = 0.8 + rand() * 0.5;
  }
  {
    const p = polar(600, deg(318));
    const g = new THREE.Group();
    g.position.set(p.x, 190, p.z);
    add(g, new THREE.ConeGeometry(80, 60, 6), mtn[1], 0, -20, 0);
    add(g, new THREE.CylinderGeometry(1.4, 3.6, 70, 4), mat(0xd9d9d9), 0, 40, 0);
    world.blink = add(g, new THREE.SphereGeometry(3.4, 8, 6), redLight, 0, 78, 0);
    scene.add(g);
  }
  const seaMat = new THREE.MeshLambertMaterial({ color: 0x2f73a8 });
  add(scene, sector(470, 1250, 83, 107, 8), seaMat, 0, -0.3, 0);
  {
    const a = deg(95), g = new THREE.Group(), p = polar(640, a);
    g.position.set(p.x, 0, p.z); g.rotation.y = faceCenter(a);
    const bm = mat(0xdfe5ea);
    add(g, new THREE.BoxGeometry(520, 4, 14), bm, 0, 38, 0);
    for (const tx of [-60, 60]) add(g, new THREE.BoxGeometry(8, 150, 8), bm, tx, 75, 0);
    const pts = [];
    for (let x = -260; x <= 260; x += 10) {
      const ax = Math.abs(x);
      pts.push(new THREE.Vector3(x, ax <= 60 ? 42 + 100 * Math.pow(ax / 60, 2) : 42 + 100 * Math.pow((260 - ax) / 200, 2), 0));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xdfe5ea })));
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(2, 6, 4), glowMat(0xfff0c0, 4, 0.2, 0xffffff), pts.length);
    pts.forEach((v, i) => setInst(bulbs, i, v.x, v.y, 0));
    g.add(bulbs);
    scene.add(g);
  }

  /* ---------- 구름 ---------- */
  const clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false });
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) add(g, new THREE.IcosahedronGeometry(22 + rand() * 18, 1), cloudMat, (k - 1.5) * 30 + rand() * 10, rand() * 8, rand() * 20).scale.y = 0.42;
    clouds.push({ g, a: rand() * TAU, r: 380 + rand() * 420, y: 260 + rand() * 120, sp: 0.003 + rand() * 0.003 });
    scene.add(g);
  }

  /* ---------- 시간대 ---------- */
  const cur = {
    top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), hemiS: new THREE.Color(), hemiG: new THREE.Color(), fog: new THREE.Color(),
    sunI: 2, hemiI: 1, night: 0, exp: 1, bloom: 0.1, lamp: 0, dir: new THREE.Vector3(),
  };
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  const mix = { a: 'night', b: 'night', k: 0 };   // 두 시간대 사이의 어디쯤인지
  function blend(k) {
    const A = TOD[mix.a], B = TOD[mix.b], m = mix.k;
    for (const key of ['top', 'mid', 'bot', 'sun', 'hemiS', 'hemiG', 'fog']) cur[key].lerp(tmpC.setHex(A[key]).lerp(tmpC2.setHex(B[key]), m), k);
    for (const key of ['sunI', 'hemiI', 'night', 'exp', 'bloom', 'lamp']) cur[key] = lerp(cur[key], lerp(A[key], B[key], m), k);
    cur.dir.lerp(tmpV.set(...A.dir).lerp(tmpV2.set(...B.dir), m), k);
    skyU.top.value.copy(cur.top); skyU.mid.value.copy(cur.mid); skyU.bot.value.copy(cur.bot);
    hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemiI;
    sun.color.copy(cur.sun); sun.intensity = cur.sunI;
    sun.position.copy(cur.dir).normalize().multiplyScalar(200);
    scene.fog.color.copy(cur.fog);
    starMat.opacity = Math.max(0, cur.night - 0.55) * 2;
    for (const L of world.lampLights) L.intensity = cur.lamp * (L.userData.k || 60);
    seaMat.color.copy(cur.mid).lerp(tmpC.setHex(0x2a5f8f), 0.62);
    applyNight(cur.night);
  }
  /** 시간대 a 에서 b 로 k(0~1)만큼 넘어간 상태로 맞춘다 */
  world.setMix = (a, b, k, instant = false) => { mix.a = a; mix.b = b; mix.k = k; world.tod = k < 0.5 ? a : b; if (instant) blend(1); };
  world.setTime = (name, instant = false) => world.setMix(name, name, 0, instant);
  world.cur = cur;
  blend(1);

  /* ---------- 빌딩 전광판 ---------- */
  let tAll = 0, galleryT = 0, galleryI = 0, tickT = 0, galleryN = 0;
  const kinds = ['gallery', 'eq', 'ticker', 'gallery', 'eq'];
  screens.forEach((s, i) => { s.kind = kinds[i % kinds.length]; });
  function drawGallery(s, item) {
    const g = s.g, W = s.c.width, H = s.c.height;
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#10131f'); grad.addColorStop(1, '#232a4d');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    if (item) {
      g.fillStyle = item.bg || '#e8e3d6';
      g.fillRect(24, 24, W - 48, W - 48);
      try { g.drawImage(item.img, 24, 24, W - 48, W - 48); } catch (e) { /* 아직 불러오는 중 */ }
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.font = `48px ${DISPLAY_FONT}`; g.fillText(item.title || '무제', 28, W + 34);
      g.fillStyle = '#58e6ff'; g.font = `32px ${DISPLAY_FONT}`; g.fillText(item.by || '오늘의 그림', 28, W + 92);
    }
    s.t.needsUpdate = true;
  }
  function drawTicker(s, beat) {
    const g = s.g, W = s.c.width, H = s.c.height;
    g.fillStyle = '#0b0e1a'; g.fillRect(0, 0, W, H);
    const d = new Date();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffc46a'; g.font = `150px ${DISPLAY_FONT}`;
    g.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, W / 2, 150);
    g.fillStyle = '#58e6ff'; g.font = `58px ${DISPLAY_FONT}`; g.fillText('BUSAN · 서면', W / 2, 280);
    // 소식 자리: feeds.js 가 주는 목록을 차례로 보여 준다 (지금은 자리 표시 문구)
    const news = world.news && world.news.length ? world.news[Math.floor(tAll / 7) % world.news.length] : null;
    g.fillStyle = '#ff5fa8'; g.font = `40px ${DISPLAY_FONT}`;
    g.fillText(news ? news.tag : '광장', W / 2, 372);
    g.fillStyle = '#fff'; g.font = `52px ${DISPLAY_FONT}`;
    const yy = wrapText(g, news ? news.title : world.ticker, W / 2, 450, W - 60, 64, 2);
    g.fillStyle = '#c9cfe6'; g.font = `38px ${DISPLAY_FONT}`;
    wrapText(g, news ? news.body : '', W / 2, yy + 16, W - 60, 50, 2);
    if (news && news.source) { g.fillStyle = '#8e97b8'; g.font = `28px ${DISPLAY_FONT}`; g.fillText('출처: ' + news.source, W / 2, H - 130); }
    g.fillStyle = `rgba(255,95,168,${0.35 + beat * 0.65})`;
    g.beginPath(); g.arc(W / 2, H - 70, 22 + beat * 16, 0, TAU); g.fill();
    s.t.needsUpdate = true;
  }
  function drawEq(s, levels) {
    const g = s.g, W = s.c.width, H = s.c.height, n = levels.length, bw = W / n;
    g.fillStyle = '#080a14'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const cells = Math.round(Math.min(1, levels[i]) * 22);
      for (let k = 0; k < cells; k++) {
        g.fillStyle = `hsl(${190 + k * 7 + i * 4},90%,${50 + k}%)`;
        g.fillRect(i * bw + 1, H - (k + 1) * (H / 23), bw - 2, H / 23 - 1);
      }
    }
    s.t.needsUpdate = true;
  }
  world.screens = screens;

  world.update = (dt, music) => {
    tAll += dt;
    blend(Math.min(1, dt * 1.6));
    for (const c of clouds) {
      c.a += c.sp * dt;
      c.g.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
      c.g.rotation.y = -c.a;
    }
    if (world.blink) world.blink.visible = (tAll % 1.6) < 0.8;
    const level = music ? music.level : 0;


    galleryT -= dt; tickT -= dt;
    if (world.gallery.length !== galleryN) { galleryN = world.gallery.length; galleryT = 0; }      // 그림이 늦게 읽혀 들어오면 바로 다시 건다 (R08: 처음 몇 초 빈 판으로 보이던 것)
    const doGallery = galleryT <= 0, doTick = tickT <= 0;
    if (doGallery) { galleryT = 5; galleryI++; }
    if (doTick) tickT = 0.12;
    screens.forEach((s, i) => {
      if (s.kind === 'gallery' && doGallery) drawGallery(s, world.gallery.length ? world.gallery[(galleryI + i) % world.gallery.length] : null);
      if (s.kind === 'ticker' && doTick) drawTicker(s, level);
      if (s.kind === 'eq' && music) drawEq(s, music.eq);
    });
  };
  return world;
}

/* 유리 외벽: 낮 무늬와 밤에 켜지는 창 */
function makeFacades(rand) {
  const pal = [
    ['#5d7f9c', '#243a52'], ['#3d4b62', '#18222f'], ['#7fa3b5', '#2f4c5a'], ['#8d97a6', '#3b4654'],
    ['#2f3a4c', '#131b27'], ['#a8b6c2', '#4b5a68'], ['#6b6f86', '#272a3c'], ['#4f7a7c', '#1d3436'],
  ];
  /* 밤의 창: 따뜻한 불빛이 가득한 도시. 건물마다 빛의 온도를 조금씩 달리해 단조롭지 않게 하되, 알록달록하게 칠하지는 않는다 */
  const warm = ['#ffd890', '#ffe9c0', '#ffc98a', '#fff3d6'], cool = ['#dfefff', '#ffffff', '#ffe9c0', '#cfe6ff'];
  return pal.map(([wall, win], idx) => {
    const day = document.createElement('canvas'); day.width = 128; day.height = 256;
    const emi = document.createElement('canvas'); emi.width = 128; emi.height = 256;
    const g = day.getContext('2d'), e = emi.getContext('2d');
    g.fillStyle = wall; g.fillRect(0, 0, 128, 256);
    e.fillStyle = '#000'; e.fillRect(0, 0, 128, 256);
    const lit = idx % 3 === 2 ? cool : warm, fill = 0.6 + (idx % 4) * 0.06;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const x = c * 32 + 2, y = r * 32 + 3;
      g.fillStyle = win; g.fillRect(x, y, 28, 25);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, 28, 6);
      if (rand() < fill) { e.fillStyle = lit[Math.floor(rand() * lit.length)]; e.globalAlpha = 0.55 + rand() * 0.45; e.fillRect(x, y, 28, 25); e.globalAlpha = 1; }
    }
    const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const m = new THREE.MeshLambertMaterial({ map: mk(day), emissiveMap: mk(emi), emissive: 0xffffff, emissiveIntensity: 0 });
    env.glow.push({ m, base: 1.12, day: 0 });       // 창빛이 번져 보일 만큼 밝게
    return m;
  });
}

/* 건물 앞면의 큰 전광판 */
function makeScreen(group, z, w, h, index) {
  const eq = index % 5 === 1 || index % 5 === 4;
  const { c, g, t } = canvasTex(eq ? 96 : 512, eq ? 144 : 768);
  if (eq) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  g.fillStyle = '#0b0e1a'; g.fillRect(0, 0, c.width, c.height);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 1, h + 1, 0.6), new THREE.MeshLambertMaterial({ color: 0x0f1116 }));
  frame.position.set(0, 14 + h / 2, z + 0.3);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat(t, 0.95, 1.5));
  scr.position.set(0, 14 + h / 2, z + 0.62);
  group.add(frame, scr);
  return { c, g, t, kind: 'gallery' };
}
