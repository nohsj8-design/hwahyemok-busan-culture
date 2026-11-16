import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../dist/',import.meta.url);
const context={window:{}};
vm.runInNewContext(readFileSync(new URL('experience-views.js',root),'utf8'),context);
const views=context.window.hwahyemokViews;
test('local assets and destinations resolve in every experience view',()=>{
 for(const [view,html] of Object.entries(views)){
  for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
   if(url.startsWith('#'))continue;
   assert.ok(url.startsWith('/'),`${view}: unexpected external destination ${url}`);
   assert.ok(existsSync(new URL('.'+url.split('#')[0],root)),`${view}: missing ${url}`);
  }
  assert.doesNotMatch(html,/programs.html|<form|booking-form/);
 }
});
test('only one playable world; craft worlds stay locked',()=>{
 assert.equal((views.home.match(/class="world-card/g)||[]).length,3);
 assert.equal((views.home.match(/href="\/map.html"/g)||[]).length,3);
 assert.doesNotMatch(views.home,/aria-disabled|is-selected/);
 for(const key of ['mokgong','hwahye']){
  assert.match(views.home,new RegExp('href="/loading-'+key+'\\.html"'));
  assert.match(views[key],/COMING SOON/);
  assert.doesNotMatch(views[key],/<iframe/);
 }
 assert.match(views.loading,/3D/);
 assert.match(views.plaza,/src="\/worlds\/seomyeon\/index.html"/);
});
test('collection has no invented acquired badge or persistent writes',()=>{
 assert.doesNotMatch(views.collection,/is-unlocked|방금 획득/);
 const script=readFileSync(new URL('experience.js',root),'utf8');
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage/);
 assert.match(views.collection,/아직 획득한 것이 없/);
});
