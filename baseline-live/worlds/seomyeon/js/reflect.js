import * as THREE from 'three';

/**
 * 유리창에 비치는 도시: 광장 위에서 주변을 한 번 찍어 두고(큐브 사진 여섯 장), 건물 외벽 사진의 유리 부분이 그것을 비춘다.
 * 실시간 반사가 아니라 시작할 때 몇 번 찍어 두는 것이라 실행 중 비용은 그림 한 번 읽기뿐이다.
 * 쓰는 곳: js/models.js 의 외벽 셰이더 (uEnv). 주소에 ?reflect=off 를 붙이면 끈다.
 */
export const REFLECT_ON = new URLSearchParams(location.search).get('reflect') !== 'off';
export const ENV = { value: null };
export const ENV_K = { value: REFLECT_ON ? 1 : 0 };

/* 반사를 몇 자리에만 둘 때 (?reflect=spots).
 * 자리 밖에서는 유리·젖은 바닥 반사 계산을 건너뛴다. 젖은 돌바닥의 어두운 색은 어디서나 그대로다.
 * 각 자리: (월드 x, 월드 z, 반지름 m, 부드럽게 사라지기 시작하는 비율). 주소에 ?reflect=all 이면 예전처럼 어디서나.
 * 광장 입구(서면역 출구, 137.5도) 쪽 바닥 두 곳만 남겼다. 찻길 쪽이 젖은 밤거리로 가장 또렷하게 보인다. */
const DEG = Math.PI / 180, at = (a, r, rad, f) => new THREE.Vector4(Math.cos(a * DEG) * r, Math.sin(a * DEG) * r, rad, f);
export const SPOTS = {
  value: [
    at(137.5, 19, 10, 0.45),     // 젖은 바닥 1: 입구와 탑 사이 광장
    at(137.5, 56, 13, 0.5),      // 젖은 바닥 2: 입구 앞 찻길 (찻길은 반사가 또렷하다)
    at(0, 0, 0, 1),              // 빈 자리: 유리창 반사는 밤에 켜고 꺼 봐도 차이가 거의 안 보여 뺐다. 넣으려면 건물 자리를 적는다 (예: at(-24, 94, 20, 0.8))
    at(0, 0, 0, 1),              // 빈 자리
  ],
};
// 기본은 맵 전체. ?reflect=spots 면 아래 SPOTS 자리에만, ?reflect=off 면 끔
export const SPOT_ALL = { value: new URLSearchParams(location.search).get('reflect') === 'spots' ? 0 : 1 };
export const SPOT_GLSL = `uniform vec4 uSpots[4]; uniform float uSpotAll;
float reflSpot(vec2 p) {
  if (uSpotAll > 0.5) return 1.0;
  float k = 0.0;
  for (int i = 0; i < 4; i++) { vec4 s = uSpots[i]; if (s.z > 0.0) k = max(k, 1.0 - smoothstep(s.z * s.w, s.z, distance(p, s.xy))); }
  return k;
}
`;

let cam = null, target = null;
/** 지금의 장면을 찍어 반사 그림을 만든다 (건물이 다 읽힌 뒤에 부른다. 여러 번 불러도 된다) */
export function captureEnv(renderer, scene, at = new THREE.Vector3(0, 46, 0)) {
  if (!REFLECT_ON) return;
  if (!cam) {
    target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    cam = new THREE.CubeCamera(1, 2400, target);
    scene.add(cam);
  }
  cam.position.copy(at);
  const shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;      // 그림자 지도는 다시 그리지 않는다
  ENV.value = null;      // 찍는 동안 자기 자신을 비추지 않게 (그리는 그림을 동시에 읽으면 오류)
  cam.update(renderer, scene);
  renderer.shadowMap.autoUpdate = shadow;
  ENV.value = target.texture;
}
