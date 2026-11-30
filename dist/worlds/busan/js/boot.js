// 개발용: 미리보기 창이 가려져 화면 갱신이 멈출 때 ?debug&rafpoly 로 시간 기반 갱신을 쓴다
{const q=new URLSearchParams(location.search);if(q.has('debug')&&q.has('rafpoly'))window.requestAnimationFrame=(cb)=>setTimeout(()=>cb(performance.now()),16);}
// 글꼴을 미리 받기 시작한다 (main.js 와 three.js 를 받는 동안 함께. 표지판을 그리기 전에 main.js 가 다시 기다린다)
try{document.fonts.load('40px "Jua"','서면로터리부산역광장광안리해변해운대구남로TAXI');document.fonts.load('700 20px "Noto Sans KR"','서면로터리');}catch{}
// Catch module/CDN/WebGL failures and offer a useful way back.
const timer=setTimeout(()=>{
 const loading=document.querySelector('#loading .ld-sub');
 if(loading)loading.textContent='불러오는 데 시간이 걸리고 있습니다. 인터넷 연결을 확인해 주세요.';
},20000);
try{await import('./main.js');}
catch(e){
 if(new URLSearchParams(location.search).has('debug'))console.error('boot', e);      // 개발 중에만 원인을 콘솔에
 const stage=document.querySelector('#loading');
 if(stage){stage.classList.remove('out');stage.replaceChildren();
  const box=document.createElement('div');box.id='world-error';
  const p=document.createElement('p');p.textContent='광장을 열지 못했습니다. 이 브라우저에서 3D 화면을 지원하지 않을 수 있습니다. 크롬 또는 엣지에서 다시 열어 주세요.';
  const retry=document.createElement('a');retry.href=location.pathname;retry.textContent='다시 시도';
  const home=document.createElement('a');home.href='/main.html';home.target='_top';home.textContent='화혜목 MAIN으로';
  box.append(p,retry,home);stage.append(box);
 }
}finally{clearTimeout(timer);}
