import { createFullscreenAdapter } from '../../../display-mode.mjs?v=f9367074cdac';

export function prepareEntry() {
  if (new URLSearchParams(location.search).get('from') !== 'gate') return;
  const entry = document.getElementById('loading');
  const start = document.getElementById('entry-start');
  if (start?.matches?.('[data-loading-start]')) return;
  document.getElementById('entry-wide').hidden = true;
  entry.classList.add('from-gate');
  start.querySelector('strong').textContent = '광장으로 들어가기 →';
  start.querySelector('span').textContent = '준비된 광장을 만나 보세요';
}
export function bindEntry({ entry, start, wide, onEnter }) {
  prepareEntry();
  const fs = createFullscreenAdapter(document, document.documentElement);
  const embedded = window.parent !== window;
  const toggle = document.getElementById('tScreen');
  const note = document.getElementById('screen-notice');
  let parentWide = false, entering = false, toggling = false;
  const tell = text => { note.querySelector('span').textContent = text; note.hidden = false; };
  const fallbackText = '이 브라우저에서는 주소창을 숨길 수 없습니다. 현재 화면에서 광장을 계속 이용할 수 있어요.';
  if (wide && !fs.canEnter()) wide.querySelector('strong').textContent = '광장 전용 화면에서 입장';
  const sync = () => {
    const expanded = !!fs.active() || parentWide;
    const label = expanded ? '화면 크기 되돌리기' : !embedded && !fs.canEnter() ? '전용 화면 안내' : '화면 넓히기';
    toggle.setAttribute('aria-label', label); toggle.title = label;
    toggle.setAttribute('aria-pressed', String(expanded));
    toggle.querySelector('span').textContent = expanded ? '화면 복귀' : !embedded && !fs.canEnter() ? '화면 안내' : '화면 확대';
  };
  const expand = async () => {
    if (embedded) window.parent.postMessage({ type: 'hwahyemok:wide', expanded: true }, location.origin);
    else if (!(await fs.request()).ok) tell(fallbackText);
  };
  const restore = async () => {
    if (fs.active()) {
      if (!(await fs.exit())) tell('브라우저의 전체 화면 종료 기능을 이용해 주세요.');
    } else if (embedded) window.parent.postMessage({ type: 'hwahyemok:wide', expanded: false }, location.origin);
  };
  const enter = async expanded => {
    if (entering) return;
    entering = true; start.disabled = true; if (wide) wide.disabled = true;
    if (expanded) await expand();
    onEnter();
  };
  start.disabled = false; if (wide) wide.disabled = false;
  start.onclick = () => enter(false); if (wide) wide.onclick = () => enter(true);
  toggle.onclick = async () => {
    if (toggling) return;
    toggling = true; toggle.disabled = true;
    try { if (fs.active() || parentWide) await restore(); else await expand(); }
    finally { toggling = false; toggle.disabled = false; sync(); }
  };
  window.addEventListener('message', event => {
    if (!embedded || event.origin !== location.origin || event.source !== window.parent) return;
    if (event.data?.type === 'hwahyemok:wide-state') { parentWide = event.data.expanded === true; sync(); }
    if (event.data?.type === 'hwahyemok:screen-notice' && typeof event.data.text === 'string') tell(event.data.text.slice(0, 240));
  });
  fs.subscribe(sync);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && parentWide && document.getElementById('panel').classList.contains('hidden')) void restore();
  });
  document.getElementById('screen-notice-close').onclick = () => { note.hidden = true; };
  sync();
  if (embedded) window.parent.postMessage({ type: 'hwahyemok:screen-ready' }, location.origin);
}
