const main=document.querySelector('main');
const icons={'▴':'arrow-up','↗':'arrow-up-right','→':'chevron-right','‹':'chevron-left','›':'chevron-right','✓':'check'};
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class','action-icon');svg.setAttribute('aria-hidden','true');
 const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','/assets/board/enhance-icons.svg#i-'+name);svg.append(use);return svg;
}
function enhance(){
 observer.disconnect();
 const walker=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
 const texts=[];while(walker.nextNode())texts.push(walker.currentNode);
 for(const node of texts){
  if(!/[▴↗→‹›✓]/.test(node.textContent)||node.parentElement.closest('script,style,textarea,input'))continue;
  const parts=node.textContent.split(/([▴↗→‹›✓])/),fragment=document.createDocumentFragment();
  for(const part of parts)fragment.append(icons[part]?icon(icons[part]):document.createTextNode(part));
  node.replaceWith(fragment);
 }
 for(const button of main.querySelectorAll('[data-week-pick],button.pick'))button.setAttribute('aria-pressed',String(button.disabled));
 observer.observe(main,{childList:true,subtree:true,characterData:true});
}
const observer=new MutationObserver(enhance);enhance();
let timer;
document.addEventListener('click',event=>{
 if(!event.target.closest('[data-week-pick],button.pick'))return;
 const status=main.querySelector('[role=status]');
 if(!status)return;
 const watch=new MutationObserver(()=>{
  if(!status.textContent.trim())return;
  let toast=document.querySelector('.ui-feedback');
  if(!toast){toast=document.createElement('div');toast.className='ui-feedback';toast.setAttribute('role','status');document.body.append(toast)}
  toast.textContent=status.textContent;status.textContent='';watch.disconnect();clearTimeout(timer);timer=setTimeout(()=>toast.remove(),2400);
 });
 watch.observe(status,{childList:true,characterData:true,subtree:true});setTimeout(()=>watch.disconnect(),8000);
},true);
