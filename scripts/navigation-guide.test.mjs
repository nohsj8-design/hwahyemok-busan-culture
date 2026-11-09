import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createNavigationGuide,DEMO_NOTICE,ROUTES} from '../dist/navigation-guide.mjs';

// Use the actual site catalog so removed/renamed content cannot silently drift.
const source=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
const catalog=JSON.parse(JSON.stringify(runInNewContext(source.slice(source.indexOf('const films ='),source.indexOf('const $ ='))+'\n({films,programs})')));
const guide=createNavigationGuide(catalog);
const context={route:'experiences',savedCount:2,bookingCount:1};
const ids=(reply,kind)=>reply.actions.filter(a=>a.kind===kind).map(a=>a.id);

test('all menu destinations exist and current-page help is contextual',()=>{
  const reply=guide.reply('현재 메뉴 안내',context);
  assert.match(reply.text,/프로그램 참여/);
  assert.match(reply.text,/비교 담기/);
  for(const action of reply.actions.filter(a=>a.kind==='route')) assert.ok(ROUTES[action.route]);
});
test('the actual experience menu name is recognized in typed messages',()=>{
  const reply=guide.reply('직접 경험하기',context);
  assert.equal(ids(reply,'program').length,3);
  assert.ok(reply.actions.some(a=>a.kind==='route'&&a.route==='experiences'));
});
test('budget and duration criteria filter actual program data',()=>{
  assert.deepEqual(ids(guide.reply('90분 이내 체험',context),'program'),['leather','listening']);
  assert.deepEqual(ids(guide.reply('1시간 30분 이내 체험',context),'program'),['leather','listening']);
  assert.deepEqual(ids(guide.reply('90분 초과 체험',context),'program'),['carving']);
});
test('unknown locations and impossible budgets return no fabricated matches',()=>{
  for(const query of ['해운대구 체험']){
    const reply=guide.reply(query,context);
    assert.equal(ids(reply,'program').length,0);
    assert.match(reply.text,/맞는 항목이 없어요/);
    assert.match(reply.text,/시연용/);
  }
});
test('refining a program search keeps the existing region',()=>{
  const first=guide.reply('사하구 체험',context);
  const refined=guide.reply('60분 이내',context,first.state);
  assert.equal(ids(refined,'program').length,0);
  const reset=guide.reply('전체 체험',context,refined.state);
  assert.equal(ids(reset,'program').length,3);
});
test('comparison offers only distinct real program IDs and explains demo status',()=>{
  const reply=guide.reply('체험 비교',context);
  const action=reply.actions.find(a=>a.kind==='compare');
  assert.equal(action.ids.length,3);
  assert.equal(new Set(action.ids).size,3);
  assert.ok(action.ids.every(id=>catalog.programs.some(p=>p.id===id)));
  assert.ok(reply.text.includes(DEMO_NOTICE));
});
test('booking/cancellation are navigation only, never submission or deletion',()=>{
  for(const query of ['신청 내역','신청 취소']){
    const reply=guide.reply(query,context);
    assert.deepEqual(reply.actions,[{kind:'collection',tab:'bookings',label:'시연 신청 내역 열기'}]);
    assert.match(reply.text,/1건/);
    assert.ok(reply.text.includes(DEMO_NOTICE));
  }
  assert.ok(guide.reply('신청 방법',context).text.includes(DEMO_NOTICE));
});
test('missing video genres and unknown requests have honest fallbacks',()=>{
  assert.equal(ids(guide.reply('브이로그 영상',context),'film').length,0);
  const reply=guide.reply('부산 날씨 알려줘',context);
  assert.match(reply.text,/찾지 못했어요/);
  assert.equal(reply.actions.find(a=>a.kind==='search').query,'부산 날씨 알려줘');
});
test('privacy is accurate and user input stays text, never executable markup',()=>{
  assert.match(guide.reply('대화 저장하나요',context).text,/외부로 전송하거나 저장하지 않/);
  const query='<img src=x onerror=alert(1)>';
  const reply=guide.reply(query,context);
  assert.equal(reply.actions.find(a=>a.kind==='search').query,query);
  const ui=readFileSync(new URL('../dist/chatbot.js',import.meta.url),'utf8');
  assert.doesNotMatch(ui,/innerHTML|insertAdjacentHTML|fetch\s*\(|localStorage|sessionStorage/);
});

test('prototype contains no third-party media and nickname is optional',()=>{
 assert.equal(catalog.films.length,0);
 assert.doesNotMatch(source,/youtube-nocookie|youtube.com\/watch|청원|안해표|보수동쿨러|세이수미/);
 assert.doesNotMatch(source,/<input name="nickname"[^>]*required/);
 assert.match(source,/별명 \(선택\)/);
 assert.match(source,/\|\| '참여자'/);
 assert.match(guide.reply('영상 보고 싶어',context).text,/공란/);
 assert.match(source,/운영자명·문의 연락처/);
});

test('program data and UI contain no sale prices',()=>{assert.ok(catalog.programs.every(p=>!('price' in p)));assert.ok(!source.includes('p.price'));assert.match(guide.reply('가격 얼마야',context).text,/참여 데모/);assert.equal(guide.reply('2만원 이하 체험',context).actions.filter(a=>a.kind==='program').length,0);});
