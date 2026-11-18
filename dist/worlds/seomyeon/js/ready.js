import * as THREE from 'three';

/*
 * 대기 화면을 "맵이 다 그려지고 부드러워질 때까지" 붙잡아 둔다.
 * 대기 화면을 지난 뒤 몇 초 동안 맵이 그려지며 버벅이는 구간도 대기 화면 안에서 끝낸다.
 *
 * 대기 화면 뒤에서도 맵은 평소처럼 돌아간다 (모델이 읽히고, 그림이 그래픽카드에 올라가고, 셰이더가 만들어진다).
 * 그동안 이 파일이 세 단계를 지켜본다.
 *  1) 읽기: 새 파일(모델·그림)이 1.2초 넘게 더 들어오지 않을 때까지
 *  2) 준비: 반사용 주변 찍기·먼 스카이라인 찍기처럼 한 번 무거운 일을 지금 한다 (예전엔 입장 6·9·15초 뒤에 해서 그때마다 끊겼다)
 *     그리고 시작 자리에서 사방을 한 번씩 그려 셰이더와 그림을 미리 올린다 (처음 돌아볼 때의 끊김)
 *  3) 안정: 장면 시간이 연속으로 고르게 나올 때까지 (느린 기기도 '그 기기의 평소 속도'로 판단한다)
 * 아무리 느려도 maxMs 가 지나면 연다 (멈춘 채로 갇히지 않게). 주소에 ?ready=off 면 예전처럼 바로 연다.
 */
export const READY_ON = new URLSearchParams(location.search).get('ready') !== 'off';

export function waitReady({ renderer, scene, camera, prepare, setText = () => {}, setProgress = () => {}, maxMs = 35000 }) {
  const t0 = performance.now();
  let lastRes = t0, nRes = 0;
  // 새 파일이 언제 마지막으로 들어왔는지 (모델·그림·글꼴 모두)
  let obs = null;
  try {
    obs = new PerformanceObserver((list) => { for (const e of list.getEntries()) { nRes++; lastRes = Math.max(lastRes, e.responseEnd || e.startTime); } });
    obs.observe({ type: 'resource', buffered: false });
  } catch (e) { /* 지원하지 않으면 시간만으로 판단 */ }
  const M = THREE.DefaultLoadingManager;
  let mDone = 0, mTotal = 0;
  const prevProg = M.onProgress;
  M.onProgress = (url, done, total) => { mDone = done; mTotal = total; lastRes = performance.now(); if (prevProg) prevProg(url, done, total); };

  return new Promise((resolve) => {
    let stage = 1, last = performance.now(), times = [], stableSince = 0, preparationFailed = false;
    const finish = (reason = 'ready') => {
      if (obs) obs.disconnect(); M.onProgress = prevProg;
      if (reason === 'ready' && preparationFailed) reason = 'partial';
      resolve({ ready: reason === 'ready', reason });
    };
    const loop = (now) => {
      const dt = now - last; last = now;
      const elapsed = now - t0;
      if (elapsed > maxMs) {
        if (stage < 3 && prepare) { try { prepare(); } catch (e) { console.warn(e); } }
        finish('timeout'); return;
      }
      if (stage === 1) {
        setProgress(1, mTotal ? mDone / mTotal : 0);
        setText(mTotal ? `건물과 사람을 세우는 중… ${Math.min(99, Math.round((mDone / mTotal) * 100))}%` : '건물과 사람을 세우는 중…');
        if (elapsed > 1500 && now - lastRes > 1200) { stage = 2; setText('빛과 거리를 준비하는 중…'); setProgress(2, 0); }
      } else if (stage === 2) {
        // 글자가 화면에 바뀐 뒤 무거운 일을 하도록 한 장면 쉬었다가
        stage = 2.5;
      } else if (stage === 2.5) {
        try { if (prepare) prepare(); } catch (e) { preparationFailed = true; console.warn(e); }
        try { warmUp(renderer, scene, camera); } catch (e) { preparationFailed = true; console.warn(e); }
        stage = 3; times = []; stableSince = now;
        setProgress(3, 0);
        setText('마무리하는 중…');
      } else if (stage === 3) {
        // 늦게 들어온 파일이 있으면 그것이 자리 잡을 때까지 기다린다
        if (now - lastRes < 800) { times = []; stableSince = now; }
        times.push(dt);
        if (times.length > 24) times.shift();
        setProgress(3, Math.min(1, times.length / 24));
        if (times.length >= 24) {
          const s = times.slice().sort((a, b) => a - b), med = s[12];
          const worst = s[s.length - 1];
          // 가장 느린 장면이 평소의 1.8배(또는 60ms) 안이면 고르다고 본다
          if (worst < Math.max(60, med * 1.8) && now - stableSince > 900) { finish(); return; }
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/* 시작 자리에서 여섯 방향(앞뒤좌우·위·아래쪽 비스듬히)을 한 번씩 그린다. 화면에는 나오지 않는다 (대기 화면이 덮고 있다).
 * 처음 보는 물체의 셰이더 만들기와 그림 올리기를 지금 끝내 둔다 */
function warmUp(renderer, scene, camera) {
  const cam = camera.clone();
  const p = camera.position, dir = new THREE.Vector3();
  const prevTarget = renderer.getRenderTarget();
  try { renderer.compile(scene, camera); } catch (e) { /* 오래된 브라우저 */ }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    dir.set(Math.sin(a), i % 2 ? 0.25 : -0.05, Math.cos(a));
    cam.position.copy(p);
    cam.lookAt(p.x + dir.x, p.y + dir.y, p.z + dir.z);
    cam.updateMatrixWorld();
    renderer.render(scene, cam);
  }
  renderer.setRenderTarget(prevTarget);
}
