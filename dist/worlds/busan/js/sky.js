import * as THREE from 'three';

/**
 * 새 맵용 간단한 시간대 (하늘 그라데이션 + 하늘·땅 빛 + 해 + 안개). 시간대는 맵마다 고정이다.
 * 서면은 자기 world.js 를 그대로 쓴다. 부산역·광안리·해운대는 이것으로 시작해 HDRI 하늘 사진 등으로 바꿔 간다.
 *
 * tod: { top, mid, bot (하늘 색), sun, sunI, dir:[x,y,z], hemiS, hemiG, hemiI, fog, fogNear, fogFar, exp, bloom, night }
 * 돌려주는 cur 를 엔진이 읽는다 (노출 exp, 빛 번짐 bloom, 밤 정도 night)
 */
export function buildSky(scene, tod, { shadowSize = 1024, span = 40 } = {}) {
  scene.background = new THREE.Color(tod.bot);
  scene.fog = new THREE.Fog(tod.fog, tod.fogNear ?? 60, tod.fogFar ?? 420);
  const g0 = tod.glow || { dir: [0, 1], color: 0x000000, power: 1, k: 0 };      // 지평선 한쪽만 물드는 남은 빛 (해 진 쪽)
  const skyU = { top: { value: new THREE.Color(tod.top) }, mid: { value: new THREE.Color(tod.mid) }, bot: { value: new THREE.Color(tod.bot) },
    gDir: { value: new THREE.Vector2(...g0.dir).normalize() }, gCol: { value: new THREE.Color(g0.color) }, gPow: { value: g0.power ?? 2 }, gK: { value: g0.k ?? 1 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec2 gDir; uniform vec3 gCol; uniform float gPow; uniform float gK; varying vec3 vP;
      void main(){
        float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bot, min(1.0, -h * 4.0));
        float side = max(0.0, dot(normalize(vP.xz + 1e-5), gDir));
        c += gCol * gK * pow(side, gPow) * exp(-max(h, 0.0) * 7.0) * step(-0.05, h);      // 해 진 쪽 지평선만 옅게 물든다
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.renderOrder = -1;
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(tod.hemiS, tod.hemiG, tod.hemiI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(tod.sun, tod.sunI);
  sun.position.set(...tod.dir).normalize().multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 300 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const cur = { exp: tod.exp ?? 1, bloom: tod.bloom ?? 0.2, night: tod.night ?? 0 };
  return {
    cur, sun, hemi, sky,
    /** 그림자를 주인공 근처에 맞춘다 (넓은 맵에서도 그림자 지도 하나로) */
    follow(p) { sun.target.position.set(p.x, 0, p.z); sun.position.copy(sun.target.position).add(vS.set(...tod.dir).normalize().multiplyScalar(120)); },
  };
}
const vS = new THREE.Vector3();
