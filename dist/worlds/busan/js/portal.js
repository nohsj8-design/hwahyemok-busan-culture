import * as THREE from 'three';

/**
 * 이동 지점 (모든 맵 공통). 맵이 위치와 목적지를 주면 바닥 고리와 은은한 빛기둥이 선다.
 * 다가가면 엔진이 "○○로 이동" 버튼을 띄우고, 누르면 대기 화면을 거쳐 그 맵을 새로 연다 (?map=목적지&from=지금 맵).
 * 새로 여는 방식이라 이전 맵이 쓰던 그래픽 메모리가 확실히 비워진다 (저사양 기기). 이용자 정보는 브라우저 저장소로 이어진다.
 *
 * 맵이 넘기는 것: portal: { pos: {x, z}, face: 도착한 사람이 볼 방향(라디안, 없으면 고리 바깥쪽), arriveView: 'front' 면 도착 때 카메라가 앞에서 비춘다 }
 * 맵마다 하나. 다가가면 갈 곳 목록이 뜬다 (main.js 의 openTravel, 목록은 js/maps/index.js)
 */
export const ARRIVE = 3.2;      // 도착하면 이동 지점에서 이만큼 앞에 선다(m)
const COLOR = new THREE.Color(0xbfe6ff);      // 차가운 흰빛. 서면 밤의 가로등·전광판 사이에서 튀지 않게

function columnMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: COLOR.clone() }, uTime: { value: 0 }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uK; varying vec2 vUv;
      void main(){
        float fade = pow(max(1.0 - vUv.y, 0.0), 2.2);                          // 아래에서 위로 사라진다 (R11: 가장자리에서 1 을 살짝 넘으면 음수의 거듭제곱 = NaN → 고화질 빛 번짐에서 큰 검은 네모가 됐다)
        float band = 0.82 + 0.18 * sin(vUv.y * 10.0 - uTime * 1.6);              // 아주 느리게 올라가는 결
        gl_FragColor = vec4(uColor * fade * band * 0.2 * uK, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}

export function buildPortals(scene, list, { groundY }) {
  const ringGeo = new THREE.RingGeometry(0.95, 1.12, 48).rotateX(-Math.PI / 2);
  const discGeo = new THREE.CircleGeometry(0.95, 48).rotateX(-Math.PI / 2);
  const colGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.6, 40, 1, true).translate(0, 1.8, 0);
  const items = list.map((p) => {
    const y = groundY(p.pos.x, p.pos.z) + 0.02;
    const g = new THREE.Group();
    g.position.set(p.pos.x, y, p.pos.z);
    const ringM = new THREE.MeshBasicMaterial({ color: COLOR.clone().multiplyScalar(0.9), transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const discM = new THREE.MeshBasicMaterial({ color: COLOR.clone().multiplyScalar(0.12), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const col = new THREE.Mesh(colGeo, columnMat());
    g.add(new THREE.Mesh(ringGeo, ringM), new THREE.Mesh(discGeo, discM), col);
    g.renderOrder = 2;
    scene.add(g);
    const face = p.face != null ? p.face : Math.atan2(p.pos.x, p.pos.z);
    return { ...p, g, col, ringM, face, label: '이동 · 다른 광장으로' };
  });
  let t = 0;
  return {
    items,
    /** 가까이 있는 이동 지점 (없으면 null) */
    near(pos, r = 2.2) { return items.find((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < r) || null; },
    update(dt, playerPos, camPos) {
      t += dt;
      for (const p of items) {
        const d = playerPos ? Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z) : 99;
        const cd = camPos ? Math.hypot(p.pos.x - camPos.x, p.pos.z - camPos.z) : 99;
        let near = Math.min(1, Math.max(0, (cd - 4) / 3));      // 카메라가 기둥 안·바로 곁이면 기둥을 지운다 (화면 가득 흰 띠가 되지 않게)
        if (camPos && playerPos) {      // 기둥이 카메라와 주인공 사이에 끼면 지운다 (주인공을 가리지 않게)
          const ax = playerPos.x - camPos.x, az = playerPos.z - camPos.z, L2 = ax * ax + az * az || 1;
          const u = Math.max(0, Math.min(1, ((p.pos.x - camPos.x) * ax + (p.pos.z - camPos.z) * az) / L2));
          const gap = Math.hypot(camPos.x + ax * u - p.pos.x, camPos.z + az * u - p.pos.z);
          if (u > 0.02 && u < 0.98) near *= Math.min(1, Math.max(0, (gap - 1.2) / 1.6));
        }
        const k = (1 + 0.6 * Math.max(0, 1 - d / 6)) * near;      // 다가가면 조금 밝아진다
        p.col.material.uniforms.uTime.value = t;
        p.col.material.uniforms.uK.value = k;
        p.ringM.opacity = (0.55 + 0.2 * Math.sin(t * 1.8)) * Math.min(1.3, Math.max(k, 0.6));
      }
    },
  };
}

/** 다른 맵으로 간다: 대기 화면을 먼저 덮고, 주소를 바꿔 새로 연다 (개발용 주소 값은 그대로 이어 간다) */
export function travel(to, from, name) {
  const q = new URLSearchParams(location.search);
  q.set('map', to); q.set('from', from);
  const cover = document.createElement('div');
  cover.id = 'travel-cover';
  cover.innerHTML = '<div class="tc-box"><p class="tc-kicker">화혜목 / 부산 월드</p><p class="tc-name"></p><p class="tc-sub">이동하는 중…</p></div>';
  cover.querySelector('.tc-name').textContent = name;
  document.body.appendChild(cover);
  requestAnimationFrame(() => cover.classList.add('on'));
  setTimeout(() => { location.search = q.toString(); }, 450);      // 덮개가 다 덮인 뒤 연다
}
