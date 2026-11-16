import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=new URL('../dist/worlds/seomyeon/',import.meta.url);
const read=name=>readFileSync(new URL(name,base),'utf8');
test('world ships only static runtime files and all local module imports resolve',()=>{
 assert.deepEqual(readdirSync(base).sort(),['assets','css','index.html','js']);
 const html=read('index.html');
 assert.match(html,/three@0\.160\.0/);
 assert.match(html,/css\/style.css\?v=[a-f0-9]{12}/);
 assert.match(html,/js\/boot.js\?v=[a-f0-9]{12}/);
 for(const file of readdirSync(new URL('js/',base))){
  const js=read('js/'+file);
  execFileSync(process.execPath,['--input-type=module','--check'],{input:js});
  for(const [,dest] of js.matchAll(/['"](\.\/[^'"?]+\.m?js)\?v=[a-f0-9]{12}['"]/g))assert.ok(existsSync(new URL('js/'+dest,base)),file+': '+dest);
 }
 assert.doesNotMatch(read('js/main.js'),/window\.__sm|location\.search\.includes\('debug'\)/);
});
test('local-only data handling and real license links are disclosed',()=>{
 assert.match(read('js/store.js'),/hwahyemok\.seomyeon\.plaza\.v3/);
 assert.match(read('js/ui.js'),/활동명 \(선택/);
 assert.match(read('js/ui.js'),/https:\/\/creativecommons.org\/licenses\/by\/3.0\//);
 assert.match(read('js/ui.js'),/다른 방문자와 공유되지 않/);
 assert.doesNotMatch(read('js/feeds.js'),/fetch\s*\(/);
 assert.match(read('js/boot.js'),/catch/);
 assert.match(read('index.html'),/target="_top"/);
});
