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
// hotfix2: 픽·공유 토스트는 app.js toast()가 직접 띄움. 여기서는 문자 기호 → 아이콘 교체만 한다.
