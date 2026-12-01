const marks={
youtube:'<svg class="platform-mark" viewBox="0 0 24 18" aria-label="YouTube" role="img"><rect x="0" y="1" width="24" height="16" rx="5" fill="#e94b35"/><path d="m10 5 7 4-7 4z" fill="white"/></svg>',
instagram:'<svg class="platform-mark" viewBox="0 0 20 20" aria-label="Instagram" role="img"><rect x="2" y="2" width="16" height="16" rx="5" fill="none" stroke="#ce4c83" stroke-width="2"/><circle cx="10" cy="10" r="4" fill="none" stroke="#ce4c83" stroke-width="2"/><circle cx="15" cy="5" r="1" fill="#ce4c83"/></svg>'};


const main=document.querySelector('main');
const query=new URLSearchParams(location.search);
const view=query.get('view')||'home';
const fields=['음악','퍼포먼스','비주얼','크래프트','영상','자유'];
const maps=[
  ['seomyeon','서면','/assets/board/seomyeon-night.jpg'],['gwangalli','광안리','/assets/magazine/gwangalli.jpg'],
  ['gunamro','구남로','/assets/magazine/gunamro.jpg'],['busanstation','부산역','/assets/magazine/busanstation.jpg'],
];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(page,params={})=>'/?'+new URLSearchParams({view:page,...params});
const link=(page,params,label)=>`<a href="${escape(url(page,params))}">${escape(label)}</a>`;
let posts=[],mapIndex=Math.max(0,maps.findIndex(([id])=>id===query.get('map')));
const sorted=()=>[...posts].sort((a,b)=>b.picks-a.picks||b.createdAt-a.createdAt);
let toastTimer;
// hotfix3: 아이콘 헬퍼 · 검색 강조 · 상태 화면(오류/오프라인/404) · 연결 토스트
const ic=(name,cls='ic')=>`<svg class="${cls}" aria-hidden="true"><use href="/assets/board/icons.svg#i-${name}"/></svg>`;
const hl=t=>{const q=new URLSearchParams(location.search).get('q');const e=escape(t);if(!q)return e;const k=escape(q);return e.split(k).join('<mark>'+k+'</mark>')};
function stateBlock(kind,title,actions){return `<section class="detail state state-${kind}"><div class="state-inner">${kind==='404'?'<p class="state-code" aria-hidden="true">404</p>':ic(kind==='offline'?'wifi-off':'circle-alert')}<h1>${escape(title)}</h1><div class="state-actions">${actions}</div></div></section>`}
addEventListener('offline',()=>toast('오프라인'));addEventListener('online',()=>toast('다시 연결됨'));
function toast(text,num){document.querySelector('.toast')?.remove();clearTimeout(toastTimer);const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=text;if(num!=null){const b=document.createElement('b');b.textContent=num;t.append(b)}document.body.append(t);toastTimer=setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),220)},2400)}
const recent=()=>[...posts].sort((a,b)=>b.createdAt-a.createdAt);
const tone=p=>[14,235,105,43,280,175,318][Math.max(0,posts.indexOf(p))%7];
function row(p,i){return `<a class="row" href="${escape(url('post',{id:p.id}))}"><span class="rank">${String(i+1).padStart(2,'0')}</span><span class="score">▴ ${p.picks}</span><span><strong>${escape(p.title)}</strong><small>${escape(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small></span><i class="gradient thumb-mini" style="--tone:${tone(p)}"></i></a>`}
function title(a,b=''){return `<div class="section-title"><b>${a}</b><small>${b}</small></div>`}
function plaza(){
  return `<section class="metro"><div class="metro-head"><b>METAVERSE</b><div><button type="button" data-slide="-1" aria-label="이전 맵">‹</button><button type="button" data-slide="1" aria-label="다음 맵">›</button></div></div>
  <div class="metro-track" aria-label="부산 맵 선택">${maps.map(([id,name,src])=>`<a href="/worlds/busan/index.html?map=${id}" aria-label="${name} 맵 입장"><img src="${src}" alt=""><strong>${name} ↗</strong></a>`).join('')}</div></section>`;
}
function setupMaps(){
  const rail=main.querySelector('.metro-track');
  if(!rail)return;
  const cards=[...rail.children],buttons=main.querySelectorAll('[data-slide]');
  const index=()=>cards.reduce((best,card,i)=>Math.abs(card.offsetLeft-rail.scrollLeft)<Math.abs(cards[best].offsetLeft-rail.scrollLeft)?i:best,0);
  function sync(){buttons[0].disabled=rail.scrollLeft<2;buttons[1].disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2}
  for(const button of buttons)button.onclick=()=>{const target=Math.max(0,Math.min(cards.length-1,index()+Number(button.dataset.slide)));rail.scrollTo({left:cards[target].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})};
  rail.scrollLeft=cards[mapIndex].offsetLeft;
  rail.addEventListener('scroll',sync,{passive:true});new ResizeObserver(sync).observe(rail);sync();
}
// Only the five supplied demo entries have illustrative comments and badges.
const demoComments = [24,18,12,15,9];
function weeklyMobile(ranked) {
  const items = ranked.slice(0,5).map((p,i) => {
    const demo = p.demo && /^example-([0-4])$/.exec(p.id);
    const badge = !demo ? '' : p.id === 'example-3'
      ? '<span class="pending">확인 중</span>'
      : '<span class="sample-check" aria-label="예시 인증 표시"></span>';
    const cover = demo
      ? `<img class="weekly-cover" src="/assets/board/weekly/${p.id}.png" width="68" height="68" alt="">`
      : `<span class="weekly-cover gradient" style="--tone:${tone(p)}"></span>`;
    return `<li><a href="${escape(url('post',{id:p.id}))}">
      <b class="weekly-rank">${i+1}</b><div class="weekly-copy">
      <strong>${escape(p.title)}</strong><div class="weekly-author">${escape(p.author)} ${badge} · ${escape(p.category)}</div>
      <div class="weekly-count"><span aria-label="픽 ${p.picks}개"><i aria-hidden="true"></i> ${p.picks}</span>
      ${demo ? `<span aria-label="예시 댓글 ${demoComments[demo[1]]}개">댓글 ${demoComments[demo[1]]}</span>` : ''}</div></div>${cover}</a></li>`;
  }).join('');
  return `<div class="weekly-mobile"><div class="weekly-heading"><h2>
    <svg viewBox="0 0 18 22" width="16" height="20" aria-hidden="true"><path fill="#ff650d" d="M9 0c2 4 5 5 4 10 1-1 2-2 2-4 6 9 1 16-6 16C2 22-2 15 3 8c0 3 1 4 2 5C3 7 9 5 9 0Z"/><path fill="#ffbf24" d="M10 11c0 3 3 4 3 7 0 5-9 5-9-1 0-2 1-4 2-5 0 3 1 4 2 4 0-2 2-3 2-5Z"/></svg>이번 주 픽</h2>
    <a href="/?view=weekly"><small>전체 보기 ›</small></a></div><ol>${items}</ol></div>`;
}

function recentRow(p) {
  const time = new Intl.DateTimeFormat('ko-KR', {hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'}).format(p.createdAt);
  return `<a class="recent-row" href="${escape(url('post',{id:p.id}))}"><time datetime="${new Date(p.createdAt).toISOString()}">${time}</time><span><strong>${escape(p.title)}</strong><small>${escape(p.category)} · ${p.demo?'예시 작품':'등록 작품'}</small></span></a>`;
}

function home(){
  main.innerHTML=`<section class="hero"><h1>누구나 예술가가 되는<br>부산 <em>화혜목</em></h1></section>
  <nav class="mobile-tabs"><a href="/?view=weekly">추천</a><a href="#feed">새 글</a>${link('board',{},'보드')}${link('plaza',{},'METAVERSE')}${link('performance',{},'이달의 공연')}</nav>
  <div class="columns"><section class="left" id="weekly">${weeklyMobile(sorted())}${title(link('weekly',{},'이번 주 픽'),link('weekly',{},'전체 보기 →'))}${sorted().slice(0,7).map(row).join('')}<div class="sub">${title('보드','분야별 게시판')}${fields.map(f=>link('board',{field:f},f+' →')).join('')}</div></section>
  <section class="center">${plaza()}<div class="queue">${title('전광판 다음 순서','시연 예시')}${sorted().slice(1,3).map(row).join('')}</div><a class="show" href="/?view=performance"><img src="/assets/redesign/logo/logo-mark-128.png" width="54" height="54" alt=""><small>이달의 공연 · 예시</small><br>12월, 예시 아티스트 A가 부산 무대에 서요 ↗</a></section>
  
  </div>`;
  homeBoard();
}
function details(heading,html){main.innerHTML=`<section class="detail"><h1>${escape(heading)}</h1>${html}</section>`}
function player(p){
  if(p.url){const u=new URL(p.url);const parts=u.pathname.split('/');const id=u.hostname==='youtu.be'?parts[1]:u.searchParams.get('v')||(['embed','shorts','live'].includes(parts[1])?parts[2]:'');
    if(!u.hostname.includes('instagram')&&/^[\w-]{11}$/.test(id))return `<iframe title="YouTube 영상" src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen></iframe>`;}
  return `<div class="media gradient" style="--tone:${tone(p)}" role="img" aria-label="${p.demo?'예시 작품 이미지':'작품 표지'}"></div>`;
}
const demoMode=document.documentElement.hasAttribute('data-pick-demo');
async function request(path,opts={}){
  if(demoMode){
    const period=Math.floor((Date.now()+9*3600000-4*86400000)/604800000);
    const key=id=>'hwahyemok:weekly:'+period+':'+id;
    if(path==='/api/posts'&&!opts.method){
      const response=await fetch('/assets/board/demo-posts.json');
      if(!response.ok)throw Error('예시 작품을 불러올 수 없습니다.');
      return (await response.json()).map(p=>{const picked=localStorage.getItem(key(p.id))==='1';return {...p,picked,picks:p.picks+Number(picked)}});
    }
    const id=/^\/api\/posts\/([\w-]+)\/pick$/.exec(path)?.[1];
    const post=posts.find(p=>p.id===id);
    if(post){
      localStorage.setItem(key(id),'1');
      return {...post,picked:true,picks:post.picks+Number(!post.picked)};
    }
    throw Error('데모에서는 작품을 게시할 수 없습니다.');
  }const r=await fetch(path,opts);const data=await r.json();if(!r.ok)throw Error(data.error||'요청을 처리하지 못했습니다.');return data}
function postPage(){
  const p=posts.find(x=>x.id===query.get('id'));
  if(!p){document.title='404 · 화혜목';main.innerHTML=stateBlock('404','글을 찾을 수 없습니다',`<a class="hot" href="/?view=board">보드로</a><a class="ghost" href="/">홈</a>`);return}
  page(p.title,link('board',{field:p.category},p.category)+' / 글 보기',`
  <div class="post-byline">${paper(p,'avatar')}<div>${link('profile',{author:p.author},p.author)}<small>${escape(p.category)} · 프로필 보기</small></div>${p.demo?'<small class="pill">예시 작품</small>':''}</div>
  <div class="split"><section class="post-body"><div class="post-player">${p.demo?paper(p,'post-cover'):player(p)}${p.demo?'<small>작품 이미지 · 시연 예시</small>':''}</div>
  <p class="post-desc">${p.id==='example-0'?'[예시] 퇴근길에 늘 지나던 계단에서 처음으로 녹음해 봤어요. 바다 쪽 바람 소리도 그대로 뒀어요.':escape(p.description)}</p><small class="hashtags">#화혜목_${escape(p.author)} · ${escape(p.category)}</small><div class="actions"><button class="pick" ${p.picked?'disabled':''}>▴ ${p.picked?'픽 완료':'픽하기'} · ${p.picks}</button>
  ${p.url?`<a href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">원 채널로 가기 ↗</a>`:''}<button class="share">↗ 공유</button></div><p role="status"></p>
  <div class="mobile-journey">${group('이 글의 여정',journey(p.picks?1:0))}</div>
  ${p.demo?group('댓글 · 시연 예시',`<div class="replies">${[['예시활동명B','계단 울림이 그대로 악기 같아요.'],['예시 작성자','다음엔 해 질 때 찍어볼게요.'],['예시 방문자','바람 소리 섞인 부분이 제일 좋아요.']].map(([name,msg],i)=>'<div><i style="--swatch:'+['#d4d0f3','#f5b398','#d2d2c9'][i]+'"></i><p><b>'+name+'</b><br>'+msg+'</p></div>').join('')}</div>`):link('upload',{id:p.id},'관리자 수정')}</section>
  <aside>${group('아티스트',`<div class="artist-tile">${paper(p,'avatar')}${link('profile',{author:p.author},p.author+' →')}</div>`)}
  ${group('이 글의 여정',journey(p.picks?1:0))}${sideList('함께 볼 작품',sorted().filter(x=>x.id!==p.id).slice(0,3))}</aside></div>`);
  const btn=main.querySelector('.pick'),status=main.querySelector('[role=status]');
  btn.onclick=async()=>{btn.disabled=true;try{Object.assign(p,await request('/api/posts/'+p.id+'/pick',{method:'POST'}));btn.textContent='▴ 픽 완료 · '+p.picks;toast('픽 완료',p.picks)}catch(e){btn.disabled=false;status.textContent=e.message}};
  main.querySelector('.share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('링크 복사됨')}catch{toast(location.href)}};
}
function upload(){ if(demoMode)return page('링크 올리기','관리자',`<section class="group empty">${ic('link')}<b>시연 데모</b><span>예시 작품 픽 가능</span><a class="hot" href="/?view=board">보드 보기</a></section>`);
  const p=posts.find(x=>x.id===query.get('id')&&!x.demo)||{};
  page(p.id?'글 수정':'링크 올리기','관리자 등록',`<p class="intro-line">YouTube 또는 Instagram 작품 링크와 활동명을 소개합니다.</p>
  <nav class="form-steps" aria-label="등록 순서"><a href="#source">01 링크 붙여넣기</a><a href="#intro">02 소개</a><a href="#tags">03 태그 확인</a></nav>
  <div class="split"><form class="publish"><section id="source"><h2><small>01</small> 링크 붙여넣기</h2><output class="step-summary"></output><label>원본 URL<input name="url" type="url" required value="${escape(p.url)}" placeholder="https://"></label></section>
  <section id="intro"><h2><small>02</small> 소개</h2><output class="step-summary"></output><label>제목<input name="title" required maxlength="100" value="${escape(p.title)}"></label><label>활동명<input name="author" required maxlength="40" value="${escape(p.author)}"></label><label>분야<select name="category">${fields.map(f=>`<option ${p.category===f?'selected':''}>${f}</option>`).join('')}</select></label><label>소개<textarea name="description" maxlength="1200">${escape(p.description)}</textarea></label></section>
  <section id="tags"><h2><small>03</small> 태그 확인</h2><p>원본 게시물의 소개 글에서 활동명과 해시태그를 확인해 주세요.</p><div class="tag-preview"></div><label>관리자 키<input name="key" type="password" required autocomplete="off"></label></section>
  <div class="form-buttons"><button type="button" class="previous">이전</button><button type="button" class="next hot">다음</button><button type="submit" class="submit hot">게시하기</button></div><p role="status"></p></form><aside class="preview-side">${group('게시물 미리보기',paper({demo:false})+'<h3 class="live-title"></h3><p class="live-author"></p>')}</aside></div>`);
  const form=main.querySelector('form');
  function preview(){const values=new FormData(form);main.querySelector('.live-title').textContent=values.get('title')||'작품 제목';main.querySelector('.live-author').textContent=(values.get('author')||'활동명')+' · '+values.get('category');main.querySelector('.tag-preview').textContent='#화혜목  #화혜목_'+(values.get('author')||'활동명')}
  const sections=[...form.querySelectorAll('section')],tabs=[...main.querySelectorAll('.form-steps a')];let step=0;
  function setStep(i){
    step=i;form.dataset.step=String(i);
    sections.forEach((s,j)=>s.classList.toggle('editing',i===j));
    tabs.forEach((a,j)=>a.setAttribute('aria-current',i===j?'step':'false'));
    sections[0].querySelector('output').textContent=form.elements.url.value||'원본 URL을 입력하세요.';
    sections[1].querySelector('output').textContent=[form.elements.title.value,form.elements.author.value,form.elements.category.value].filter(Boolean).join(' · ');
  }
  tabs.forEach((a,i)=>a.onclick=e=>{e.preventDefault();setStep(i);sections[i].scrollIntoView({block:'nearest'})});
  form.querySelector('.previous').onclick=()=>setStep(Math.max(0,step-1));
  form.querySelector('.next').onclick=()=>{if([...sections[step].querySelectorAll('input,textarea,select')].every(el=>el.reportValidity()))setStep(Math.min(2,step+1))};
  form.addEventListener('invalid',e=>{const i=sections.indexOf(e.target.closest('section'));if(i>=0)setStep(i)},true);
  form.addEventListener('input',()=>{preview();setStep(step)});preview();setStep(0);
  form.onsubmit=async e=>{e.preventDefault();const {key,...data}=Object.fromEntries(new FormData(form));form.querySelector('.submit').disabled=true;try{const saved=await request('/api/posts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({...data,id:p.id})});location.assign(url('post',{id:saved.id}))}catch(err){form.querySelector('[role=status]').textContent=err.message;form.querySelector('.submit').disabled=false}};
}
function page(heading, trail, body) {
  document.title = heading + ' · 화혜목';
  const labels={weekly:heading,board:heading==='보드'?'보드':heading+' 보드',post:'글 보기',profile:heading,upload:heading,plaza:heading,performance:heading,search:heading};
  main.innerHTML = `<nav class="detail-bar" aria-label="상세페이지 메뉴"><a href="${view==='post'?'/?view=board':'/'}" aria-label="상위 화면">${view==='upload'?'×':'‹'}</a><b>${escape(labels[view])}</b>${view==='board'?'<a href="/?view=search" aria-label="검색"><svg class="ui-icon"><use href="/assets/board/icons.svg#search"/></svg></a>':'<i></i>'}</nav><article class="inside page-${view}"><h1>${escape(heading)}</h1>${body}</article>`;
}
function paper(p, extra='') {
  const demo = p.demo && /^example-[0-4]$/.test(p.id);
  const artIndex = p.id==='example-0' ? 0 : p.cover;
  const style = Number.isInteger(artIndex) && artIndex>=0 && artIndex<=5 ? `background-image:url(/assets/board/weekly/work-${artIndex}.jpg)` : demo ? `background-image:url('/assets/board/weekly/${p.id}.png')` : `--tone:${tone(p)}`;
  return `<div aria-hidden="true" class="paper gradient ${extra}" style="${style}"></div>`;
}
function listItem(p, i) {
  return `<a class="story-line" href="${escape(url('post',{id:p.id}))}"><span class="ordinal">${i+1}</span><span><strong>${hl(p.title)}</strong><small>${hl(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small><small class="votes">▴ ${p.picks}</small></span>${paper(p,'tiny')}</a>`;
}
function group(label, body) { return `<section class="group"><h2>${label}</h2>${body}</section>`; }
function sideList(label, items) {return group(label,items.map(listItem).join('')||'<p>아직 등록된 글이 없습니다.</p>');}
function journey(stage) {
  const labels=['링크 올리기','픽','광장 전광판','운영자 선정','이달의 공연'];
  return `<ol class="journey">${labels.map((name,i)=>`<li class="${i===stage?'current':''}"><span>${i+1}</span>${name}</li>`).join('')}</ol>`;
}
function boardPage() {
  const field=query.get('field')||'', search=query.get('q')||'', order=query.get('sort')||'recent';
  const topic=query.get('topic')||'';
  const list=(order==='pick'?sorted():recent()).filter(p=>(!field||p.category===field)&&(!topic||(p.topic||(p.id==='example-0'?'자작곡':'연주'))===topic)&&(p.title+' '+p.author).includes(search));
  const filters=['',...fields].map(f=>`<a class="${f===field?'chosen':''}" href="${escape(url(view,{field:f,sort:order,q:search}))}">${f||'전체'}</a>`).join('');
  const musicTabs=['','자작곡','연주','커버','합주','질문'].map(t=>`<a class="${t===topic?'chosen':''}" href="${escape(url(view,{field,topic:t,sort:order,q:search}))}">${t||'전체'}</a>`).join('');
  const best=[...list].sort((a,b)=>b.picks-a.picks)[0];
  page(view==='search'?'검색':field||'보드','분야별 보드',`<div class="split"><section><nav class="chips">${field==='음악'?musicTabs:filters}</nav>${best?`<a class="board-highlight" href="${escape(url('post',{id:best.id}))}">▴ 이번 주 픽 · ${escape(best.title)} · 픽 ${best.picks}</a>`:''}
  <form class="finder"><input type="hidden" name="view" value="${escape(view)}"><input type="hidden" name="field" value="${escape(field)}"><input type="hidden" name="sort" value="${escape(order)}"><input name="q" aria-label="작품명 또는 활동명" value="${escape(search)}" placeholder="작품명 또는 활동명"><button>검색</button></form>
  <div class="list-head"><b>${list.length}개 글</b><span>${link(view,{field,topic,q:search,sort:'recent'},'새 글순')} · ${link(view,{field,topic,q:search,sort:'pick'},'픽 많은 순')}</span></div>${list.map(listItem).join('')||`<div class="empty search-empty">${ic('search-x')}<b>결과 없음</b>${search?`<span>“${escape(search)}”</span>`:''}<a class="ghost" href="/?view=board">보드 전체</a></div>`}</section>
  <aside>${sideList('이번 주 픽',sorted().slice(0,3))}${group('분야별 보드',filters)}</aside></div>`);
}
function profilePage() {
  const author=query.get('author');
  if(!author)return page('활동명 프로필','프로필',`<div class="artist-grid">${[...new Set(posts.map(p=>p.author))].map(a=>`<a class="artist-tile" href="${escape(url('profile',{author:a}))}">${paper(posts.find(p=>p.author===a),'avatar')}<b>${escape(a)}</b></a>`).join('')}</div>`);
  const works=recent().filter(p=>p.author===author);
  if(!works.length)return page('활동명을 찾을 수 없습니다','프로필',link('profile',{},'활동명 목록'));
  const p=works[0];
  page(author,'활동명 프로필',`<div class="profile-head">${paper(p,'avatar')}<div><h2>${escape(author)}</h2><b>${escape(p.category)}${p.demo?' · 예시 프로필':''}</b><p>${escape(p.description)}</p></div><div class="stats"><div><b>${works.length}</b>올린 글</div><div><b>${works.reduce((s,p)=>s+p.picks,0)}</b>이번 주 받은 픽</div><div><b>${p.author==='예시활동명A'?1:0}</b>이달의 공연</div></div></div>
  ${group('여정 배지',journey(works.some(x=>x.picks>0)?1:0))}
  <section class="group"><h2>올린 글 ${works.length}</h2><div class="work-grid">${works.map(p=>`<a href="${escape(url('post',{id:p.id}))}">${paper(p)}<strong>${escape(p.title)}</strong><small>${escape(p.category)} · 픽 ${p.picks}</small></a>`).join('')}</div></section>`);
}
function plazaPage(){
  page('METAVERSE','부산 월드',`<div class="split plaza-layout"><section>${plaza()}</section><aside>${sideList('전광판 상영 순서 · 시연 예시',sorted().slice(0,4))}</aside></div>`);
}
function performancePage(){
  const artist=posts.find(p=>p.id==='example-0');if(!artist)return page('이달의 공연','공연','<p>공연 안내를 준비하고 있습니다.</p>');
  page('이달의 공연','공연',`<div class="concert"><figure>${paper(artist,'poster')}<figcaption>공연 포스터 · 예시</figcaption><div class="poster-caption"><small>12월의 아티스트 · 예시</small><h2>${escape(artist.author)}<br>골목 계단 라이브</h2></div></figure><section><small>12월의 아티스트 · 예시</small><h2>${escape(artist.author)}<br>골목 계단 라이브</h2><dl><dt>일정</dt><dd>12월 20일 오후 6시 (예시)</dd><dt>장소</dt><dd>부산 서면 예시 공연장</dd><dt>입장</dt><dd>무료 · 선착순 (예시)</dd><dt>대표작</dt><dd>${escape(artist.title)}</dd></dl><p>발표용 공연 시나리오입니다.</p><div class="actions">${link('post',{id:artist.id},'대표작 보기')}${link('profile',{author:artist.author},'아티스트 프로필')}</div></section></div>
  <div class="bottom-panels"><div class="desktop-feature">${group('대표작',`<a href="${url('post',{id:artist.id})}">${paper(artist)}<strong>${escape(artist.title)}</strong></a>`)}</div><div class="partner-panel">${group('후원 파트너 · 예시','<p class="partner">예시 카페 A · 음료 후원</p><p class="partner">예시 구청 문화과 · 장소 협력</p>')}</div>${sideList('다음 달 후보 · 예시',sorted().filter(p=>p.demo&&p.id!==artist.id).slice(0,3))}</div>`);
}

function render(){
  if(view==='home')return home();if(view==='post')return postPage();if(view==='upload')return upload();
  if(view==='board'||view==='search')return boardPage();
  if(view==='weekly')return weeklyPage();
  if(view==='profile')return profilePage();
  if(view==='plaza')return plazaPage();
  if(view==='performance')return performancePage();
  document.title='404 · 화혜목';main.innerHTML=stateBlock('404','페이지를 찾을 수 없습니다','<a class="hot" href="/">홈으로</a><a class="ghost" href="/?view=board">보드</a>');
}
try{posts=await request('/api/posts');render();setupMaps();if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()}catch(e){const off=!navigator.onLine;main.innerHTML=stateBlock(off?'offline':'error',off?'오프라인':'게시판을 불러올 수 없습니다',`<button type="button" class="hot retry">${ic('rotate-cw')}다시 시도</button>`);main.querySelector('.retry').onclick=e=>{const b=e.currentTarget;b.disabled=true;b.setAttribute('aria-busy','true');b.innerHTML=ic('loader-circle')+'다시 시도';setTimeout(()=>location.reload(),400)}}

for(const a of document.querySelectorAll('.dock a,header nav a,.account a:not(.hot)')){const target=new URL(a.href);if(!target.hash&&(target.searchParams.get('view')||'home')===view)a.setAttribute('aria-current','page')}

function weekRange(offset){
  const day=86400000;
  const monday=Math.floor((Date.now()+9*3600000-4*day)/(7*day))*7*day+4*day+offset*7*day;
  const format=t=>{const d=new Date(t);return (d.getUTCMonth()+1)+'.'+d.getUTCDate()};
  return format(monday)+' – '+format(monday+6*day);
}
function weeklyPage(){
  const past=query.get('period')==='last';
  const field=fields.includes(query.get('field'))?query.get('field'):'전체';
  const heading=past?'지난주 픽':'이번 주 픽';
  const route=(f,previous)=>escape(url('weekly',{...(f!=='전체'?{field:f}:{}),...(previous?{period:'last'}:{})}));
  const eligible=sorted().filter(p=>p.id!=='example-3'&&(field==='전체'||p.category===field));
  const last=eligible.filter(p=>p.lastPicks>0).sort((a,b)=>b.lastPicks-a.lastPicks||b.createdAt-a.createdAt);
  const ranking=past?last:eligible;
  function item(p,i,compact){
    const href=escape(url('post',{id:p.id}));
    const art=p.demo?'wk-art wk-art-'+(1+Math.max(0,posts.filter(x=>x.demo).indexOf(p))%7):'wk-art';
    const count='▴ '+(past?p.lastPicks:p.picks);
    const action=past?'':`<button type="button" data-week-pick="${escape(p.id)}" ${p.picked?'disabled':''}>${p.picked?'✓ 픽함':'▴ 픽하기'}</button>`;
    return `<div class="${compact?'wk-row':'wk-card'}"><b class="wk-rank">${i+1}</b><a class="${art}" style="--tone:${tone(p)}" href="${href}" aria-label="${escape(p.title)}"></a><div class="wk-info"><a href="${href}">${escape(p.title)}</a><small>${escape(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small></div><div class="wk-action"><b>${count}</b>${action}</div></div>`;
  }
  page(heading,heading,`<div class="wk-heading"><div><h2>${past?'지난주':'이번 주'} <em>픽</em></h2></div><b>${weekRange(past?-1:0)}</b></div>
  <nav class="wk-filters" aria-label="분야">${['전체',...fields].map(f=>`<a href="${route(f,past)}" ${field===f?'aria-current="page"':''}>${f}</a>`).join('')}</nav>
  ${ranking.length?`<div class="wk-top">${ranking.slice(0,3).map((p,i)=>item(p,i,false)).join('')}</div>`:`<div class="empty wk-empty">${ic('clock')}<span>집계 없음</span></div>`}
  <div class="wk-columns"><section>${ranking.length>3?`<h3>4위부터</h3>${ranking.slice(3).map((p,i)=>item(p,i+3,true)).join('')}`:''}</section>
  <aside><h3>${past?'이번 주 픽':'지난주 픽'} <small>${weekRange(past?0:-1)}</small></h3>${(past?eligible:last).slice(0,3).map((p,i)=>`<p>${i+1}. ${link('post',{id:p.id},p.title)}</p>`).join('')||`<div class="empty">${ic('clock')}<span>${past?'이번 주':'지난주'} 집계 없음</span></div>`}<a href="${route(field,!past)}">${past?'이번 주':'지난주'} 픽 전체 보기 →</a></aside></div><p role="status"></p>`);
  main.querySelectorAll('[data-week-pick]').forEach(button=>button.onclick=async()=>{
    button.disabled=true;
    try{
      const p=await request('/api/posts/'+encodeURIComponent(button.dataset.weekPick)+'/pick',{method:'POST',body:'{}'});
      posts=posts.map(x=>x.id===p.id?p:x);
      weeklyPage();
      toast('픽 완료',p.picks);
    }catch(e){button.disabled=false;main.querySelector('[role=status]').textContent=e.message}
  });
}


function homeBoard(){
 const left=document.querySelector('#weekly');if(!left)return false;
 left.innerHTML='<section class="board-preview"><div class="section-title"><b>보드</b><small><a href="/?view=board">전체 보기 →</a></small></div><nav class="preview-tabs"><button class="on" data-sort="recent">새 글</button><button data-sort="pick">이번 주 픽</button></nav><div class="preview-list"></div></section>';
 function render(sort){
 const list=[...posts].sort((a,b)=>sort==='pick'?b.picks-a.picks:b.createdAt-a.createdAt);
 left.querySelector('.preview-list').innerHTML=list.slice(0,7).map((p,i)=>{
 const platform=p.url?(p.url.includes('instagram')?'instagram':'youtube'):(p.demo?(i%3===1?'instagram':'youtube'):null);
 return `<a class="preview-post" href="/?view=post&id=${encodeURIComponent(p.id)}"><div class="preview-copy"><strong>${escape(p.title)}</strong>${platform?marks[platform]:''}<small>${escape(p.category)} · ${escape(p.author)} · ${p.demo?'예시':'등록 작품'}</small></div><span class="preview-votes">${p.picks}</span></a>`;
 }).join('');
 }
 left.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{left.querySelectorAll('[data-sort]').forEach(x=>x.classList.toggle('on',x===b));render(b.dataset.sort)});
 render('recent');return true;
}
