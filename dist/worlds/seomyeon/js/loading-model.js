export const LOADING_STEPS = ['건물과 사람 세우기', '빛과 거리 준비', '마무리'];
export const LOADING_TIPS = [
  { title: '부산탑', icon: '✧', text: '탑 표석 앞에서 소원을 빌면 작은 불빛이 탑을 돌아요.' },
  { title: '탑돌이', icon: '↻', text: '탑 둘레를 걸으면 등불이 켜지고, 세 바퀴를 돌면 횃불이 타올라요.' },
  { title: '포토존', icon: '▣', text: '부산탑 포토존에서 카운트다운 기념사진을 찍어 보세요.' },
  { title: '전차', icon: '▤', text: '광장을 도는 전차가 가까이 오면 탑승 버튼을 눌러 보세요.' },
  { title: '벤치', icon: '⌑', text: '벤치에 앉아 광장의 밤 풍경을 바라보세요.' },
  { title: '자유 벽', icon: '▧', text: '그리거나 주운 그림 종이는 자유 벽에 걸어요. 포스터는 게시 기둥에서 만들 수 있어요.' },
  { title: '연주 · 화실', icon: '♪', text: '음악인은 연주를, 미술인은 그림을 광장에 남길 수 있어요.' },
];
export function createLoadingProgress() {
  let state = { stage: 1, percent: 0, mode: 'loading' };
  return {
    update(stage, ratio = 0) {
      if (state.mode !== 'loading') return { ...state };
      const safeRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
      const next = stage === 1 ? Math.round(safeRatio * 70) : stage === 2 ? 85 : 95 + Math.round(safeRatio * 4);
      state = { stage: Math.max(state.stage, Math.min(3, Math.max(1, stage))), percent: Math.max(state.percent, Math.min(99, next)), mode: 'loading' };
      return { ...state };
    },
    finish(result = {}) {
      state = { ...state, mode: result.ready === true ? 'ready' : 'limited', percent: result.ready === true ? 100 : state.percent };
      return { ...state };
    },
    fail() { state = { ...state, mode: 'error' }; return { ...state }; },
    get: () => ({ ...state }),
  };
}
export function createTipRotator({ count, onChange, setTimer = setInterval, clearTimer = clearInterval }) {
  let index = 0, paused = false, reduced = false, hidden = false, engaged = false, timer = null, destroyed = false;
  const refresh = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (!destroyed && !paused && !reduced && !hidden && !engaged) timer = setTimer(() => {
      index = (index + 1) % count; onChange(index, false);
    }, 6000);
  };
  return {
    go(value) { if (destroyed) return; index = ((value % count) + count) % count; onChange(index, true); refresh(); },
    next(direction = 1) { this.go(index + direction); },
    configure(options) { ({ paused = paused, reduced = reduced, hidden = hidden, engaged = engaged } = options); refresh(); },
    destroy() { destroyed = true; refresh(); },
    get: () => ({ index, paused, reduced, hidden, engaged }),
  };
}
