import './world-shell.js';

(() => {
  const stage = document.querySelector('.plaza-stage');
  const gate = stage?.querySelector('[data-plaza-gate]');
  if (!gate) return;
  const mount = stage.querySelector('[data-world-mount]');
  const choices = [...gate.querySelectorAll('[data-gate-mode]')];
  const touch = window.matchMedia('(any-pointer: coarse)').matches;
  gate.querySelector('[data-gate-inline-hint]').textContent = touch ? '하단 메뉴 유지' : '메뉴 옆에서 · 모든 기기';
  if (!window.HWM_WORLD_SHELL.canFullscreen()) {
    gate.querySelector('[data-gate-wide-title]').textContent = '광장 전용 화면으로 입장';
    gate.querySelector('[data-gate-wide-benefit]').textContent = '사이트 메뉴 없이 광장을 크게 열어요';
    gate.querySelector('[data-gate-wide-hint]').textContent = '브라우저의 주소창은 남을 수 있어요';
  } else gate.querySelector('[data-gate-wide-hint]').textContent = touch ? '화면 전체 · 화면 복귀 버튼으로 나가기' : '화면 전체 · Esc로 나가기';
  const fit = () => {
    const top = stage.getBoundingClientRect().top + window.scrollY;
    const dock = document.querySelector('.mobile-dock');
    const dockHeight = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect().height : 0;
    stage.style.setProperty('--gate-space', Math.max(320, window.innerHeight - top - dockHeight) + 'px');
  };
  fit(); window.addEventListener('resize', fit);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(fit);
    document.querySelectorAll('.prototype-banner,.header,.mobile-dock').forEach(el => observer.observe(el));
  }
  let entering = false;
  window.addEventListener('pageshow', event => {
    if (event.persisted && !mount.querySelector('iframe')) {
      entering = false;
      choices.forEach(choice => { choice.disabled = false; choice.removeAttribute('aria-busy'); });
      gate.querySelector('[data-gate-error]').hidden = true;
    }
  });
  choices.forEach(button => button.addEventListener('click', async () => {
    if (entering) return;
    entering = true;
    choices.forEach(choice => { choice.disabled = true; });
    button.setAttribute('aria-busy', 'true');
    try {
      const expanded = button.dataset.gateMode === 'wide';
      const result = expanded ? await window.HWM_WORLD_SHELL.enterFromGate() : { mode: 'inline' };
      if (result.mode === 'standalone') {
        window.top.location.href = '/worlds/seomyeon/index.html?from=gate&screen=standalone';
        return;
      }
      if (mount.querySelector('iframe')) return;
      const frame = document.createElement('iframe');
      frame.className = 'world-frame'; frame.title = '현대로 넘어온 서면 로터리 부산탑 — 3D 체험';
      frame.setAttribute('allow', 'autoplay; fullscreen'); frame.setAttribute('allowfullscreen', '');
      frame.src = '/worlds/seomyeon/index.html?from=gate';
      frame.addEventListener('load', () => window.HWM_WORLD_SHELL.sync());
      mount.append(frame); mount.hidden = false; gate.hidden = true;
      stage.classList.add('is-running'); frame.focus();
    } catch {
      gate.querySelector('[data-gate-error]').hidden = false; entering = false;
      choices.forEach(choice => { choice.disabled = false; choice.removeAttribute('aria-busy'); }); button.focus();
    }
  }));
})();
