/**
 * 맵 목록. 주소의 ?map=이름 으로 고른다 (없거나 모르는 이름이면 서면).
 * 엔진은 이 목록만 알고, 각 맵 폴더의 속은 모른다. 새 맵은 폴더를 만들고 여기에 한 줄 더한다.
 * hangout: 그 맵의 아지트 (R14, 택시 목록에서 "광장 / 아지트" 로 고른다. 주소 ?spot=id)
 * 이동 지점의 갈 곳 목록도 이 순서대로 나온다 (debugOnly 는 ?debug 일 때만). line: 목록에 붙는 한 줄 소개
 */
export const MAPS = {
  seomyeon: { name: '서면 광장', line: '밤 · 부산탑이 선 로터리 광장', hangout: { id: 'artroom', name: '예술방' }, load: () => import('./seomyeon/index.js') },
  busanstation: { name: '부산역 광장', line: '해 질 녘 · 기차역 앞 넓은 광장', hangout: { id: 'steps', name: '계단 쉼터' }, load: () => import('./busanstation/index.js') },
  gwangalli: { name: '광안리 해변', line: '노을 · 광안대교가 보이는 모래사장', hangout: { id: 'rooftop', name: '옥상 카페' }, load: () => import('./gwangalli/index.js') },
  gunamro: { name: '해운대 구남로', line: '오후 · 바다로 열린 보행 거리', hangout: { id: 'terrace', name: '노천 탁자' }, load: () => import('./gunamro/index.js') },
};
export const DEFAULT_MAP = 'seomyeon';
export const mapName = (id) => (MAPS[id] ? MAPS[id].name : id);
export function pickMap() {
  const q = new URLSearchParams(location.search), id = q.get('map');
  return MAPS[id] && (!MAPS[id].debugOnly || q.has('debug')) ? id : DEFAULT_MAP;      // 시험 맵은 ?debug 일 때만 열린다
}
