const marks={
youtube:'<svg class="platform-mark" viewBox="0 0 24 18" aria-label="YouTube" role="img"><rect x="0" y="1" width="24" height="16" rx="5" fill="#F04432"/><path d="m10 5 7 4-7 4z" fill="white"/></svg>',
instagram:'<svg class="platform-mark" viewBox="0 0 20 20" aria-label="Instagram" role="img"><rect x="2" y="2" width="16" height="16" rx="5" fill="none" stroke="#ce4c83" stroke-width="2"/><circle cx="10" cy="10" r="4" fill="none" stroke="#ce4c83" stroke-width="2"/><circle cx="15" cy="5" r="1" fill="#ce4c83"/></svg>'};


function platformMark(p){
 const platform=p.url?(p.url.includes('instagram')?'instagram':'youtube'):(p.demo?(posts.indexOf(p)%3===1?'instagram':'youtube'):null);
 return platform?marks[platform]:'';
}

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
function row(p,i){return `<a class="row" href="${escape(url('post',{id:p.id}))}"><span class="rank">${String(i+1).padStart(2,'0')}</span><span class="score">▴ ${p.picks}</span><span><strong>${escape(p.title)}</strong><small>${escape(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small></span>${platformMark(p)}</a>`}
function title(a,b=''){return `<div class="section-title"><b>${a}</b><small>${b}</small></div>`}
function plaza(){
 return `<section class="metro"><div class="metro-head"><b>BUSAN METAVERSE !!</b></div><div class="metro-banner"><div class="metro-track" aria-label="부산 맵 선택">${maps.map(([id,name,src])=>`<article class="metro-slide"><img src="${src}" alt="${name} 실제 플레이 화면"><div class="metro-caption"><h2>${name}</h2><a class="metro-enter" href="/worlds/busan/index.html?map=${id}">▶ 입장하기</a></div></article>`).join('')}</div><button type="button" class="metro-arrow prev" data-slide="-1" aria-label="이전 맵">‹</button><button type="button" class="metro-arrow next" data-slide="1" aria-label="다음 맵">›</button><div class="metro-dots" aria-label="맵 선택">${maps.map(([,name],i)=>`<button type="button" data-map="${i}" aria-label="${name}" aria-pressed="false"></button>`).join('')}</div></div></section>`;
}
function setupMaps(){
 const rail=main.querySelector('.metro-track');if(!rail)return;
 const cards=[...rail.children],dots=[...main.querySelectorAll('[data-map]')];
 const index=()=>cards.reduce((best,card,i)=>Math.abs(card.offsetLeft-rail.scrollLeft)<Math.abs(cards[best].offsetLeft-rail.scrollLeft)?i:best,0);
 const move=i=>rail.scrollTo({left:cards[(i+cards.length)%cards.length].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 for(const button of main.querySelectorAll('[data-slide]'))button.onclick=()=>move(index()+Number(button.dataset.slide));
 for(const dot of dots)dot.onclick=()=>move(Number(dot.dataset.map));
 function sync(){dots.forEach((dot,i)=>dot.setAttribute('aria-pressed',String(i===index())))}
 rail.scrollLeft=cards[mapIndex].offsetLeft;rail.addEventListener('scroll',sync,{passive:true});new ResizeObserver(sync).observe(rail);sync();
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
    <svg viewBox="0 0 18 22" width="16" height="20" aria-hidden="true"><path fill="#F04432" d="M9 0c2 4 5 5 4 10 1-1 2-2 2-4 6 9 1 16-6 16C2 22-2 15 3 8c0 3 1 4 2 5C3 7 9 5 9 0Z"/><path fill="#ffbf24" d="M10 11c0 3 3 4 3 7 0 5-9 5-9-1 0-2 1-4 2-5 0 3 1 4 2 4 0-2 2-3 2-5Z"/></svg>이번 주 픽</h2>
    <a href="/?view=weekly"><small>전체 보기 ›</small></a></div><ol>${items}</ol></div>`;
}

function recentRow(p) {
  const time = new Intl.DateTimeFormat('ko-KR', {hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'}).format(p.createdAt);
  return `<a class="recent-row" href="${escape(url('post',{id:p.id}))}"><time datetime="${new Date(p.createdAt).toISOString()}">${time}</time><span><strong>${escape(p.title)}</strong><small>${escape(p.category)} · ${p.demo?'예시 작품':'등록 작품'}</small></span></a>`;
}

function home(){
  main.innerHTML=`<section class="hero"><h1>누구나 예술가가 되는<br>부산 <em>화혜목</em></h1></section>
  <nav class="mobile-tabs"><a href="/?view=weekly">추천</a><a href="#feed">새 글</a>${link('board',{},'게시판')}${link('plaza',{},'부산메타버스')}${link('performance',{},'이달의 공연')}</nav>
  <div class="columns"><section class="left" id="weekly">${weeklyMobile(sorted())}${title(link('weekly',{},'이번 주 픽'),link('weekly',{},'전체 보기 →'))}${sorted().slice(0,7).map(row).join('')}<div class="sub">${title('게시판','분야별 게시판')}${fields.map(f=>link('board',{field:f},f+' →')).join('')}</div></section>
  <section class="center">${plaza()}<div class="queue">${title('전광판 다음 순서','시연 예시')}${sorted().slice(1,3).map(row).join('')}</div><a class="show concert-invite" href="/?view=performance"><div class="concert-invite-copy"><small>이달의 공연 · 공연 예시</small><strong>겨울 바다, 골목 라이브</strong><span>12.20 · 오후 6시 &nbsp; | &nbsp; 부산 서면 &nbsp; | &nbsp; 무료 입장</span></div><span class="concert-invite-link">공연 보기 ↗</span></a><section class="culture-news" aria-labelledby="culture-news-title"><div class="culture-news-heading"><h2 id="culture-news-title">부산 문화소식</h2><span>문화가 있는 날</span></div><div class="culture-news-genres" aria-label="문화소식 분야"><span>공연</span><span>전시</span><span>체험</span><span>문화 혜택</span></div><div class="culture-news-empty"><svg class="ui-icon" aria-hidden="true"><use href="/assets/board/icons.svg#i-clock"/></svg><div><strong>새로운 문화소식을 준비하고 있어요</strong><p>공연·전시·체험 일정과 문화 혜택을 이곳에서 만나보세요.</p></div></div></section></section>
  
  </div>`;
  homeBoard();
  import("/assets/board/culture-news.js");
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
  if(!p){document.title='404 · 화혜목';main.innerHTML=stateBlock('404','글을 찾을 수 없습니다',`<a class="hot" href="/?view=board">게시판로</a><a class="ghost" href="/">홈</a>`);return}
  page(p.title,link('board',{field:p.category},p.category)+' / 글 보기',`
  <div class="post-byline">${paper(p,'avatar')}<div>${link('profile',{author:p.author},p.author)}<small>${escape(p.category)} · 프로필 보기</small></div>${p.demo?'<small class="pill">예시 작품</small>':''}</div>
  <div class="split"><section class="post-body">${!p.demo&&p.url?'<div class="post-player">'+player(p)+'</div>':''}
  <p class="post-desc">${p.id==='example-0'?'[예시] 퇴근길에 늘 지나던 계단에서 처음으로 녹음해 봤어요. 바다 쪽 바람 소리도 그대로 뒀어요.':escape(p.description)}</p><small class="hashtags">#화혜목_${escape(p.author)} · ${escape(p.category)}</small><div class="actions"><button class="pick" ${p.picked?'disabled':''}>▴ ${p.picked?'픽 완료':'픽하기'} · ${p.picks}</button>
  ${p.url?`<a href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">원 채널로 가기 ↗</a>`:''}<button class="share">↗ 공유</button></div><p role="status"></p>
  
  ${p.demo?group('댓글 · 시연 예시',`<div class="replies">${[['예시활동명B','계단 울림이 그대로 악기 같아요.'],['예시 작성자','다음엔 해 질 때 찍어볼게요.'],['예시 방문자','바람 소리 섞인 부분이 제일 좋아요.']].map(([name,msg])=>'<div><p><b>'+name+'</b><br>'+msg+'</p></div>').join('')}</div>`):link('upload',{id:p.id},'관리자 수정')}</section>
  <aside>${group('아티스트',`<div class="artist-tile">${paper(p,'avatar')}${link('profile',{author:p.author},p.author+' →')}</div>`)}
  ${sideList('함께 볼 작품',sorted().filter(x=>x.id!==p.id).slice(0,3))}</aside></div>`);
  const btn=main.querySelector('.pick'),status=main.querySelector('[role=status]');
  btn.onclick=async()=>{btn.disabled=true;try{Object.assign(p,await request('/api/posts/'+p.id+'/pick',{method:'POST'}));btn.textContent='▴ 픽 완료 · '+p.picks;toast('픽 완료',p.picks)}catch(e){btn.disabled=false;status.textContent=e.message}};
  main.querySelector('.share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('링크 복사됨')}catch{toast(location.href)}};
}
function upload(){ if(demoMode)return uploadDemo();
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
  const labels={weekly:heading,board:heading==='게시판'?'게시판':heading+' 게시판',post:'글 보기',profile:heading,upload:heading,plaza:heading,performance:heading,search:heading};
  main.innerHTML = `<nav class="detail-bar" aria-label="상세페이지 메뉴"><a href="${view==='post'?'/?view=board':'/'}" aria-label="상위 화면">${view==='upload'?'×':'‹'}</a><b>${escape(labels[view])}</b>${view==='board'?'<a href="/?view=search" aria-label="검색"><svg class="ui-icon"><use href="/assets/board/icons.svg#search"/></svg></a>':'<i></i>'}</nav><article class="inside page-${view}"><h1>${escape(heading)}</h1>${body}</article>`;
}
function paper(){return ''}

function listItem(p, i) {
  return `<a class="story-line" href="${escape(url('post',{id:p.id}))}"><span class="ordinal">${i+1}</span><span><strong>${hl(p.title)}</strong><small>${hl(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small><small class="votes">▴ ${p.picks}</small></span>${platformMark(p)}</a>`;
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
  page(view==='search'?'검색':field||'게시판','분야별 게시판',`<div class="split"><section><nav class="chips">${field==='음악'?musicTabs:filters}</nav>${best?`<a class="board-highlight" href="${escape(url('post',{id:best.id}))}">▴ 이번 주 픽 · ${escape(best.title)} · 픽 ${best.picks}</a>`:''}
  <form class="finder"><input type="hidden" name="view" value="${escape(view)}"><input type="hidden" name="field" value="${escape(field)}"><input type="hidden" name="sort" value="${escape(order)}"><input name="q" aria-label="작품명 또는 활동명" value="${escape(search)}" placeholder="작품명 또는 활동명"><button>검색</button></form>
  <div class="list-head"><b>${list.length}개 글</b><span>${link(view,{field,topic,q:search,sort:'recent'},'새 글순')} · ${link(view,{field,topic,q:search,sort:'pick'},'픽 많은 순')}</span></div>${list.map(listItem).join('')||`<div class="empty search-empty">${ic('search-x')}<b>결과 없음</b>${search?`<span>“${escape(search)}”</span>`:''}<a class="ghost" href="/?view=board">게시판 전체</a></div>`}</section>
  <aside>${sideList('이번 주 픽',sorted().slice(0,3))}${group('분야별 게시판',filters)}</aside></div>`);
}
function profilePage() {
  const author=query.get('author');
  if(!author)return page('활동명 프로필','프로필',`<div class="artist-grid">${[...new Set(posts.map(p=>p.author))].map(a=>`<a class="artist-tile" href="${escape(url('profile',{author:a}))}">${paper(posts.find(p=>p.author===a),'avatar')}<b>${escape(a)}</b></a>`).join('')}</div>`);
  const works=recent().filter(p=>p.author===author);
  if(!works.length)return page('활동명을 찾을 수 없습니다','프로필',link('profile',{},'활동명 목록'));
  const p=works[0];
  page(author,'활동명 프로필',`<div class="profile-head">${paper(p,'avatar')}<div><h2>${escape(author)}</h2><b>${escape(p.category)}${p.demo?' · 예시 프로필':''}</b><p>${escape(p.description)}</p></div><div class="stats"><div><b>${works.length}</b>올린 글</div><div><b>${works.reduce((s,p)=>s+p.picks,0)}</b>이번 주 받은 픽</div><div><b>${p.author==='예시활동명A'?1:0}</b>이달의 공연</div></div></div>
  
  <section class="group"><h2>올린 글 ${works.length}</h2><div class="work-grid">${works.map(p=>`<a href="${escape(url('post',{id:p.id}))}">${paper(p)}<strong>${escape(p.title)}</strong><small>${escape(p.category)} · 픽 ${p.picks}</small></a>`).join('')}</div></section>`);
}
function plazaPage(){
  page('BUSAN METAVERSE !!','부산 월드',`<div class="split plaza-layout"><section>${plaza()}</section><aside>${sideList('전광판 상영 순서 · 시연 예시',sorted().slice(0,4))}</aside></div>`);
}
function performancePage(){
  const artist=posts.find(p=>p.id==='example-0');if(!artist)return page('이달의 공연','공연','<p>공연 안내를 준비하고 있습니다.</p>');
  page('이달의 공연','공연',`<div class="concert"><section><small>12월의 아티스트 · 예시</small><h2>겨울 바다, 골목 라이브</h2><p class="concert-artist">${escape(artist.author)}</p><dl><dt>일정</dt><dd>12월 20일 오후 6시 (예시)</dd><dt>장소</dt><dd>부산 서면 예시 공연장</dd><dt>입장</dt><dd>무료 · 선착순 (예시)</dd><dt>대표작</dt><dd>${escape(artist.title)}</dd></dl><p>발표용 공연 시나리오입니다.</p><div class="actions">${link('post',{id:artist.id},'대표작 보기')}${link('profile',{author:artist.author},'아티스트 프로필')}</div></section></div>
  <div class="bottom-panels"><div class="desktop-feature">${group('대표작',`<a href="${url('post',{id:artist.id})}">${paper(artist)}<strong>${escape(artist.title)}</strong></a>`)}</div><div class="partner-panel">${group('후원 파트너 · 예시','<p class="partner">예시 카페 A · 음료 후원</p><p class="partner">예시 구청 문화과 · 장소 협력</p>')}</div>${sideList('다음 달 후보 · 예시',sorted().filter(p=>p.demo&&p.id!==artist.id).slice(0,3))}</div>`);
}

function render(){
  if(view==='home')return home();if(view==='post')return postPage();if(view==='upload')return upload();
  if(view==='board'||view==='search')return boardPage();
  if(view==='weekly')return weeklyPage();
  if(view==='profile')return profilePage();
  if(view==='plaza')return plazaPage();
  if(view==='performance')return performancePage();
  document.title='404 · 화혜목';main.innerHTML=stateBlock('404','페이지를 찾을 수 없습니다','<a class="hot" href="/">홈으로</a><a class="ghost" href="/?view=board">게시판</a>');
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
    const action=past?'':`<button type="button" data-week-pick="${escape(p.id)}" ${p.picked?'disabled':''}>${p.picked?'✓ 픽함':'▴ 픽하기'}</button>`;
    return `<div class="weekly-text-row"><b class="ordinal">${i+1}</b><div class="weekly-text-copy"><a href="${escape(url('post',{id:p.id}))}"><strong>${escape(p.title)}</strong></a><small>${escape(p.author)} · ${escape(p.category)}${p.demo?' · 예시':''}</small></div>${platformMark(p)}<div class="wk-action"><b>▴ ${past?p.lastPicks:p.picks}</b>${action}</div></div>`;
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
 left.innerHTML='<section class="board-preview"><div class="section-title"><b>게시판</b><small><a href="/?view=board">전체 보기 →</a></small></div><nav class="preview-tabs"><button class="on" data-sort="recent">새 글</button><button data-sort="pick">이번 주 픽</button></nav><div class="preview-list"></div></section>';
 function render(sort){
 const list=[...posts].sort((a,b)=>sort==='pick'?b.picks-a.picks:b.createdAt-a.createdAt);
 left.querySelector('.preview-list').innerHTML=list.slice(0,7).map((p,i)=>{
 const platform=p.url?(p.url.includes('instagram')?'instagram':'youtube'):(p.demo?(i%3===1?'instagram':'youtube'):null);
 return `<a class="preview-post" href="/?view=post&id=${encodeURIComponent(p.id)}"><div class="preview-copy"><strong>${escape(p.title)}</strong><small>${escape(p.category)} · ${escape(p.author)} · ${p.demo?'예시':'등록 작품'}</small></div>${platformMark(p)}<span class="preview-votes">${p.picks}</span></a>`;
 }).join('');
 }
 left.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{left.querySelectorAll('[data-sort]').forEach(x=>x.classList.toggle('on',x===b));render(b.dataset.sort)});
 render('recent');localSponsors(left.querySelector('.board-preview'));return true;
}

function uploadDemo(){
 page('작품 올리기','',`<div class="upload-demo"><form class="upload-demo-form"><div class="platform-picker" role="group" aria-label="작품 플랫폼"><button type="button" data-platform="youtube" aria-pressed="true">${marks.youtube}<span>YouTube</span></button><button type="button" data-platform="instagram" aria-pressed="false">${marks.instagram}<span>Instagram</span></button></div><label><span class="upload-url-label">YouTube 링크</span><input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=..." autocomplete="off"><button type="button" class="load-artwork">영상 불러오기</button></label><div class="upload-demo-fields"><label>작품 제목<input name="title" required maxlength="100" placeholder="작품의 제목을 적어주세요"></label><label>활동명<input name="author" required maxlength="40" placeholder="활동명을 적어주세요"></label></div><label>분야<select name="category">${fields.map(f=>`<option>${f}</option>`).join('')}</select></label><label>작품 소개<textarea name="description" maxlength="1200" rows="4" placeholder="작품에 대해 자유롭게 소개해주세요"></textarea></label><div class="upload-demo-bottom"><button class="hot" type="submit">작품 올리기</button></div><p class="upload-demo-error" role="status"></p></form><aside class="upload-demo-preview"><span>미리보기</span><div class="upload-preview-platform"></div><div class="upload-live-media"></div><h2 class="upload-preview-title">작품 제목</h2><p class="upload-preview-meta">활동명 · 음악</p><p class="upload-preview-description">작품 소개</p></aside></div>`);
 const form=main.querySelector('.upload-demo-form');let platform='youtube';
 const update=()=>{const data=Object.fromEntries(new FormData(form));main.querySelector('.upload-preview-platform').innerHTML=marks[platform];main.querySelector('.upload-preview-title').textContent=data.title||'작품 제목';main.querySelector('.upload-preview-meta').textContent=(data.author||'활동명')+' · '+data.category;main.querySelector('.upload-preview-description').textContent=data.description||'작품 소개'};
 main.querySelectorAll('[data-platform]').forEach(button=>button.onclick=()=>{platform=button.dataset.platform;main.querySelectorAll('[data-platform]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));main.querySelector('.upload-url-label').textContent=platform==='youtube'?'YouTube 링크':'Instagram 링크';form.elements.url.placeholder=platform==='youtube'?'https://www.youtube.com/watch?v=...':'https://www.instagram.com/reel/...';form.elements.url.value='';main.querySelector('.upload-live-media').replaceChildren();main.querySelector('.upload-demo-error').textContent='';update()});

 main.querySelector('.load-artwork').onclick=async()=>{
  const media=main.querySelector('.upload-live-media'),status=main.querySelector('.upload-demo-error');
  media.replaceChildren();status.textContent='';
  let link;try{link=new URL(form.elements.url.value.trim())}catch{status.textContent='작품 링크를 입력해주세요.';return}
  if(link.protocol!=='https:'||link.username||link.password||link.port){status.textContent='HTTPS 작품 링크를 입력해주세요.';return}
  const host=link.hostname.toLowerCase();
  if(platform==='youtube'){
   if(!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host)){status.textContent='YouTube 링크를 입력해주세요.';return}
   const parts=link.pathname.split('/');const id=host==='youtu.be'?parts[1]:link.searchParams.get('v')||(['shorts','embed','live'].includes(parts[1])?parts[2]:'');
   if(!/^[a-zA-Z0-9_-]{11}$/.test(id||'')){status.textContent='영상 한 편의 링크를 입력해주세요.';return}
   const frame=document.createElement('iframe');frame.title='YouTube 작품 미리보기';frame.src='https://www.youtube-nocookie.com/embed/'+id;frame.allow='encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';media.append(frame);
  }else{
   if(!['instagram.com','www.instagram.com'].includes(host)||!/^\/(p|reel|reels)\/[a-zA-Z0-9_-]+\/?$/.test(link.pathname)){status.textContent='Instagram 게시물 또는 릴스 링크를 입력해주세요.';return}
   const block=document.createElement('blockquote');block.className='instagram-media';block.dataset.instgrmPermalink='https://www.instagram.com'+link.pathname;const a=document.createElement('a');a.href=block.dataset.instgrmPermalink;a.textContent='Instagram에서 작품 보기';a.target='_blank';a.rel='noopener noreferrer';block.append(a);media.append(block);
   if(window.instgrm)window.instgrm.Embeds.process();
   else{let script=document.querySelector('script[data-instagram-embed]');if(!script){script=document.createElement('script');script.src='https://www.instagram.com/embed.js';script.async=true;script.dataset.instagramEmbed='true';script.onload=()=>window.instgrm?.Embeds.process();document.body.append(script)}}
  }
  const original=document.createElement('a');original.href=link.href;original.target='_blank';original.rel='noopener noreferrer';original.textContent='원문에서 보기 ↗';media.append(original);
 };
 form.addEventListener('input',update);form.onsubmit=e=>{e.preventDefault();const host=new URL(form.elements.url.value).hostname.toLowerCase();const allowed=platform==='youtube'?['youtube.com','www.youtube.com','m.youtube.com','youtu.be']:['instagram.com','www.instagram.com'];if(!allowed.includes(host)){main.querySelector('.upload-demo-error').textContent='선택한 플랫폼의 링크를 입력해주세요.';return}main.querySelector('.upload-demo-error').textContent='';toast('등록 시연 완료 · 실제 게시되지 않습니다.')};update();
}

function localSponsors(host){
 const shops=[
 {name:'물결다방',area:'영도',type:'로스터리 카페',image:'cafe',line:'한 잔의 커피가 새로운 무대를 응원합니다.',support:'공연 아티스트 음료 지원',detail:'바다가 가까운 영도의 작은 카페라는 설정입니다. 공연을 준비하는 아티스트에게 커피와 휴식 시간을 후원합니다.'},
 {name:'사이드비 레코드',area:'전포',type:'레코드숍',image:'records',line:'좋아하는 음악이 동네의 무대가 될 때.',support:'아티스트 플레이리스트·음악 큐레이션',detail:'새로운 음악을 소개하는 전포의 독립 레코드숍이라는 설정입니다. 선정 아티스트의 음악을 매장에서 소개하고 공연 소식을 나눕니다.'},
 {name:'소소한 흙',area:'망미',type:'도자기 공방',image:'craft',line:'손으로 만든 마음을, 창작하는 사람에게.',support:'공연 기념 도자기 소품 지원',detail:'손으로 빚은 생활 도자기를 소개하는 망미의 공방이라는 설정입니다. 공연을 기념하는 작은 소품으로 창작자의 무대를 응원합니다.'}
 ];
 const section=document.createElement('section');section.className='local-sponsors';
 section.innerHTML=`<div class="sponsors-heading"><h2>함께 만드는 부산</h2><span>가상 후원 상점</span></div><div class="sponsor-stack">${shops.map((shop,i)=>`<button type="button" class="sponsor-card" data-shop="${i}"><div class="sponsor-photo"><img src="/assets/board/sponsors/${shop.image}.jpg" alt="${shop.name} 가상 상점 이미지" loading="lazy"><span>${shop.area} · ${shop.type}</span></div><div class="sponsor-copy"><h3>${shop.name}<span aria-hidden="true">↗</span></h3><p>${shop.line}</p><small>${shop.support}</small></div></button>`).join('')}</div>`;
 host.append(section);
 let dialog=document.querySelector('.shop-dialog');if(!dialog){dialog=document.createElement('dialog');dialog.className='shop-dialog';document.body.append(dialog)}
 section.querySelectorAll('[data-shop]').forEach(button=>button.onclick=()=>{const shop=shops[Number(button.dataset.shop)];dialog.innerHTML=`<button type="button" class="shop-close" aria-label="닫기">×</button><img src="/assets/board/sponsors/${shop.image}.jpg" alt=""><div><small>가상 후원 상점 · ${shop.area}</small><h2>${shop.name}</h2><p>${shop.detail}</p><strong>${shop.support}</strong></div>`;dialog.querySelector('.shop-close').onclick=()=>dialog.close();dialog.showModal()});
}
