import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
const base=new URL('../dist/',import.meta.url);
const template=readFileSync(new URL('index.html',base),'utf8');
const context={window:{}};
vm.runInNewContext(readFileSync(new URL('experience-views.js',base),'utf8'),context);
const views=context.window.hwahyemokViews;
views.plaza=readFileSync(new URL('./templates/plaza-gate.html',import.meta.url),'utf8');
views.loading=views.plaza;
for(const [key,name] of [['home','home'],['spaces','spaces'],['heritage','artists'],['about','about'],['collection','collection']])views[key]=readFileSync(new URL('./templates/'+name+'.html',import.meta.url),'utf8');
writeFileSync(new URL('experience-views.js',base),'window.hwahyemokViews = '+JSON.stringify(views,null,2)+';\n');
function renderInitialPage(html,route){
 const view=route==='indie'?'heritage':route;
 const className={plaza:'plaza-stage',collection:'page-screen',mokgong:'hwm-soon is-mokgong',hwahye:'hwm-soon is-hwahye'}[route]||'';
 let content=views[view];
 if(route==='indie'){
  content=content.replace(/<article\b([^>]*data-slot="heritage"[^>]*)>/g,'<article$1 hidden>')
   .replace(/<button\b[^>]*data-artist-filter="([^"]+)"[^>]*>/g,(tag,filter)=>tag.replace(/class="[^"]*"/,'class="filter'+(filter==='indie'?' active':'')+'"').replace(/aria-pressed="[^"]*"/,'aria-pressed="'+(filter==='indie')+'"'));
 }
 html=html.replace(/<main\b[^>]*id="main"[^>]*>[\s\S]*?<\/main>/,()=>`<main id="main" tabindex="-1" class="${className}" data-view="${route}">${content}</main>`);
 html=html.replace(/<body\b[^>]*>/,'<body'+(['plaza','loading'].includes(route)?' class="in-plaza"':'')+'>');
 html=html.replace(/<footer class="([^"]*)"/,(_,classes)=>'<footer class="'+classes.replace(/\s*is-compact/g,'')+(route==='home'?'':' is-compact')+'"');
 const navKey={indie:'heritage',loading:'plaza'}[route]||route;
 const dockKey=['plaza','loading','mokgong','hwahye'].includes(route)?'spaces':navKey;
 html=html.replace(/<nav class="(desktop-nav|mobile-dock)"[\s\S]*?<\/nav>/g,(nav,type)=>nav.replace(/<a\b[^>]*data-nav="([^"]+)"[^>]*>/g,(tag,key)=>{
  tag=tag.replace(/\sclass="active"|\saria-current="page"/g,'');
  return key===(type==='desktop-nav'?navKey:dockKey)?tag.replace(/>$/,' class="active" aria-current="page">'):tag;
 }));
 return html;
}
const home=renderInitialPage(template,'home');
writeFileSync(new URL('index.html',base),home);
writeFileSync(new URL('main.html',base),home);
const root='https://hwahyemok-busan-culture.vercel.app/';
for(const [file,title] of [['spaces.html','공간'],['heritage.html','예술가'],['indie.html','예술가'],['about.html','화혜목 이야기'],['collection.html','아이템 모음집'],['loading.html','광장 입장'],['map.html','서면 광장'],['loading-mokgong.html','목공방 (가제)'],['loading-hwahye.html','화혜 공방 (가제)'],['404.html','페이지 없음']]){
 let html=template;
 const match=html.match(/(<script id="site-structured-data" type="application\/ld\+json">)([\s\S]*?)(<\/script>)/);
 const data=JSON.parse(match[2]);
 const page=data['@graph'].find(n=>n['@type']==='CollectionPage');
 page['@id']=root+file+'#webpage';page.url=root+file;page.name='화혜목 — '+title;
 page.description='부산의 공간을 탐험하고 예술과 창작을 만나는 화혜목 디지털 체험. 서면광장에서 시작해 보세요.';
 html=html.replace(match[0],match[1]+'\n'+JSON.stringify(data,null,2)+'\n'+match[3]);
 html=html.replace(/(<link rel="canonical" href=")[^"]+/, '$1'+root+file).replace(/(<meta property="og:url" content=")[^"]+/,'$1'+root+file);
 html=html.replace(/<title>[^<]+<\/title>/,'<title>화혜목 — '+title+'</title>');
 html=html.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]+/g,'$1화혜목 — '+title);
 const route={'spaces.html':'spaces','heritage.html':'heritage','indie.html':'indie','about.html':'about','collection.html':'collection','loading.html':'loading','map.html':'plaza','loading-mokgong.html':'mokgong','loading-hwahye.html':'hwahye','404.html':'notfound'}[file];
 writeFileSync(new URL(file,base),renderInitialPage(html,route));
}
console.log('Generated MAIN, category, story and experience HTML pages.');
const worldFile=new URL('worlds/seomyeon/index.html',base);
const loadingMarkup=readFileSync(new URL('./templates/world-loading.html',import.meta.url),'utf8');
writeFileSync(worldFile,readFileSync(worldFile,'utf8').replace(/<section id="loading"[\s\S]*?<\/section>(?=\s*<div id="ui")/,loadingMarkup.trim()));
