import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { deg } from './util.js?v=5c021a3066af';

/**
 * 밤 분위기 마감. 맵의 물건은 건드리지 않고 빛과 하늘만 더한다.
 *  1) 가로등 아래 바닥의 따뜻한 빛 웅덩이
 *  2) 밤하늘: 중앙대로(동래 방면) 끝에 낮게 뜬 달, 지평선에 번지는 도시의 빛, 각진 구름 숨기기
 *  3) 화면 가장자리를 살짝 어둡게 (시선이 가운데로 모인다)
 * world.js 는 고치지 않았다. 주소에 ?mood=off 를 붙이면 끄고 예전 모습으로 본다.
 * 부산탑에는 아무 빛도 더하지 않는다.
 */
const ON = new URLSearchParams(location.search).get('mood') !== 'off';

/* ---------- 1) 가로등 빛 웅덩이 ---------- */
function lightPools(scene, world) {
  const spots = [];      // [x, 바닥 높이, z, 반지름]
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    // 인도의 둥근 가로등 머리 (여러 개를 한 번에 그리는 반지름 0.3 의 공). 머리 높이에서 기둥 길이를 빼면 바닥이다
    if (o.isInstancedMesh && o.geometry.type === 'SphereGeometry' && Math.abs(o.geometry.parameters.radius - 0.3) < 1e-3) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); v.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); spots.push([v.x, v.y - 7.06, v.z, 6.5]); }
    }
  });
  for (const g of world.lampPosts || []) { v.set(0, 0, 1.9); g.localToWorld(v); spots.push([v.x, g.position.y, v.z, 9]); }      // 광장의 높은 가로등: 등은 기둥에서 안쪽으로 1.9m
  if (!spots.length) return;

  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g2 = c.getContext('2d'), gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), color: 0xffb870, opacity: 0.2, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, spots.length);
  const q = new THREE.Quaternion(), s = new THREE.Vector3();
  spots.forEach(([x, y, z, r], i) => { m4.compose(v.set(x, y + 0.04, z), q, s.set(r, 1, r)); pools.setMatrixAt(i, m4); });
  pools.renderOrder = 1;
  pools.frustumCulled = false;
  scene.add(pools);
}

/* ---------- 2) 밤하늘 ---------- */
function nightSky(scene) {
  // 각진 흰 구름 덩어리는 밤하늘에서 회색 바위처럼 보여서 숨긴다
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.type === 'IcosahedronGeometry' && o.geometry.parameters.radius >= 20 && o.parent) o.parent.visible = false; });
  // 달: 동래 방면 중앙대로(290도) 위. 입구에서 탑을 볼 때 탑 왼쪽 길 끝 하늘에 걸린다
  const az = deg(290), el = deg(17);
  const moon = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1250, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uMoon: { value: moon } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform vec3 uMoon;
        void main(){
          vec3 d = normalize(vP);
          float h = max(d.y, 0.0);
          vec3 c = vec3(1.0, 0.6, 0.36) * exp(-h * 8.0) * 0.17;                 // 지평선에 번지는 도시의 빛
          c += vec3(0.25, 0.3, 0.55) * exp(-h * 2.6) * 0.05;                    // 그 위로 옅은 푸른 기운
          float m = dot(d, uMoon);
          float disc = smoothstep(0.99962, 0.99972, m);                         // 달 (실제보다 크게, 지름 3도쯤)
          // 달의 무늬: 옅은 얼룩
          vec3 t = cross(uMoon, vec3(0.0, 1.0, 0.0)); vec2 uv = vec2(dot(d, normalize(t)), dot(d, normalize(cross(t, uMoon)))) * 60.0;
          float mare = 0.82 + 0.18 * sin(uv.x * 2.1 + 0.7) * sin(uv.y * 1.7 - 0.4) + 0.06 * sin(uv.x * 5.3 + uv.y * 4.1);
          c += vec3(1.0, 0.95, 0.84) * disc * 1.5 * mare;
          c += vec3(0.75, 0.82, 1.0) * (pow(max(m, 0.0), 1400.0) * 0.22 + pow(max(m, 0.0), 90.0) * 0.045) * (1.0 - disc);   // 달무리
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  dome.renderOrder = -9;
  dome.frustumCulled = false;
  scene.add(dome);

  // 별: 원래 있던 같은 크기의 별 500개에, 잔별 1800개와 색이 살짝 다른 밝은 별 70개를 더해 깊이를 준다
  let seed = 20261116;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const stars = (n, size, opacity, tinted) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, e = 0.12 + rnd() * 1.4, k = tinted ? rnd() : 0.5, b = 0.55 + rnd() * 0.45;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 1190; pos[i * 3 + 1] = Math.sin(e) * 1190; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 1190;
      col[i * 3] = b * (0.8 + 0.2 * k); col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b * (1.0 - 0.25 * k);      // 푸른 별에서 노란 별까지
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity, fog: false, depthWrite: false }));
    p.frustumCulled = false;
    scene.add(p);
  };
  stars(1800, 1.1, 0.5, false);
  stars(70, 3.2, 0.95, true);
}

/* ---------- 3) 화면 가장자리 ---------- */
function vignette(composer) {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float v = smoothstep(0.36, 0.86, length((vUv - 0.5) * vec2(1.0, 0.88)));
        c.rgb *= 1.0 - 0.3 * v;
        gl_FragColor = c;
      }`,
  });
  composer.addPass(pass);
  return pass;
}

/** 돌려주는 vignette 는 화면 가장자리 단계. main.js 의 마지막 단계(선명하게 키우기)가 같은 계산을 하면 이 단계를 꺼서 화면 전체 그리기를 한 번 줄인다 */
export function applyMood(scene, world, composer) {
  if (!ON) return null;
  lightPools(scene, world);
  nightSky(scene);
  return { vignette: vignette(composer) };
}
