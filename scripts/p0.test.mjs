import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createNavigationGuide } from '../dist/navigation-guide.mjs';
const base = new URL('../dist/', import.meta.url);
const read = p => readFileSync(new URL(p, base), 'utf8');
const context = {};
vm.runInNewContext(read('collection.js'), context);
const parse = raw => JSON.parse(JSON.stringify(context.HWM_COLLECTION.parse(raw)));
const visitSource = read('worlds/seomyeon/js/visit.js');
const { createVisit, josa } = await import('data:text/javascript;base64,' + Buffer.from(visitSource).toString('base64'));

test('inventory includes held items regardless of author and excludes ground, wall and activity records',()=>{
 const image='data:image/png;base64,AAAA';
 const result=parse(JSON.stringify({items:[{mine:false,state:'bag',data:image,title:'주운 종이'},{mine:true,state:'bag',data:image,title:'<b>내 그림</b>'},{mine:true,state:'ground',data:image},{mine:false,state:'wall',data:image}],recs:[{inst:'piano',len:4.2}],wishes:['소원'],laps:12}));
 assert.equal(result.count,2);assert.equal(result.items[0].made,false);assert.equal(result.items[1].made,true);assert.equal(result.items[1].title,'<b>내 그림</b>');
 assert.doesNotMatch(read('collection.js'),/innerHTML|insertAdjacentHTML|setItem|removeItem|fetch\(/);
});
test('collection tolerates malformed, null and incompatible old data without remote image requests', () => {
  for (const raw of ['{', 'null', '[]', '', '{"items":null,"recs":{},"wishes":4,"laps":-1}']) assert.equal(parse(raw).count, 0);
  const result = parse(JSON.stringify({ items: [null, {mine: true, data: 'https://invalid.example/image.png'}, {mine: true, data:'data:image/svg+xml;base64,AAAA'}], recs:[null,{inst:'piano',len:'4'}], wishes:[null,{},''], laps:'3' }));
  assert.equal(result.count, 0);
});
test('visit counts additions without depending on retained world data or character entry', () => {
  const visit = createVisit();
  visit.add('drawings', 'p1'); visit.add('drawings', 'p1');
  visit.add('recordings', 'r1'); visit.add('wishes'); visit.add('wishes'); visit.add('laps');
  assert.deepEqual(visit.summary(), {drawings:1,recordings:1,wishes:2,laps:1});
  const copy = visit.summary(); copy.laps = 99;
  assert.equal(visit.summary().laps,1);
  assert.deepEqual(createVisit().summary(),{drawings:0,recordings:0,wishes:0,laps:0});
});
test('Korean particles agree with all current instrument and material labels', () => {
  assert.equal(josa('피아노'),'피아노를'); assert.equal(josa('가야금'),'가야금을');
  assert.equal(josa('연필 도구'),'연필 도구를'); assert.equal(josa('장구','이/가'),'장구가');
  const data = read('worlds/seomyeon/js/data.js');
  for (const [,label] of data.matchAll(/name: '([^']+)'/g)) assert.doesNotMatch(josa(label),/을\(를\)|undefined/);
  assert.doesNotMatch(read('worlds/seomyeon/js/main.js'),/을\(를\)/);
});
test('guide shares place terms with search and handles badge and memory questions before generic place intent', () => {
  const guide = createNavigationGuide();
  for (const word of ['부산탑','탑돌이','포토존','벤치','전차','연주','그리기']) assert.equal(guide.reply(word).actions[0].route,'plaza');
  for (const query of ['광장 기록','모음집','부산탑 배지는 어디서 봐?']) assert.equal(guide.reply(query).actions[0].kind,'collection');
  assert.match(guide.reply('배지').text,/준비 중/);
  assert.match(read('app.js'),/HWM_NAVIGATION\.plazaKeywords/);
});
test('all generated pages retain the live banner and link to the new OG asset and dock destination', () => {
  const banner = readFileSync(new URL('../baseline-live/index.html', import.meta.url),'utf8').match(/<aside class="prototype-banner"[\s\S]*?<\/aside>/)[0];
  for (const file of ['index.html','main.html','collection.html','map.html','about.html','heritage.html','indie.html','loading.html','loading-mokgong.html','loading-hwahye.html','404.html']) {
    const html = read(file);
    assert.ok(html.includes(banner), file);
    assert.match(html,/href="\/spaces.html" data-nav="spaces"/);
    assert.match(html,/assets\/og\/hwahyemok-og.jpg/);
    assert.match(html,/src="\/collection.js" defer/);
    assert.match(html,/href="\/p0.css"/);
  }
});
test('world geometry, storage schema, transport and lighting stay identical to the captured live baseline', () => {
  const clean = text => text.replace(/\?v=[a-f0-9]{12}/g,'');
  for (const file of ['props.js','data.js','world.js','models.js','tower.js','traffic.js','cars.js','store.js','quality.js','art.js']) {
    const baseline = readFileSync(new URL('../baseline-live/worlds/seomyeon/js/' + file,import.meta.url),'utf8');
    assert.equal(clean(read('worlds/seomyeon/js/' + file)),clean(baseline),file);
  }
  const before=readFileSync(new URL('../baseline-live/worlds/seomyeon/js/ready.js',import.meta.url),'utf8');
  const after=read('worlds/seomyeon/js/ready.js');
  assert.equal(after.slice(after.indexOf('function warmUp(')),before.slice(before.indexOf('function warmUp(')),'warm-up rendering remains identical');
});
test('collection filters and deletion refresh are connected; onboarding uses its own key', () => {
  const html = read('collection.html');
  for (const value of ['all','made','found']) assert.match(html,new RegExp('data-collection-filter="'+value+'"'));
  assert.match(read('app.js'),/dispatchEvent\(new Event\('hwahyemok:world-cleared'\)\)/);
  const ui = read('worlds/seomyeon/js/ui.js');
  assert.match(ui,/hwahyemok.seomyeon.onboard.v1/);
  assert.doesNotMatch(ui,/24분/);
  const loading = read('worlds/seomyeon/index.html').match(/<section id="loading"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(loading,/저장/);
});
