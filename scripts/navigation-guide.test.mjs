import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createNavigationGuide,ROUTES} from '../dist/navigation-guide.mjs';
const g=createNavigationGuide();
test('exactly four destinations',()=>{assert.equal(Object.keys(ROUTES).length,4);assert.ok(!('experiences' in ROUTES));});
test('current menu and empty content are clear',()=>{const r=g.reply('현재 메뉴',{route:'artists'});assert.match(r.text,/인디 예술가/);assert.match(r.text,/공란/);});
test('craft and indie questions select actual pages',()=>{assert.equal(g.reply('공예 체험').actions[0].route,'films');assert.equal(g.reply('인디 체험').actions[0].route,'artists');});
test('no booking or purchase functionality offered',()=>{for(const q of ['프로그램 신청','예약 취소','가격']){const r=g.reply(q);assert.match(r.text,/기능은 제거/);assert.ok(r.actions.every(a=>a.kind==='route'&&a.route!=='experiences'));}});
test('privacy remains accurate',()=>{assert.match(g.reply('대화 저장하나요').text,/외부로 전송하거나 저장하지 않/);});
test('chat input is text with no external transmission',()=>{assert.doesNotMatch(readFileSync(new URL('../dist/chatbot.js',import.meta.url),'utf8'),/innerHTML|insertAdjacentHTML|fetch\s*\(|localStorage|sessionStorage/);});
