import * as THREE from 'three';
import { mat } from './util.js?v=f9367074cdac';

/**
 * 차량 모양 다듬기. 상자 셋을 쌓은 모양이던 승용차·택시를 옆모습(보닛, 앞유리, 지붕, 트렁크, 바퀴 자리)이 있는
 * 둥근 차체로 바꾸고, 버스는 모서리를 둥글린다. 전조등·후미등·택시 표시등·바퀴·크기·움직임은 그대로다.
 * traffic.js 는 고치지 않았다 (만들어진 차의 몸통만 바꿔 끼운다). 주소에 ?cars=off 를 붙이면 예전 모습으로 본다.
 * 3D 차량 모델을 받으면 이 파일 대신 그 모델을 세우면 된다.
 */
const ON = new URLSearchParams(location.search).get('cars') !== 'off';

/** 옆모습(앞뒤 z, 높이 y)을 차 폭만큼 밀어내 만든다. 앞은 +z */
function fromProfile(shape, width, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  g.rotateY(-Math.PI / 2);                       // 그린 면의 가로 → 차의 앞뒤, 밀어낸 방향 → 차의 좌우
  g.translate(width / 2 - bevel, 0, 0);
  return g;
}

function carParts() {
  const body = new THREE.Shape();                // 아래 차체: 범퍼, 보닛, 트렁크, 바퀴 자리 둘
  body.moveTo(2.0, 0.36);
  body.lineTo(2.1, 0.5); body.lineTo(2.08, 0.74); body.lineTo(1.7, 0.9); body.lineTo(0.95, 0.99);
  body.lineTo(-1.35, 1.0); body.lineTo(-2.0, 0.96); body.lineTo(-2.1, 0.66); body.lineTo(-2.04, 0.36);
  body.lineTo(-1.35 - 0.43, 0.36); body.absarc(-1.35, 0.36, 0.43, Math.PI, 0, true);
  body.lineTo(1.35 - 0.43, 0.36); body.absarc(1.35, 0.36, 0.43, Math.PI, 0, true);
  body.lineTo(2.0, 0.36);
  const glass = new THREE.Shape();               // 유리 부분: 뒤 유리, 옆 유리, 기울어진 앞유리
  glass.moveTo(-1.6, 0.98); glass.lineTo(-1.05, 1.5); glass.lineTo(0.3, 1.51); glass.lineTo(1.02, 0.98); glass.lineTo(-1.6, 0.98);
  const roof = new THREE.Shape();                // 지붕
  roof.moveTo(-1.12, 1.47); roof.lineTo(-1.0, 1.56); roof.lineTo(0.24, 1.57); roof.lineTo(0.4, 1.48); roof.lineTo(-1.12, 1.47);
  return { body: fromProfile(body, 1.8, 0.07), glass: fromProfile(glass, 1.58, 0.05), roof: fromProfile(roof, 1.6, 0.04) };
}

function busBody() {
  const w = 2.5, y0 = 0.5, y1 = 3.0, r = 0.28, s = new THREE.Shape();      // 앞에서 본 모습(좌우 x, 높이 y)을 길이만큼 민다
  s.moveTo(-w / 2 + r, y0); s.lineTo(w / 2 - r, y0); s.quadraticCurveTo(w / 2, y0, w / 2, y0 + r);
  s.lineTo(w / 2, y1 - r); s.quadraticCurveTo(w / 2, y1, w / 2 - r, y1);
  s.lineTo(-w / 2 + r, y1); s.quadraticCurveTo(-w / 2, y1, -w / 2, y1 - r);
  s.lineTo(-w / 2, y0 + r); s.quadraticCurveTo(-w / 2, y0, -w / 2 + r, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 10.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -5.15);
  return g;
}

export function applyCars(traffic) {
  if (!ON || !traffic || !traffic.vehicles) return;
  const car = carParts(), bus = busBody(), glass = mat(0x1d2733);
  for (const v of traffic.vehicles) {
    const ch = v.g.children, paint = ch[0].material;          // 첫 조각이 차체 (색을 그대로 쓴다)
    const put = (geo, material, cast) => { const m = new THREE.Mesh(geo, material); m.castShadow = !!cast; v.g.add(m); return m; };
    if (v.kind === 'bus') {
      ch[0].visible = false;                                   // 상자 몸통만 바꾼다 (유리 띠·흰 띠·행선판·등·바퀴는 그대로)
      put(bus, paint, true);
    } else {
      ch[0].visible = ch[1].visible = ch[2].visible = false;   // 상자 차체, 상자 유리, 지붕 판
      put(car.body, paint, true); put(car.glass, glass); put(car.roof, paint);
    }
  }
}
