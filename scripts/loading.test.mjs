import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const base=new URL('../dist/',import.meta.url);
const read=path=>readFileSync(new URL(path,base),'utf8');
const source=read('worlds/seomyeon/js/loading-model.js');
const model=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const uiSource=read('worlds/seomyeon/js/loading.js').replace(/^import[^\n]+\n/m,'');
const ui=await import('data:text/javascript;base64,'+Buffer.from(source+'\n'+uiSource).toString('base64'));
test('progress stays monotonic when new resource totals appear and never reaches 100 before readiness',()=>{
  const p=model.createLoadingProgress();assert.equal(p.update(1,.8).percent,56);assert.equal(p.update(1,.2).percent,56);
  assert.equal(p.update(1,1).percent,70);assert.equal(p.update(2).percent,85);assert.equal(p.update(3,1).percent,99);
  assert.equal(p.update(1,0).percent,99);assert.equal(p.finish({ready:true}).percent,100);assert.equal(p.get().mode,'ready');
});
test('timeout, partial preparation and failure do not become a completed progress bar',()=>{
  for(const reason of ['timeout','partial','skipped']){const p=model.createLoadingProgress();p.update(3,.5);const state=p.finish({ready:false,reason});assert.ok(state.percent<100);assert.equal(state.mode,'limited');}
  const p=model.createLoadingProgress();p.update(1,.3);p.fail();assert.equal(p.update(3,1).mode,'error');assert.ok(p.get().percent<100);
});
test('tips rotate every six seconds, wrap manually, pause on engagement/reduced motion and clean up',()=>{
  const timers=new Map(),changes=[];let id=0;
  const r=model.createTipRotator({count:7,onChange:(...args)=>changes.push(args),setTimer:(fn,ms)=>{assert.equal(ms,6000);timers.set(++id,fn);return id;},clearTimer:key=>timers.delete(key)});
  r.configure({});assert.equal(timers.size,1);[...timers.values()][0]();assert.deepEqual(changes.at(-1),[1,false]);
  r.configure({paused:true});assert.equal(timers.size,0);r.go(-1);assert.deepEqual(changes.at(-1),[6,true]);
  r.configure({paused:false,reduced:true});assert.equal(timers.size,0);r.configure({reduced:false,engaged:true});assert.equal(timers.size,0);
  r.configure({engaged:false,hidden:true});assert.equal(timers.size,0);r.configure({hidden:false});assert.equal(timers.size,1);
  r.destroy();const count=changes.length;r.next();assert.equal(timers.size,0);assert.equal(changes.length,count);
});
test('seven tips describe real places without keyboard shortcuts and distinguish posters from wall papers',()=>{
  assert.equal(model.LOADING_TIPS.length,7);assert.match(model.LOADING_TIPS[5].text,/게시 기둥/);assert.match(model.LOADING_TIPS[5].text,/자유 벽/);
  for(const tip of model.LOADING_TIPS)assert.doesNotMatch(tip.text,/\b[EMPB]\b|저장|예약|결제/);
});
function readyFixture(prepare=()=>{}){
  let now=0,disconnected=false;const queue=[],updates=[],previous=()=>{},manager={onProgress:previous};
  class V{set(){return this;}}
  const context={URLSearchParams,location:{search:''},performance:{now:()=>now},THREE:{DefaultLoadingManager:manager,Vector3:V},PerformanceObserver:class{observe(){}disconnect(){disconnected=true;}},requestAnimationFrame:fn=>queue.push(fn),console:{warn(){}}};
  const code=read('worlds/seomyeon/js/ready.js').replace(/^import[^\n]+\n/m,'').replaceAll('export ','');
  vm.runInNewContext(code+'\nglobalThis.wait=waitReady;',context);
  const camera={position:{x:0,y:0,z:0},clone:()=>({position:{copy(){}},lookAt(){},updateMatrixWorld(){}})};
  return {manager,updates,previous,get disconnected(){return disconnected;},wait:maxMs=>context.wait({renderer:{getRenderTarget(){},compile(){},render(){},setRenderTarget(){}},scene:{},camera,prepare,setProgress:(...args)=>updates.push(args),maxMs}),step(ms){now+=ms;const fn=queue.shift();if(fn)fn(now);}};
}
test('readiness reports actual phases, resolves only after stable frames and restores observers',async()=>{
  const f=readyFixture();const promise=f.wait(10000);f.manager.onProgress('asset',8,10);f.step(16);assert.equal(f.updates[0][0],1);assert.equal(f.updates[0][1],.8);
  f.step(1600);f.step(16);f.step(16);for(let i=0;i<70;i++)f.step(16);
  const result=await promise;assert.equal(result.ready,true);assert.equal(result.reason,'ready');assert.ok(f.updates.some(x=>x[0]===2));assert.ok(f.updates.some(x=>x[0]===3));assert.equal(f.manager.onProgress,f.previous);assert.equal(f.disconnected,true);
});
test('readiness timeout and prepare failure are explicit limited-entry outcomes',async()=>{
  const timeout=readyFixture();const pending=timeout.wait(1000);timeout.step(1001);assert.equal((await pending).reason,'timeout');
  const partial=readyFixture(()=>{throw Error('prepare failed');});const p=partial.wait(10000);partial.step(1600);partial.step(16);partial.step(16);for(let i=0;i<70;i++)partial.step(16);const result=await p;assert.equal(result.ready,false);assert.equal(result.reason,'partial');
});
class Node extends EventTarget {
  constructor(){super();this.textContent='';this.hidden=false;this.style={};this.dataset={};this.attributes={};this.classList={toggle(){}};}
  setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];}contains(){return false;}
}
function uiFixture(){
  const nodes=new Map(),find=selector=>{if(!nodes.has(selector))nodes.set(selector,new Node());return nodes.get(selector);};
  const dots=Array.from({length:7},(_,i)=>Object.assign(new Node(),{dataset:{tipIndex:String(i)}}));
  const steps=Array.from({length:3},(_,i)=>Object.assign(new Node(),{dataset:{loadingStep:String(i+1)}}));
  const root={querySelector:find,querySelectorAll:selector=>selector==='[data-tip-index]'?dots:steps};
  const document=Object.assign(new EventTarget(),{hidden:false,getElementById:()=>root});
  const reduced=Object.assign(new EventTarget(),{matches:true});
  const window=Object.assign(new EventTarget(),{matchMedia:()=>reduced});
  Object.assign(globalThis,{document,window,location:{pathname:'/worlds/seomyeon/index.html',search:'?from=gate'}});
  const instance=ui.createLoadingUI();return{instance,find,dots};
}
test('loading UI exposes manual tips with reduced motion and distinguishes ready, limited and error states',()=>{
  const f=uiFixture();try{
    assert.equal(f.find('[data-tip-pause]').disabled,true);f.find('[data-tip-next]').onclick();assert.equal(f.find('[data-tip-count]').textContent,'2 / 7');
    f.instance.progress(3,1);assert.equal(f.find('[data-loading-percent]').textContent,'99%');
    f.instance.finish({ready:false,reason:'timeout'});assert.equal(f.find('#entry-start').textContent,'먼저 둘러보기 →');assert.equal(f.find('#loading-delay').hidden,false);
    f.instance.fail();assert.equal(f.find('#loading-error').hidden,false);assert.equal(f.find('#loading-ready').hidden,true);assert.match(f.find('#loading-retry').href,/\?from=gate$/);
  }finally{f.instance.destroy();}
  const ready=uiFixture();try{ready.instance.finish({ready:true});assert.equal(ready.find('[data-loading-percent]').textContent,'100%');assert.equal(ready.find('#entry-start').textContent,'광장으로 들어가기 →');assert.equal(ready.find('#loading-delay').hidden,true);}finally{ready.instance.destroy();}
});
test('loading markup uses responsive real images, an accessible progress bar and one entrance',()=>{
  const html=read('worlds/seomyeon/index.html');assert.match(html,/css\/loading.css\?v=[a-f0-9]{12}/);assert.match(html,/role="progressbar"/);assert.equal((html.match(/id="entry-start"/g)||[]).length,1);
  assert.doesNotMatch(html,/entry-marks|entry-era|entry-caption|entry-wide/);
  for(const[,asset]of html.matchAll(/srcset="(\/assets\/redesign\/backdrops\/[^" ]+)"/g))assert.ok(existsSync(new URL('.'+asset,base)),asset);
});
