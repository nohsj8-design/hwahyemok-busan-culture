export const WORLD_KEY='hwahyemok.seomyeon.plaza.v3';
export const PREPARED_KEY='hwahyemok.entry-profile.v1';
export function prepareProfile(storage,session,selected){
 try{const raw=JSON.parse(storage.getItem(WORLD_KEY)||'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
 const profile=raw.profile&&typeof raw.profile==='object'&&!Array.isArray(raw.profile)?raw.profile:{};
 const next={...profile,role:selected.role==='art'?'art':'music',char:/^0[1-7]$/.test(selected.char)?selected.char:'06',outfit:[0,1,2].includes(Number(selected.outfit))?Number(selected.outfit):0,nick:String(selected.nick||'').trim().slice(0,8)};
 next.inst=typeof profile.inst==='string'?profile.inst:'piano';next.medium=typeof profile.medium==='string'?profile.medium:'brush';
 storage.setItem(WORLD_KEY,JSON.stringify({...raw,profile:next}));try{session.setItem(PREPARED_KEY,'yes');}catch{}
 return true;}catch{return false;}
}
