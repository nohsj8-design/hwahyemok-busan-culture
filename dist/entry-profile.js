import {prepareProfile,WORLD_KEY} from './entry-profile-model.mjs';
const char=document.querySelector('#entry-char');
if(char){
 const outfit=document.querySelector('#entry-outfit'),nick=document.querySelector('#entry-nick');
 try{const profile=JSON.parse(localStorage.getItem(WORLD_KEY)||'{}')?.profile;if(profile){if(/^0[1-7]$/.test(profile.char))char.value=profile.char;if([0,1,2].includes(profile.outfit))outfit.value=String(profile.outfit);nick.value=String(profile.nick||'').slice(0,8);document.querySelector(`[name="entry-role"][value="${profile.role==='art'?'art':'music'}"]`).checked=true;}}catch{}
 const selected=()=>({char:char.value,outfit:outfit.value,nick:nick.value,role:document.querySelector('[name="entry-role"]:checked').value});
 const summary=()=>{const p=selected();document.querySelector('[data-profile-summary]').textContent=char.selectedOptions[0].textContent+' · '+(p.role==='art'?'미술인':'음악인')+(p.nick.trim()?' · '+p.nick.trim():'');};
 document.querySelector('.profile-fields').addEventListener('input',summary);document.querySelector('.profile-fields').addEventListener('change',summary);summary();
 document.querySelectorAll('[data-profile-enter],[data-profile-spaces]').forEach(link=>link.addEventListener('click',event=>{let ok=false;try{ok=prepareProfile(localStorage,sessionStorage,selected());}catch{}if(!ok){event.preventDefault();document.querySelector('[data-profile-status]').textContent='캐릭터를 저장하지 못했어요. 저장 공간 설정을 확인하거나 맵에서 캐릭터 고르기해 주세요.';}}));
}
