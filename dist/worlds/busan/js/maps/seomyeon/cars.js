import { roundBodies } from '../../vehicles.js';

/**
 * 차량 모양 다듬기: 상자 차체를 둥근 차체로. R07 에 몸통 만들기를 엔진 js/vehicles.js 로 옮겼다 (화면은 그대로).
 * 주소에 ?cars=off 를 붙이면 예전 모습으로 본다.
 */
const ON = new URLSearchParams(location.search).get('cars') !== 'off';

export function applyCars(traffic) {
  if (!ON || !traffic || !traffic.vehicles) return;
  roundBodies(traffic.vehicles);
}
