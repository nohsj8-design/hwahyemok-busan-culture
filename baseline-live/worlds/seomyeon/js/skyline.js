import * as THREE from 'three';

/**
 * 먼 스카이라인 파노라마 (기본. 주소에 ?sky=off 를 붙이면 끄고 예전처럼 상자로 그린다).
 * 이 광장은 늘 밤이라(main.js timeUpdate) 시간 때문에 다시 찍을 일은 없다.
 *
 * 생각: 찍는 자리에서 R_FAR 넘게 떨어진 건물을 '진짜 3D 모델 + 구운 그늘 + 반사'로 잠깐 바꿔 고화질로 찍어 두고,
 * 그 자리를 둘러싼 원통(반지름 R_CYL)에 입혀 그 건물들 대신 보여 준다. 실행 중에는 원통 하나만 그린다.
 *
 * 2판:
 *   1) 선명도: 45도에 640 → 1024점. 위쪽은 56도까지 찍던 것을 실제 건물 높이에 맞춰 40도까지만 (빈 하늘을 찍느라 쓰던 메모리를 해상도로 돌린다).
 *      저장은 반정밀도(한 점 8바이트) 대신 8비트(4바이트)에 밝기를 반으로 담아 원통에서 두 배로 되살린다 (창 불빛의 번짐 유지).
 *      한 칸씩 작은 반정밀도 그림에 찍어 8비트 큰 그림으로 옮기므로, 찍는 순간에도 그래픽 메모리가 크게 튀지 않는다. 결과 약 42MB (예전 53MB).
 *   2) 찍는 높이 6m → 3m (사람 눈·뒤따르는 카메라 높이에 가깝게. 건물 밑동이 어긋나 보이던 것).
 *   3) 다시 찍기: 사람이 찍은 자리에서 RECAPTURE m 넘게 벗어나면(거리 따라 멀리 걸어가면) 그 자리에서 다시 찍는다.
 *      가까워진 건물은 원래대로(3D/상자) 되돌리고, 새 자리에서 먼 건물만 다시 그림으로 바꾼다. 원통도 새 자리로 옮긴다.
 *
 * 찍는 법: 찍는 자리(높이 CAP_Y)에서 45도씩 여덟 방향을 찍어 그림 한 장(4×2 칸)에 모은다.
 * 원통의 각 점은 찍은 자리에서 본 방향으로 알맞은 칸의 알맞은 자리를 찾아 읽는다.
 */
export const PANO_ON = new URLSearchParams(location.search).get('sky') !== 'off';
const R_FAR = 135;      // 찍는 자리에서 이보다 먼 건물을 파노라마로
const R_CYL = 260;      // 원통 반지름 (먼 건물들의 대략 가운데 거리)
const CAP_Y = 3;        // 찍는 높이
const TW = 1024;        // 한 칸 폭 (45도) — 1도에 약 23점
const RECAPTURE = 60;   // 찍은 자리에서 이만큼 벗어나면 다시 찍는다
const TAN_H = Math.tan(Math.PI / 8), TAN_B = Math.tan(-10 * Math.PI / 180), TAN_T = Math.tan(40 * Math.PI / 180);
const TH = Math.round(TW * (TAN_T - TAN_B) / (2 * TAN_H));
const G = 4, AW = 4 * (TW + 2 * G), AH = 2 * (TH + 2 * G);
const LAYER = 5;

let built = null;

export function buildSkyline(renderer, scene, parts) {
  if (!PANO_ON) return null;
  const atlas = new THREE.WebGLRenderTarget(AW, AH, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const tile = new THREE.WebGLRenderTarget(TW, TH, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  // 칸을 큰 그림으로 옮기는 판 (밝기 반으로)
  const copyScene = new THREE.Scene(), copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: tile.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv); gl_FragColor = vec4(min(c.rgb * 0.5, vec3(1.0)), c.a); }',
  })));

  const center = new THREE.Vector3(0, CAP_Y, 0);
  const geo = new THREE.CylinderGeometry(R_CYL, R_CYL, 520, 96, 1, true).translate(0, 520 / 2 - 30, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPano: { value: atlas.texture }, uC: { value: center }, uTan: { value: new THREE.Vector3(TAN_H, TAN_B, TAN_T) }, uTile: { value: new THREE.Vector4(TW, TH, G, 0) }, uSize: { value: new THREE.Vector2(AW, AH) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uPano; uniform vec3 uC; uniform vec3 uTan; uniform vec4 uTile; uniform vec2 uSize; varying vec3 vW;
      void main(){
        vec3 d = normalize(vW - uC);
        float az = atan(d.z, d.x); if (az < 0.0) az += 6.2831853;
        float i = floor(mod(az + 0.3926991, 6.2831853) / 0.7853982);
        float a = i * 0.7853982;
        vec3 f = vec3(cos(a), 0.0, sin(a)), rgt = vec3(-sin(a), 0.0, cos(a));
        float fz = dot(d, f); if (fz <= 0.0) discard;
        vec2 t = vec2(dot(d, rgt), d.y) / fz;
        vec2 l = vec2((t.x + uTan.x) / (2.0 * uTan.x), (t.y - uTan.y) / (uTan.z - uTan.y));
        if (l.y < 0.0 || l.y > 1.0) discard;
        float col = mod(i, 4.0), row = floor(i / 4.0);
        vec2 px = vec2(col * (uTile.x + 2.0 * uTile.z) + uTile.z + clamp(l.x, 0.001, 0.999) * uTile.x, row * (uTile.y + 2.0 * uTile.z) + uTile.z + l.y * uTile.y);
        vec4 c = texture2D(uPano, px / uSize);
        if (c.a < 0.004) discard;
        c.rgb *= 2.0;      // 8비트에 반으로 담은 밝기를 되살린다
        gl_FragColor = c;      // 빈 곳이 (0,0,0,0) 이라 미리 곱한 알파로 섞는다 (가장자리에 검은 테가 생기지 않게)
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const cyl = new THREE.Mesh(geo, mat); cyl.name = 'skyline-pano'; cyl.frustumCulled = false; cyl.renderOrder = -1;
  scene.add(cyl);

  let hidden = [];      // 파노라마가 대신 그리는 동안 숨긴 것: [묶음, 번호, 원래 자리]
  const tmp = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function restore() {
    for (const [b, k, mm] of hidden) { b.setMatrixAt(k, mm); b.instanceMatrix.needsUpdate = true; }
    hidden = [];
    for (const a of parts.autos) a.pano = false;      // 3D/먼 모양 고르기는 models.js 가 다음 장면에 다시 한다
  }
  function capture(cx, cz) {
    const t0 = performance.now();
    restore();
    center.set(cx, CAP_Y, cz);
    cyl.position.set(cx, 0, cz);
    const far2 = R_FAR * R_FAR;
    const isFar = (obj) => { obj.updateWorldMatrix(true, false); tmp.setFromMatrixPosition(obj.matrixWorld); const dx = tmp.x - cx, dz = tmp.z - cz; return dx * dx + dz * dz > far2; };

    // 1) 찍을 것만 LAYER 에 올린다: 먼 건물의 3D 모델과 모든 조명
    const temps = [], farAutos = [], restoreVis = [];
    for (const f of parts.farList) {
      if (!isFar(f.inner)) continue;
      const m = new THREE.Mesh(f.M.near, f.M.material);      // 상자 대신 진짜 모델을 잠깐 세운다
      m.layers.enable(LAYER); f.inner.add(m); temps.push(m);
    }
    for (const a of parts.autos) {
      if (!isFar(a.nearMesh)) continue;
      farAutos.push(a); restoreVis.push([a.nearMesh, a.nearMesh.visible]);
      a.nearMesh.visible = true; a.nearMesh.layers.enable(LAYER);
    }
    const lights = []; scene.traverse((o) => { if (o.isLight) { o.layers.enable(LAYER); lights.push(o); } });

    // 2) 여덟 방향: 한 칸씩 작은 반정밀도 그림에 찍고 큰 그림의 제자리로 옮긴다
    const cam = new THREE.PerspectiveCamera(); cam.layers.set(LAYER);
    const near = 8, farD = 2400;
    cam.projectionMatrix.makePerspective(-TAN_H * near, TAN_H * near, TAN_T * near, TAN_B * near, near, farD);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    const bg = scene.background, shadowAuto = renderer.shadowMap.autoUpdate, prevAuto = renderer.autoClear;
    scene.background = null; renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(atlas); renderer.clear();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      cam.position.copy(center); cam.up.set(0, 1, 0);
      cam.lookAt(center.x + Math.cos(a), center.y, center.z + Math.sin(a));
      cam.updateMatrixWorld();
      renderer.setRenderTarget(tile); renderer.clear(); renderer.render(scene, cam);
      const col = i % 4, row = Math.floor(i / 4), x = col * (TW + 2 * G) + G, y = row * (TH + 2 * G) + G;
      atlas.viewport.set(x, y, TW, TH); atlas.scissor.set(x, y, TW, TH); atlas.scissorTest = true;
      renderer.setRenderTarget(atlas); renderer.autoClear = false; renderer.render(copyScene, copyCam); renderer.autoClear = prevAuto;
    }
    atlas.scissorTest = false; atlas.viewport.set(0, 0, AW, AH); atlas.scissor.set(0, 0, AW, AH);
    renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA);
    scene.background = bg; renderer.shadowMap.autoUpdate = shadowAuto;

    // 3) 찍은 뒤: 임시 모델은 치우고, 파노라마가 대신 그릴 건물은 숨긴다
    for (const m of temps) m.parent.remove(m);
    for (const [m, v] of restoreVis) { m.visible = v; m.layers.disable(LAYER); }
    for (const l of lights) l.layers.disable(LAYER);
    for (const a of farAutos) { a.pano = true; a.nearMesh.visible = false; a.farMesh.visible = false; }
    // 상자 묶음: 먼 것만 숨긴다 (가까운 것과 같은 묶음일 수 있어 개별로 크기 0, 원래 자리는 기억해 두었다가 다시 찍을 때 되돌린다)
    for (const f of parts.farList) {
      if (!isFar(f.inner)) continue;
      const b = f.batch; f.inner.updateWorldMatrix(true, false);
      for (let k = 0; k < b.count; k++) { const mm = new THREE.Matrix4(); b.getMatrixAt(k, mm); if (mm.equals(f.inner.matrixWorld)) { hidden.push([b, k, mm]); b.setMatrixAt(k, zero); b.instanceMatrix.needsUpdate = true; } }
    }
    built.ms = Math.round(performance.now() - t0); built.temps = temps.length; built.autos = farAutos.length; built.captures++;
  }

  built = { cyl, rt: atlas, size: [AW, AH], ms: 0, temps: 0, autos: 0, captures: 0, center,
    /** 매 장면: 찍은 자리에서 멀리 벗어났으면 지금 자리에서 다시 찍는다 */
    update(p) { const dx = p.x - center.x, dz = p.z - center.z; if (dx * dx + dz * dz > RECAPTURE * RECAPTURE) capture(Math.abs(p.x) + Math.abs(p.z) < RECAPTURE * 0.7 ? 0 : p.x, Math.abs(p.x) + Math.abs(p.z) < RECAPTURE * 0.7 ? 0 : p.z); },
    recapture: (x = 0, z = 0) => capture(x, z),
  };
  capture(0, 0);
  return built;
}
