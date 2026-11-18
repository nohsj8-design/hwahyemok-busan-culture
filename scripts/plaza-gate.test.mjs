import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const base=new URL('../dist/',import.meta.url);
const read=path=>readFileSync(new URL(path,base),'utf8');
function setup(support=true) {
  const order=[], children=[], callbacks={}, labels={}, events={};
  const choices=['inline','wide'].map(mode=>({dataset:{gateMode:mode},addEventListener(type,fn){callbacks[mode]=fn;},setAttribute(){},removeAttribute(){},focus(){}}));
  const mount={hidden:true,append(frame){order.push('mount');children.push(frame);},querySelector:()=>children[0]};
  const gate={hidden:false,querySelectorAll:()=>choices,querySelector(selector){return labels[selector] ||= {textContent:'',hidden:true};}};
  const stage={style:{setProperty(){}},classList:{add(){}},getBoundingClientRect:()=>({top:100}),querySelector:selector=>selector==='[data-plaza-gate]'?gate:mount};
  if(support)stage.requestFullscreen=()=>{};
  const document={fullscreenEnabled:support,querySelector:selector=>selector==='.plaza-stage'?stage:null,querySelectorAll:()=>[],createElement(){return {setAttribute(){},addEventListener(){},focus(){}};}};
  const window={innerHeight:844,scrollY:0,matchMedia:()=>({matches:false}),addEventListener(name,fn){events[name]=fn;},HWM_WORLD_SHELL:{canFullscreen:()=>support,async enterFromGate(){order.push('expand');return {mode:support?'native':'standalone'};},sync(){}}};
  window.top={location:{href:''}};
  vm.runInNewContext(read('plaza-gate.js').replace(/^import[^\n]+\n/m,''),{document,window});
  return {order,children,callbacks,labels,gate,mount,choices,window,events};
}
test('gate ships meaningful initial HTML with no iframe or world preload',()=>{
  for(const file of ['map.html','loading.html']){
    const html=read(file);
    assert.match(html,/data-plaza-gate/);assert.doesNotMatch(html,/<iframe|three\.module|rel="modulepreload"/);
    assert.equal((html.match(/data-gate-mode=/g)||[]).length,2);
    assert.match(html,/plaza-gate-caption">플레이 화면/);
    for(const [,asset]of html.matchAll(/srcset="(\/assets\/redesign\/backdrops\/[^" ]+)"/g))assert.ok(existsSync(new URL('.'+asset,base)),asset);
  }
});
test('normal choice mounts exactly one world only after selection, with no fullscreen request',async()=>{
  const f=setup();assert.equal(f.children.length,0);
  await f.callbacks.inline();await f.callbacks.inline();await f.callbacks.wide();
  assert.deepEqual(f.order,['mount']);assert.equal(f.children.length,1);
  assert.equal(f.children[0].src,'/worlds/seomyeon/index.html?from=gate');assert.equal(f.gate.hidden,true);assert.equal(f.mount.hidden,false);
});
test('unsupported wide entry navigates the top window before mounting any world',async()=>{
  const f=setup(false);assert.match(f.labels['[data-gate-wide-title]'].textContent,/광장 전용 화면/);
  await f.callbacks.wide();assert.deepEqual(f.order,['expand']);assert.equal(f.children.length,0);
  assert.equal(f.window.top.location.href,'/worlds/seomyeon/index.html?from=gate&screen=standalone');
});
test('supported wide entry requests fullscreen before mounting one world',async()=>{
  const f=setup(true);await f.callbacks.wide();assert.deepEqual(f.order,['expand','mount']);assert.equal(f.children.length,1);
});
test('returning from a standalone page through the back-forward cache re-enables entry choices',async()=>{
  const f=setup(false);await f.callbacks.wide();assert.ok(f.choices.every(choice=>choice.disabled));
  f.events.pageshow({persisted:true});assert.ok(f.choices.every(choice=>!choice.disabled));
  await f.callbacks.wide();assert.deepEqual(f.order,['expand','expand']);
});
