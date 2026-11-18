// Catch module/CDN/WebGL failures and offer a useful way back.
const timer=setTimeout(()=>{
 const loading=document.querySelector('#loading .ld-sub');
 if(loading)loading.textContent='불러오는 데 시간이 걸리고 있습니다. 인터넷 연결을 확인해 주세요.';
},20000);
try{await import('./main.js?v=5c021a3066af');}
catch{
 const stage=document.querySelector('#loading');
 if(stage){stage.classList.remove('out');stage.replaceChildren();
  const box=document.createElement('div');box.id='world-error';
  const p=document.createElement('p');p.textContent='광장을 열지 못했습니다. 이 브라우저에서 3D 화면을 지원하지 않을 수 있습니다. 크롬 또는 엣지에서 다시 열어 주세요.';
  const retry=document.createElement('a');retry.href=location.pathname;retry.textContent='다시 시도';
  const home=document.createElement('a');home.href='/main.html';home.target='_top';home.textContent='화혜목 MAIN으로';
  box.append(p,retry,home);stage.append(box);
 }
}finally{clearTimeout(timer);}
