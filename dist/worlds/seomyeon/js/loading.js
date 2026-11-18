import { createLoadingProgress, createTipRotator, LOADING_STEPS, LOADING_TIPS } from './loading-model.js?v=f9367074cdac';

export function createLoadingUI() {
  const root = document.getElementById('loading');
  if (!root) return null;
  const find = selector => root.querySelector(selector);
  const progress = createLoadingProgress();
  const status = find('.ld-sub'), delay = find('#loading-delay');
  const tip = find('[data-loading-tip]'), title = find('[data-tip-title]'), text = find('[data-tip-text]');
  const dots = [...root.querySelectorAll('[data-tip-index]')];
  const pause = find('[data-tip-pause]'), reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, focused = false, hovered = false, pointer = null, lastStage = 0;
  const renderTip = (index, manual = false) => {
    const value = LOADING_TIPS[index];
    title.textContent = '광장에서 해 볼 것 · ' + value.title;
    text.textContent = value.text;
    find('[data-tip-icon]').textContent = value.icon;
    find('[data-tip-count]').textContent = `${index + 1} / ${LOADING_TIPS.length}`;
    dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
    if (manual) find('[data-tip-status]').textContent = `${index + 1}번째 팁, ${value.title}. ${value.text}`;
  };
  const rotator = createTipRotator({ count: LOADING_TIPS.length, onChange: renderTip });
  const configure = () => {
    rotator.configure({ paused, reduced: reduced.matches, hidden: document.hidden, engaged: focused || hovered });
    pause.textContent = reduced.matches ? '자동 넘김 꺼짐' : paused ? '자동 넘김 시작' : '자동 넘김 멈추기';
    pause.setAttribute('aria-pressed', String(!paused && !reduced.matches));
    pause.disabled = reduced.matches;
    pause.title = reduced.matches ? '동작 줄이기 설정에 따라 자동 넘김을 사용하지 않습니다' : '';
  };
  find('[data-tip-prev]').onclick = () => rotator.next(-1);
  find('[data-tip-next]').onclick = () => rotator.next(1);
  pause.onclick = () => { paused = !paused; configure(); };
  dots.forEach(dot => { dot.onclick = () => rotator.go(Number(dot.dataset.tipIndex)); });
  tip.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); rotator.next(event.key === 'ArrowLeft' ? -1 : 1); }
  });
  tip.addEventListener('pointerdown', event => { pointer = { x: event.clientX, y: event.clientY }; });
  tip.addEventListener('pointerup', event => {
    if (pointer) {
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) rotator.next(dx < 0 ? 1 : -1);
    }
    pointer = null;
  });
  tip.addEventListener('pointercancel', () => { pointer = null; });
  tip.addEventListener('focusin', () => { focused = true; configure(); });
  tip.addEventListener('focusout', event => { focused = tip.contains(event.relatedTarget); configure(); });
  tip.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { hovered = true; configure(); } });
  tip.addEventListener('pointerleave', () => { hovered = false; configure(); });
  const onVisibility = () => configure();
  const onReduced = () => { paused = reduced.matches; configure(); };
  document.addEventListener('visibilitychange', onVisibility);
  reduced.addEventListener?.('change', onReduced);
  const slowTimer = setTimeout(() => {
    if (progress.get().mode === 'loading') { delay.textContent = '광장을 준비하는 데 시간이 걸리고 있어요. 잠시 팁을 둘러보세요.'; delay.hidden = false; }
  }, 20000);
  const paintProgress = state => {
    find('[data-loading-fill]').style.width = state.percent + '%';
    find('[data-loading-percent]').textContent = state.percent + '%';
    const bar = find('[role="progressbar"]');
    bar.setAttribute('aria-valuenow', String(state.percent));
    bar.setAttribute('aria-valuetext', `${LOADING_STEPS[state.stage - 1]} ${state.percent}%`);
    root.querySelectorAll('[data-loading-step]').forEach(node => {
      const step = Number(node.dataset.loadingStep);
      node.classList.toggle('is-current', step === state.stage);
      node.classList.toggle('is-done', step < state.stage || state.mode === 'ready');
      if (step === state.stage) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current');
    });
    if (state.stage !== lastStage) { status.textContent = LOADING_STEPS[state.stage - 1] + ' 중입니다.'; lastStage = state.stage; }
  };
  renderTip(0); configure(); paintProgress(progress.get());
  find('#loading-retry').href = location.pathname + location.search;
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true; clearTimeout(slowTimer); rotator.destroy();
    document.removeEventListener('visibilitychange', onVisibility);
    reduced.removeEventListener?.('change', onReduced);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
  };
  const onPageHide = event => { if (event.persisted) rotator.configure({ hidden: true }); else destroy(); };
  const onPageShow = event => { if (event.persisted) configure(); };
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  return {
    progress(stage, ratio) { paintProgress(progress.update(stage, ratio)); },
    finish(result) {
      const state = progress.finish(result); paintProgress(state); clearTimeout(slowTimer);
      find('#loading-progress').hidden = true; find('#loading-ready').hidden = false;
      const complete = state.mode === 'ready';
      find('[data-loading-message]').textContent = complete ? '광장이 준비됐어요' : '광장을 먼저 둘러볼 수 있어요';
      find('#entry-start').textContent = complete ? '광장으로 들어가기 →' : '먼저 둘러보기 →';
      delay.hidden = complete;
      if (!complete) delay.textContent = '일부 장면은 들어간 뒤에도 준비될 수 있어요. 천천히 둘러봐 주세요.';
      status.textContent = complete ? '광장이 준비됐어요. 입장 버튼을 누르세요.' : '준비가 오래 걸리고 있습니다. 먼저 둘러보기를 선택할 수 있어요.';
    },
    fail() {
      progress.fail(); destroy(); find('#loading-progress').hidden = true; find('#loading-ready').hidden = true;
      tip.hidden = true; delay.hidden = true; find('#loading-error').hidden = false;
      status.textContent = '광장을 열지 못했습니다. 다시 시도하거나 MAIN으로 돌아갈 수 있습니다.';
    },
    destroy,
  };
}
