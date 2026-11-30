import { LM } from './floor.js';
import { takeOldTrees } from './treecards.js';
import { buildImpostorTrees } from '../../trees.js';

/**
 * 서면 가로수: 옥타헤드럴 임포스터 (js/photos.js 가 ?art=v2 일 때 기본으로 부른다. ?tree=flat 판 나무, ?tree=card 잎 카드 나무).
 * 2026-11-30: 나무를 그리는 몸통은 모든 맵이 함께 쓰도록 엔진 js/trees.js 로 옮겼다. 여기는 서면의 값만 넘긴다 (화면은 예전과 같다).
 *   - 바닥 빛 지도: 서면 js/floor.js 의 LM (가로등)
 *   - 늦가을이라 초록 잎을 노랗게 (0.85), 크기 0.4 (원본 19.5m → 약 7.8m), 배치 난수 씨앗 1119
 */
export async function applyImpostorTrees(scene, base = 'assets/trees/jacaranda/') {
  return buildImpostorTrees(scene, () => takeOldTrees(scene), { base, lm: LM, aut: 0.85, scale: 0.4, seed: 1119 });
}
