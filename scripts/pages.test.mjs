import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../dist/',import.meta.url);
test('all menu pages exist and have their own metadata URL',()=>{
 for(const file of ['main.html','spaces.html','heritage.html','indie.html','about.html','collection.html','loading.html','map.html','loading-mokgong.html','loading-hwahye.html','404.html']){
  const html=readFileSync(new URL(file,root),'utf8');
  for(const match of html.matchAll(/data-nav="[^"]+"/g)) assert.ok(match);
  const nav=html.match(/<nav class="desktop-nav"[\s\S]*?<\/nav>/)[0];
  for(const match of nav.matchAll(/href="([^"]+)"/g)){
   assert.ok(match[1].split('#')[0].endsWith('.html'));assert.ok(existsSync(new URL('.'+match[1].split('#')[0],root)));
  }
  const graph=JSON.parse(html.match(/type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const page=graph.find(n=>n['@type']==='CollectionPage');
  assert.equal(page.url,'https://hwahyemok-busan-culture.vercel.app/'+(file==='main.html'?'':file));
 }
});
test('MAIN has no program list or application form',()=>{
 const js=readFileSync(new URL('app.js',root),'utf8');
 const home=readFileSync(new URL('experience-views.js',root),'utf8');
 assert.doesNotMatch(home,/programCard|booking-form|experience-grid/);
 assert.match(home,/3D/);assert.match(home,/준비하고 있습니다/);
 assert.doesNotMatch(js,/booking-form|function programPage|localStorage\.setItem|localStorage\.clear/);
 assert.ok(!existsSync(new URL('programs.html',root)));
});

test('initial HTML includes page content before any JavaScript runs',()=>{
 for(const [file,route,title] of [['index.html','home','오늘은 어떤 나로'],['main.html','home','오늘은 어떤 나로'],['spaces.html','spaces','부산의 장소'],['heritage.html','heritage','예술가'],['indie.html','indie','예술가'],['loading-mokgong.html','mokgong','목공방'],['loading-hwahye.html','hwahye','화혜 공방'],['about.html','about','부산의 장소'],['collection.html','collection','아이템 모음집']]){
  const html=readFileSync(new URL(file,root),'utf8');
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  assert.ok(main.includes(title),`${file} must render its content without JavaScript`);
  assert.ok(html.includes(`data-view="${route}"`));
  if(route==='spaces')assert.equal((main.match(/class="space-card/g)||[]).length,4);
  if(route==='indie')assert.match(main,/누구나/);
 }
});

test('startup preserves existing page nodes, including the running 3D iframe',()=>{
 const app=readFileSync(new URL('app.js',root),'utf8');
 for(const [path,route] of [['/','home'],['/main.html','home'],['/map.html','plaza'],['/loading.html','loading'],['/indie.html','indie']]){
  const node={dataset:{view:route},classList:{toggle(){}},addEventListener(){}};
  Object.defineProperty(node,'innerHTML',{set(){assert.fail(`${path}: startup replaced initial content`);}});
  const document={querySelector:()=>node,querySelectorAll:()=>[],body:node,addEventListener(){}};
  vm.runInNewContext(app,{document,window:{addEventListener(){}},location:{pathname:path,hash:''}});
  assert.ok(document.title.startsWith('화혜목 — '));
 }
});
