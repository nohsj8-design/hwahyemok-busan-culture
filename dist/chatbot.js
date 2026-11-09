import {createNavigationGuide, ROUTES} from './navigation-guide.mjs';

const navigation = window.hwahyemokNavigation;
const dialog = document.querySelector('#navigation-chat');
const form = document.querySelector('#chat-form');
const input = document.querySelector('#chat-input');
const log = document.querySelector('#chat-messages');
const guide = createNavigationGuide(navigation.getCatalog());
let state = {};
let trigger;
let lastViewed;

function context() { return {...navigation.getContext(),lastViewed}; }
function updateContext() { document.querySelector('#chat-context').textContent = `현재 메뉴: ${ROUTES[context().route] || '홈'}`; }
function addMessage(speaker,text,actions = []) {
  const item = document.createElement('li');
  item.className = speaker === 'user' ? 'chat-user' : 'chat-assistant';
  const name = document.createElement('strong');
  name.textContent = speaker === 'user' ? '나' : '탐색 도우미';
  const body = document.createElement('p');
  body.textContent = text;
  item.append(name,body);
  if (actions.length) {
    const group = document.createElement('div');
    group.className = 'chat-actions';
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click',()=>activate(action));
      group.append(button);
    }
    item.append(group);
  }
  log.append(item);
  while (log.children.length > 30) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}
function showReply(reply) { state = reply.state; addMessage('bot',reply.text,reply.actions); }
function ask(query) {
  const text = query.trim().slice(0,300);
  if (!text) {input.focus();return;}
  addMessage('user',text);
  showReply(guide.reply(text,context(),state));
}
function closeChat(restoreFocus = true) {
  dialog.close();
  document.querySelectorAll('[data-chat-open]').forEach(b=>b.setAttribute('aria-expanded','false'));
  if (restoreFocus && trigger?.isConnected) trigger.focus();
}
function activate(action) {
  if (action.kind === 'prompt') {if(action.context)state=action.context;ask(action.query);input.focus();return;}
  // Destination methods validate against known routes and content IDs.
  closeChat(false);
  if (action.kind === 'film') {state={topic:'film',filmIds:[action.id]};lastViewed={kind:'film',id:action.id};}
  if (action.kind === 'program') {state={topic:'program',programIds:[action.id]};lastViewed={kind:'program',id:action.id};}
  navigation.activate(action);
}
document.querySelectorAll('[data-chat-open]').forEach(button=>{
  button.addEventListener('click',()=>{
    if (dialog.open) {closeChat();return;}
    trigger = button;
    updateContext();
    if (!log.children.length) showReply(guide.start(context()));
    dialog.show();
    button.setAttribute('aria-expanded','true');
    input.focus();
    log.scrollTop = log.scrollHeight;
  });
  button.disabled = false;
});
document.querySelector('#chat-close').addEventListener('click',()=>closeChat());
dialog.addEventListener('cancel',e=>{e.preventDefault();closeChat();});
document.querySelector('#chat-reset').addEventListener('click',()=>{
  log.replaceChildren();state={};lastViewed=undefined;
  showReply(guide.start(context()));input.focus();
});
form.addEventListener('submit',e=>{
  e.preventDefault();
  if (!input.value.trim()) {input.focus();return;}
  const query=input.value;input.value='';ask(query);input.focus();
});
document.querySelectorAll('[data-chat-prompt]').forEach(b=>b.addEventListener('click',()=>{ask(b.dataset.chatPrompt);input.focus();}));
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-action]');
  if (target && ['film','program'].includes(target.dataset.action)) {
    lastViewed={kind:target.dataset.action,id:target.dataset.id};
    state=target.dataset.action==='film'?{topic:'film',filmIds:[target.dataset.id]}:{topic:'program',programIds:[target.dataset.id]};
  }
},true);
window.addEventListener('hashchange',()=>{if(dialog.open)updateContext();});
dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeChat();}});
