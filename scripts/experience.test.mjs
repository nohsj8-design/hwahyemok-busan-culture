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
test('reference homepage retains three space cards and the open plaza gate',()=>{
 assert.equal((views.home.match(/class="world-card/g)||[]).length,3);
 for(const key of ['mokgong','hwahye']){assert.match(views[key],/COMING SOON/);assert.doesNotMatch(views[key],/<iframe/);}
 assert.match(views.plaza,/data-plaza-gate/);assert.doesNotMatch(views.plaza,/<iframe/);
 assert.doesNotMatch(views.home,/world-seomyeon-cover|entry-profile/);
 assert.match(views.home,/entry-plaza-desktop.webp/);
});

test('collection has no invented acquired badge and its projection never writes world records',()=>{
 assert.doesNotMatch(views.collection,/is-unlocked|방금 획득/);
 const script=readFileSync(new URL('experience.js',root),'utf8');
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage/);
 const projection=readFileSync(new URL('collection.js',root),'utf8');
 assert.doesNotMatch(projection,/setItem|removeItem|localStorage\.clear|fetch\(/);
 assert.match(projection,/localStorage\.getItem/);
 assert.match(views.collection,/아직 담은 기록이 없/);
});
