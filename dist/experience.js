// UI-only interactions: no remote API, personal data or persistent progress.
const all=(s)=>[...document.querySelectorAll(s)];
let toastTimer;
document.addEventListener('click',event=>{
 const filter=event.target.closest('[data-artist-filter]');
 if(filter){
  all('[data-artist-filter]').forEach(b=>{const selected=b===filter;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  all('.artist-card').forEach(card=>card.hidden=filter.dataset.artistFilter!=='all'&&!card.classList.contains('axis-'+filter.dataset.artistFilter));
 }
 const collection=event.target.closest('[data-collection-filter]');
 if(collection){
  all('[data-collection-filter]').forEach(b=>{const selected=b===collection;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  all('.book-card').forEach(card=>card.hidden=collection.dataset.collectionFilter==='memory');
 }
 const spot=event.target.closest('[data-spot]');
 if(spot){
  all('[data-spot]').forEach(b=>{b.classList.toggle('is-active',b===spot);b.setAttribute('aria-expanded',String(b===spot));});
  const locked=spot.dataset.spot==='locked';
  document.querySelector('#spot-detail h3').textContent=locked?'아직 열리지 않은 자리입니다':'이 자리의 기록은 아직 없습니다';
  document.querySelector('#spot-detail p').textContent=locked?'준비 중인 스팟입니다. 현재 진행이나 배지를 획득하지 않습니다.':'핀 탐색 시연입니다. 예술가·영상·음원은 아직 연결하지 않았습니다.';
  document.querySelector('.quest-meta').lastChild.textContent=spot.dataset.spot==='heritage'?'무형유산 · 장인 · 스팟 미정':locked?'잠김 · 준비 중':'인디 · 거리예술 · 스팟 미정';
  document.body.classList.add('show-toast');clearTimeout(toastTimer);toastTimer=setTimeout(()=>document.body.classList.remove('show-toast'),2200);
 }
 if(event.target.closest('[data-action="sound"]')){
  document.querySelector('.sound-toggle span').textContent='음원 미연결';
  document.querySelector('.sound-toggle').setAttribute('aria-label','음원 미연결: 재생할 소리가 없습니다');
 }
});
