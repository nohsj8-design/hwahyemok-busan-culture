// Catch module/CDN/WebGL failures and offer a useful way back.
const timer=setTimeout(()=>{
 const loading=document.querySelector('#loading .ld-sub');
 if(loading)loading.textContent='로딩이 오래 걸립니다. 인터넷 연결과 WebGL 지원을 확인해주세요.';
},20000);
try{await import('./main.js?v=2dc94ba0912d');}
catch{
 const stage=document.querySelector('#loading');
 if(stage){stage.classList.remove('out');stage.replaceChildren();
  const box=document.createElement('div');box.id='world-error';
  const p=document.createElement('p');p.textContent='광장을 열지 못했습니다. 3D 그래픽(WebGL) 지원과 인터넷 연결을 확인한 뒤 다시 시도해주세요.';
  const retry=document.createElement('a');retry.href=location.pathname;retry.textContent='다시 시도';
  const home=document.createElement('a');home.href='/main.html';home.target='_top';home.textContent='화혜목 MAIN으로';
  box.append(p,retry,home);stage.append(box);
 }
}finally{clearTimeout(timer);}
