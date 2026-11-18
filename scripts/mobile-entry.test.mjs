import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const screenSource=read('worlds/seomyeon/js/screen.js').replace(/^import[^\n]+display-mode\.mjs[^\n]*\n/m,'');
const screen = await import('data:text/javascript;base64,' + Buffer.from(read('display-mode.mjs')+'\n'+screenSource).toString('base64'));
function fixture(native = true, denied = false, embedded = false) {
  const messages = [], state = { entered: 0, requested: 0 }, handlers = {};
  const text = () => ({ textContent: '' });
  const start = { querySelector: text }, wide = { title: '', querySelector: () => wide.titleNode }, toggle = { setAttribute() {}, querySelector: text };
  wide.titleNode = text();
  const note = { hidden: true, span: text(), querySelector() { return this.span; } };
  const nodes = { tScreen: toggle, 'screen-notice': note, 'screen-notice-close': {}, panel: { classList: { contains: () => true } } };
  const document = { fullscreenEnabled: native, documentElement: { requestFullscreen: async () => { state.requested++; if (denied) throw Error('denied'); document.fullscreenElement = document.documentElement; } }, getElementById: id => nodes[id], addEventListener(type, fn) { handlers[type] = fn; }, removeEventListener(){}, exitFullscreen: async () => { document.fullscreenElement = null; } };
  const parent = { postMessage: (...args) => messages.push(args) };
  const window = { parent, addEventListener(type, fn) { handlers[type] = fn; } };
  if(!embedded) window.parent=window;
  return { document, window, location: { origin: 'http://test.local' }, start, wide, toggle, note, state, messages, handlers };
}
async function runEntry(f, wide = false) {
  Object.assign(globalThis, { document: f.document, window: f.window, location: f.location });
  screen.bindEntry({ entry: {}, start: f.start, wide: f.wide, onEnter() { f.state.entered++; } });
  await (wide ? f.wide : f.start).onclick();
}
test('normal entry does not request fullscreen; wide entry uses a native user action', async () => {
  const f = fixture(); await runEntry(f); assert.equal(f.state.requested,0); assert.equal(f.state.entered,1);
  const w = fixture(); await runEntry(w,true); assert.equal(w.state.requested,1); assert.equal(w.state.entered,1); assert.equal(w.messages.filter(x=>x[0].type==='hwahyemok:wide').length,0);
});
test('a standalone world reports unsupported fullscreen and continues entry without navigating', async () => {
  for (const f of [fixture(false), fixture(true,true)]) {
    await runEntry(f,true);
    assert.equal(f.note.hidden,false); assert.match(f.note.span.textContent,/주소창/);
    assert.equal(f.messages.length,0); assert.equal(f.state.entered,1);
  }
});
test('embedded display changes are delegated to the shell and accept only its trusted state messages',async()=>{
  const f=fixture(false,false,true);await runEntry(f);
  await f.toggle.onclick();assert.equal(f.messages.at(-1)[0].expanded,true);
  f.handlers.message({origin:'http://evil.local',source:f.window.parent,data:{type:'hwahyemok:wide-state',expanded:true}});
  await f.toggle.onclick();assert.equal(f.messages.at(-1)[0].expanded,true);
  f.handlers.message({origin:'http://test.local',source:f.window.parent,data:{type:'hwahyemok:wide-state',expanded:true}});
  await f.toggle.onclick();assert.equal(f.messages.at(-1)[0].expanded,false);
});
test('a coarse-pointer tablet uses touch UI even at desktop widths; attaching a keyboard restores shortcuts', () => {
  const events = {}, classes = new Map();
  const context = { Event: class {}, document: { documentElement: { classList: { toggle: (name,value) => classes.set(name,value) } } }, window: { matchMedia: () => ({matches:true}), addEventListener: (event, fn) => { events[event] = fn; }, dispatchEvent() {} } };
  vm.runInNewContext(read('worlds/seomyeon/js/input.js').replace('export const input', 'const input') + '\nglobalThis.value = input;',context);
  assert.equal(context.value.touch,true); assert.equal(classes.get('is-touch'),true);
  events.keydown({code:'KeyW',target:{matches:()=>false}}); assert.equal(context.value.touch,false);
  events.pointerdown({pointerType:'touch'}); assert.equal(context.value.touch,true);
  events.keydown({code:'KeyA',target:{matches:()=>true}}); assert.equal(context.value.touch,true);
});
test('touch help describes taps and pinch, and omits keyboard movement instructions', () => {
  const ui = read('worlds/seomyeon/js/ui.js');
  const help = ui.slice(ui.indexOf('export function helpPanel(role)'),ui.indexOf('/** 한 줄 남기기'));
  const places = ui.slice(ui.indexOf('export function placesPanel()'),ui.indexOf('let placesShown'));
  const context = { window:{addEventListener(){}}, input:{touch:true}, CREDIT:'license', el:(tag,props={},children=[])=>({tag,...props,children}) };
  vm.runInNewContext((places + help).replaceAll('export function','function') + '\nglobalThis.result=helpPanel("music");',context);
  const text=JSON.stringify(context.result);
  assert.match(text,/행동 버튼/); assert.match(text,/두 손가락 벌리기/); assert.doesNotMatch(text,/WASD|방향키|Space|이소모픽/);
});
test('the gate has two choices while the loading screen has one ready button and no floating expand link', () => {
  const html=read('worlds/seomyeon/index.html');
  assert.match(html,/id="entry-start" data-loading-start/);
  assert.doesNotMatch(html,/id="entry-wide"/);
  assert.match(read('experience-views.js'),/data-gate-mode/);
  assert.match(html,/id="tScreen"/); assert.doesNotMatch(read('experience-views.js'),/world-expand/);
});
test('music recording and sound pipeline stays intact; touch only changes the visible modes and help', () => {
  const before=readFileSync(new URL('../baseline-live/worlds/seomyeon/js/music.js',import.meta.url),'utf8');
  const after=read('worlds/seomyeon/js/music.js');
  const section = (s,from,to) => s.slice(s.indexOf(from),s.indexOf(to)).replace(/\?v=[a-f0-9]{12}/g,'');
  assert.equal(section(after,'function placeTake()','function removeRec('),section(before,'function placeTake()','function removeRec('));
  assert.equal(section(after,'function startRec()','function placeTake()'),section(before,'function startRec()','function placeTake()'));
  assert.match(after,/input.touch \? \['loop', 'casual'\]/);
});
