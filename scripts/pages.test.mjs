import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../dist/',import.meta.url);
test('all menu pages exist and have their own metadata URL',()=>{
 for(const file of ['main.html','heritage.html','indie.html','about.html','collection.html','loading.html','map.html','loading-mokgong.html','loading-hwahye.html','404.html']){
  const html=readFileSync(new URL(file,root),'utf8');
  for(const match of html.matchAll(/data-nav="[^"]+"/g)) assert.ok(match);
  const nav=html.match(/<nav class="desktop-nav"[\s\S]*?<\/nav>/)[0];
  for(const match of nav.matchAll(/href="([^"]+)"/g)){
   assert.ok(match[1].endsWith('.html'));assert.ok(existsSync(new URL('.'+match[1],root)));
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
 assert.match(home,/3D 체험/);assert.match(home,/공란/);
 assert.doesNotMatch(js,/booking-form|function programPage|localStorage\.setItem|localStorage\.clear/);
 assert.ok(!existsSync(new URL('programs.html',root)));
});
