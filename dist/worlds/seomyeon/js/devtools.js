/**
 * 개발용 확인 도구 (주소에 ?debug 를 붙일 때만 main.js 가 불러온다).
 * tools/bench.js 같은 측정·비교 도구가 window.__sm 으로 맵 내부(장면, 카메라, 시간 돌리기 등)를 본다.
 * 공개본 검사(배포 저장소의 world.test.mjs)는 main.js 안에 디버그 전역이 없을 것을 요구해서 이 파일로 떼어 냈다.
 * 이 파일을 지워도 맵은 그대로 돈다 (?debug 일 때 불러오기만 실패한다).
 */
export function attach(ctx) {
  window.__sm = ctx;
  console.log('debug: window.__sm 준비됨');
}
