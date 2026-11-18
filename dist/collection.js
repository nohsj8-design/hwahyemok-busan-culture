// Read-only inventory of items held in the world's existing bag.
(()=>{
 const KEY='hwahyemok.seomyeon.plaza.v3';
 const safeImage=value=>typeof value==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(value)?value:'';
 function parse(raw){try{const data=JSON.parse(raw||'{}');const items=(Array.isArray(data?.items)?data.items:[]).filter(x=>x&&x.state==='bag'&&safeImage(x.data)).map(x=>({image:safeImage(x.data),title:typeof x.title==='string'&&x.title.trim()?x.title.trim():'무제',made:x.mine===true}));return {items,count:items.length};}catch{return {items:[],count:0};}}
 let active='all';
 function filter(value='all'){
  active=['all','made','found'].includes(value)?value:'all';
  document.querySelectorAll('[data-collection-filter]').forEach(button=>{const on=button.dataset.collectionFilter===active;button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on));});
  let visible=0;document.querySelectorAll('[data-item-kind]').forEach(card=>{card.hidden=active!=='all'&&card.dataset.itemKind!==active;if(!card.hidden)visible++;});
  const empty=document.querySelector('[data-item-empty]');if(empty)empty.hidden=visible!==0;
  const heading=document.querySelector('[data-item-empty-title]');if(heading)heading.textContent=active==='all'?'아직 보관 중인 아이템이 없어요':'이 분류에는 아이템이 없어요';
  const copy=document.querySelector('[data-item-empty-text]');if(copy)copy.textContent=active==='made'?'직접 그린 종이를 광장에서 주우면 이곳에 담겨요.':active==='found'?'광장에 놓인 그림 종이를 주워 보세요.':'광장에서 종이에 가까이 가서 ‘종이 줍기’를 눌러 보세요.';
 }
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 function refresh(){let data;try{data=parse(localStorage.getItem(KEY));}catch{data=parse(null);}document.querySelectorAll('.save-count').forEach(el=>{el.textContent=String(data.count);el.hidden=data.count===0;});const list=document.querySelector('[data-item-list]');if(!list)return;list.replaceChildren();data.items.forEach(item=>{const card=node('article');card.className='inventory-card';card.dataset.itemKind=item.made?'made':'found';const img=node('img');img.src=item.image;img.alt=item.title;img.loading='lazy';card.append(img,node('h2',item.title),node('p','서면광장 · 그림 종이 · '+(item.made?'내가 만든 아이템':'주운 아이템')));list.append(card);});filter(active);}
 globalThis.HWM_COLLECTION={parse,refresh,filter};
 if(typeof document!=='undefined'){refresh();window.addEventListener('pageshow',refresh);window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)refresh();});document.addEventListener('hwahyemok:world-cleared',refresh);}
})();
