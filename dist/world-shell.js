import { createFullscreenAdapter } from './display-mode.mjs';

// The shell owns embedded display changes; a playing world is never navigated away.
(() => {
  const stage = document.querySelector('.plaza-stage');
  if (!stage) return;
  const fs = createFullscreenAdapter(document, stage);
  const frame = () => stage.querySelector('.world-frame');
  const screenButton = stage.querySelector('[data-world-screen]');
  const status = stage.querySelector('[data-world-display-status]');
  let previousFocus, previousScroll = 0, pending = false;
  const expanded = () => {
    const active = fs.active();
    return (!!active && (active === stage || active === frame())) || document.body.classList.contains('world-wide');
  };
  const sync = () => {
    const wide = expanded();
    const label = wide ? '화면 복귀' : fs.canEnter() ? '전체 화면' : '화면 넓히기';
    screenButton.querySelector('span').textContent = label;
    screenButton.setAttribute('aria-label', label);
    screenButton.setAttribute('aria-pressed', String(wide));
    frame()?.contentWindow.postMessage({ type: 'hwahyemok:wide-state', expanded: wide }, location.origin);
  };
  const setWide = value => {
    if (value && !document.body.classList.contains('world-wide')) {
      previousFocus = document.activeElement; previousScroll = window.scrollY;
    }
    document.body.classList.toggle('world-wide', value);
    document.querySelectorAll('.prototype-banner,.header,.mobile-dock,.footer').forEach(el => { el.inert = value; });
    if (value) frame()?.focus();
    else { previousFocus?.focus(); window.scrollTo(0, previousScroll); }
    sync();
  };
  const tell = text => {
    status.textContent = text; status.hidden = false;
  };
  const enterFromGate = async () => {
    const result = await fs.request();
    return { mode: result.ok ? 'native' : 'standalone' };
  };
  const expandPlaying = async () => {
    const result = await fs.request();
    if (!result.ok) {
      setWide(true);
      tell('전체 화면을 사용할 수 없어, 주소창은 유지하고 광장을 넓혔습니다. 화면 복귀로 돌아갈 수 있어요.');
    }
    sync();
  };
  const restore = async () => {
    if (fs.active()) {
      const ok = await fs.exit();
      if (!ok) { tell('화면 크기를 바꾸지 못했습니다. 브라우저의 전체 화면 종료 기능을 이용해 주세요.'); return; }
    }
    setWide(false); status.hidden = true;
  };
  const toggle = async () => {
    if (pending) return;
    pending = true; screenButton.disabled = true;
    try { if (expanded()) await restore(); else await expandPlaying(); }
    finally { pending = false; screenButton.disabled = false; sync(); }
  };
  window.HWM_WORLD_SHELL = { canFullscreen: fs.canEnter, enterFromGate, sync };
  screenButton.addEventListener('click', toggle);
  fs.subscribe(sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame()?.contentWindow) return;
    if (event.data?.type === 'hwahyemok:screen-ready') sync();
    if (event.data?.type === 'hwahyemok:wide') {
      if (event.data.expanded === true && !expanded()) void toggle();
      else if (event.data.expanded === false && expanded()) void toggle();
      else sync();
    }
  });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && document.body.classList.contains('world-wide')) void restore(); });
  sync();
})();
