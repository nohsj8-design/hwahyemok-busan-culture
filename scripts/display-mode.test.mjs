import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createFullscreenAdapter } from '../dist/display-mode.mjs';

function nativeFixture(kind='standard',denied=false) {
  const doc=new EventTarget();
  const target={};let requested=0,options;
  if(kind==='standard'){
    doc.fullscreenEnabled=true;
    target.requestFullscreen=function(arg){requested++;options=arg;if(denied)return Promise.reject(Error('denied'));doc.fullscreenElement=target;doc.dispatchEvent(new Event('fullscreenchange'));return Promise.resolve();};
    doc.exitFullscreen=async()=>{doc.fullscreenElement=null;doc.dispatchEvent(new Event('fullscreenchange'));};
  }else if(kind==='webkit'){
    doc.webkitFullscreenEnabled=true;
    target.webkitRequestFullscreen=function(){requested++;if(denied)throw Error('denied');doc.webkitFullscreenElement=target;doc.dispatchEvent(new Event('webkitfullscreenchange'));};
    doc.webkitExitFullscreen=()=>{doc.webkitFullscreenElement=null;doc.dispatchEvent(new Event('webkitfullscreenchange'));};
  }
  return{doc,target,get requested(){return requested;},get options(){return options;}};
}
test('standard request is invoked synchronously and requests hiding browser navigation',async()=>{
  const f=nativeFixture(),adapter=createFullscreenAdapter(f.doc,f.target);
  const promise=adapter.request();assert.equal(f.requested,1);
  assert.deepEqual(await promise,{ok:true});assert.equal(f.options.navigationUI,'hide');
  assert.equal(adapter.active(),f.target);await adapter.exit();assert.equal(adapter.active(),null);
});
test('WebKit void-returning request and prefixed change/exit events are supported',async()=>{
  const f=nativeFixture('webkit'),adapter=createFullscreenAdapter(f.doc,f.target);let changes=0;
  const unsubscribe=adapter.subscribe(()=>changes++);
  assert.equal(adapter.canEnter(),true);assert.deepEqual(await adapter.request(),{ok:true});await adapter.exit();
  assert.equal(changes,2);unsubscribe();f.doc.dispatchEvent(new Event('webkitfullscreenchange'));assert.equal(changes,2);
});
test('unsupported, rejected and thrown requests return explicit outcomes',async()=>{
  const unsupported=nativeFixture('none');assert.deepEqual(await createFullscreenAdapter(unsupported.doc,unsupported.target).request(),{ok:false,reason:'unsupported'});
  for(const kind of ['standard','webkit']){const f=nativeFixture(kind,true);assert.deepEqual(await createFullscreenAdapter(f.doc,f.target).request(),{ok:false,reason:'denied'});}
});
test('a prefixed request that never enters cannot leave the UI waiting forever',async()=>{
  const f=nativeFixture('webkit');f.target.webkitRequestFullscreen=()=>{};
  assert.deepEqual(await createFullscreenAdapter(f.doc,f.target).request(),{ok:false,reason:'timeout'});
});
test('fullscreen exit failure is reported without pretending the display has changed',async()=>{
  const f=nativeFixture();const adapter=createFullscreenAdapter(f.doc,f.target);await adapter.request();
  f.doc.exitFullscreen=()=>Promise.reject(Error('denied'));assert.equal(await adapter.exit(),false);assert.equal(adapter.active(),f.target);
});
function shellFixture(denied=false) {
  const f=nativeFixture('standard',denied),events={},classes=new Set(),attributes={};
  const span={textContent:''},button={disabled:false,querySelector:()=>span,setAttribute:(k,v)=>{attributes[k]=v;},addEventListener:(name,fn)=>{events[name]=fn;}};
  const status={hidden:true,textContent:''},messages=[],shellNodes=[{},{},{}];
  const frame={contentWindow:{postMessage:message=>messages.push(message)},focus(){}};
  Object.defineProperty(frame,'src',{get:()=>'/worlds/seomyeon/index.html?from=gate',set(){assert.fail('playing world navigated');}});
  Object.assign(f.target,{querySelector:selector=>selector==='.world-frame'?frame:selector==='[data-world-screen]'?button:status});
  Object.assign(f.doc,{querySelector:()=>f.target,querySelectorAll:()=>shellNodes,body:{classList:{contains:value=>classes.has(value),toggle:(value,on)=>on?classes.add(value):classes.delete(value)}},activeElement:{focus(){}}});
  const window={scrollY:25,scrollTo(){},addEventListener:(name,fn)=>{events[name]=fn;}};
  const code=readFileSync(new URL('../dist/world-shell.js',import.meta.url),'utf8').replace(/^import[^\n]+\n/m,'');
  vm.runInNewContext(code,{document:f.doc,window,location:{origin:'http://test.local'},createFullscreenAdapter});
  return{...f,events,window,frame,classes,attributes,status,span,shellNodes};
}
test('native exit returns to the same running iframe and updates the shell button',async()=>{
  const f=shellFixture();const original=f.frame;
  assert.equal((await f.window.HWM_WORLD_SHELL.enterFromGate()).mode,'native');assert.equal(f.attributes['aria-pressed'],'true');
  await f.events.click();assert.equal(f.attributes['aria-pressed'],'false');assert.equal(f.frame,original);assert.equal(f.classes.has('world-wide'),false);
});
test('failed expansion during play fills the viewport without replacing or navigating the iframe',async()=>{
  const f=shellFixture(true),original=f.frame;
  await f.events.click();assert.equal(f.classes.has('world-wide'),true);assert.equal(f.status.hidden,false);assert.equal(f.frame,original);
  assert.ok(f.shellNodes.every(n=>n.inert));await f.events.click();assert.equal(f.classes.has('world-wide'),false);assert.ok(f.shellNodes.every(n=>!n.inert));
});
test('denied entry is returned as standalone, without using the playing-world fallback',async()=>{
  const f=shellFixture(true);assert.equal((await f.window.HWM_WORLD_SHELL.enterFromGate()).mode,'standalone');assert.equal(f.classes.has('world-wide'),false);
});
