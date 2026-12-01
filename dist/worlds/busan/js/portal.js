import * as THREE from 'three';

/**
 * 이동 지점 = 택시 승강장 (모든 맵 공통, R12). 맵이 위치와 목적지를 주면 바닥에 아주 은은한 고리가 생긴다 (빛기둥은 R12 에 뺐다).
 * 다가가면 엔진이 "택시 부르기" 버튼을 띄우고, 고르면 택시가 와서(js/taxi.js) 태운 뒤 택시 안 화면(js/taxicover.js)을 거쳐
 * 그 맵을 새로 연다 (?map=목적지&from=지금 맵). 새로 여는 방식이라 이전 맵이 쓰던 그래픽 메모리가 확실히 비워진다 (저사양 기기).
 *
 * 맵이 넘기는 것: portal: { pos: {x, z}, face: 도착한 사람이 볼 방향(라디안), arrive: {x, z, face} 도착 자리를 따로 둘 때,
 *   arriveView: 'front' 면 도착 때 카메라가 앞에서 비춘다, taxi: 택시가 들어와 서는 길 (js/taxi.js) }
 */
export const ARRIVE = 3.2;      // 도착하면 이동 지점에서 이만큼 앞에 선다(m)
const COLOR = new THREE.Color(0xf2d27a);      // 택시 등 같은 옅은 노랑. 서면 밤에서도 튀지 않게 아주 약하게

export function buildPortals(scene, list, { groundY }) {
  const ringGeo = new THREE.RingGeometry(1.0, 1.1, 48).rotateX(-Math.PI / 2);
  const items = list.map((p) => {
    const y = groundY(p.pos.x, p.pos.z) + 0.02;
    const g = new THREE.Group();
    g.position.set(p.pos.x, y, p.pos.z);
    const ringM = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    g.add(new THREE.Mesh(ringGeo, ringM));
    g.renderOrder = 2;
    scene.add(g);
    const face = p.face != null ? p.face : Math.atan2(p.pos.x, p.pos.z);
    return { ...p, g, ringM, face, label: '택시 부르기' };
  });
  let t = 0;
  return {
    items,
    /** 가까이 있는 이동 지점 (없으면 null) */
    near(pos, r = 2.4) { return items.find((p) => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < r) || null; },
    update(dt, playerPos) {
      t += dt;
      for (const p of items) {
        const d = playerPos ? Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z) : 99;
        p.ringM.opacity = (0.12 + 0.05 * Math.sin(t * 1.6)) + 0.16 * Math.max(0, 1 - d / 6);      // 다가가면 조금 또렷해진다
      }
    },
  };
}

/** 다른 맵으로 간다: 택시 안 화면을 덮고(지도 선을 반쯤 그린 뒤) 주소를 바꿔 새로 연다 (개발용 주소 값은 그대로 이어 간다) */
export function travel(to, from, spot = null) {      // spot: 도착할 아지트 (R14). 없으면 그 맵의 택시 승강장 앞
  const q = new URLSearchParams(location.search);
  q.set('map', to); q.set('from', from);
  if (spot) q.set('spot', spot); else q.delete('spot');
  document.dispatchEvent(new CustomEvent('taxi-cover', { detail: { from, to, spot, go: () => { location.search = q.toString(); } } }));
}
