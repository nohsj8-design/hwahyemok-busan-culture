import { createLoadingUI } from './loading.js?v=f9367074cdac';

// Keep feedback and a way back available while engine/CDN modules are loading.
const loading = createLoadingUI();
window.HWM_LOADING = loading;
try {
  // Paint the static loader before cached 3D modules start building the scene.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await import('./main.js?v=f9367074cdac');
}
catch {
  if (loading) loading.fail();
  else {
    const stage = document.getElementById('loading');
    if (stage) {
      stage.textContent = '광장을 열지 못했습니다. MAIN으로 돌아가 다시 시도해 주세요.';
      const home = document.createElement('a');
      home.href = '/main.html'; home.target = '_top'; home.textContent = 'MAIN으로'; stage.append(home);
    }
  }
}
