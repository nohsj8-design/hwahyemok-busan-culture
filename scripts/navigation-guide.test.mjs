import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createNavigationGuide,ROUTES} from '../dist/navigation-guide.mjs';
const g=createNavigationGuide();
test('menu reflects place exploration and the public artist destination',()=>{assert.deepEqual(Object.keys(ROUTES),['home','spaces','plaza','heritage','collection','about']);});
test('current menu identifies the selected destination',()=>{const r=g.reply('현재 메뉴',{route:'heritage'});assert.match(r.text,/현재 ‘예술가’/);assert.match(r.text,/서면광장·해운대·광안리·부산역/);});
test('artist questions lead to the unified page',()=>{for(const q of ['공예 체험','인디 체험','예술가 보기']){const r=g.reply(q);assert.equal(r.actions[0].route,'heritage');assert.match(r.text,/준비 중/);}});
test('craft previews and the open plaza have distinct guidance',()=>{assert.equal(g.reply('목공방은 언제 열리나요?').actions[0].route,'spaces');assert.equal(g.reply('화혜 공방은 언제 열리나요?').actions[0].route,'spaces');assert.equal(g.reply('공간 둘러보기').actions[0].route,'spaces');});
test('removed services fall back to ordinary search guidance',()=>{for(const q of ['프로그램 신청','예약 취소','가격']){const r=g.reply(q);assert.match(r.text,/찾지 못했어요/);assert.ok(r.actions.some(a=>a.kind==='search'));}});
test('privacy remains accurate',()=>{assert.match(g.reply('대화 저장하나요').text,/외부로 전송하거나 저장하지 않/);});
test('chat input is text with no external transmission',()=>{assert.doesNotMatch(readFileSync(new URL('../dist/chatbot.js',import.meta.url),'utf8'),/innerHTML|insertAdjacentHTML|fetch\s*\(|localStorage|sessionStorage/);});
