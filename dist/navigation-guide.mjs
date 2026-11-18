import './navigation-data.js';
export const ROUTES={home:'MAIN',plaza:'서면 광장',mokgong:'목공방 (가제)',hwahye:'화혜 공방 (가제)',heritage:'예술가',about:'화혜목 이야기'};
export function createNavigationGuide(){
 const menu=()=>Object.entries(ROUTES).map(([route,label])=>({kind:'route',route,label}));
 const route=key=>({kind:'route',route:key,label:ROUTES[key]});
 const answer=(text,actions=menu())=>({text,actions,state:{}});
 const start=(c={})=>answer(`현재 ‘${ROUTES[c.route]||'MAIN'}’ 화면입니다. 서면 광장, 목공방, 화혜 공방 세 공간과 예술가 자리를 안내해요.`);
 const reply=(input,c={})=>{const q=String(input).trim().toLowerCase().replace(/\s/g,'').slice(0,300);
  if(/개인정보|대화저장|저장하|외부전송/.test(q))return answer('대화는 외부로 전송하거나 저장하지 않습니다. 새로고침이나 대화 초기화로 지워집니다. 광장 기록은 모음집에서 직접 지울 수 있어요.',[{kind:'info',page:'privacy',label:'개인정보 안내'}]);
  if(/목공방|화혜(?!목)|꽃신|나무/.test(q))return answer('목공방과 화혜 공방은 가제이며 준비 중입니다. 열리면 MAIN 공간 카드에 먼저 표시됩니다.',[route(/화혜(?!목)|꽃신/.test(q)?'hwahye':'mokgong')]);
  if(/배지/.test(q))return answer('배지 획득은 준비 중입니다. 광장에서 남긴 그림·연주·소원과 탑돌이 기록은 나의 모음집에서 볼 수 있어요.',[{kind:'collection',label:'모음집 열기'}]);
  if(/모음집|기록|저장한/.test(q))return answer('광장에서 남긴 그림·연주·소원과 탑돌이 기록은 나의 모음집에서 볼 수 있어요. 그림은 광장 안 작품집에서도 다룰 수 있습니다.',[{kind:'collection',label:'모음집 열기'}]);
  if(globalThis.HWM_NAVIGATION.plazaKeywords.some(word=>q.includes(word)))return answer('첫 공간은 ‘현대로 넘어온 서면 로터리 부산탑’입니다. 3D로 걷고 연주하고 그릴 수 있어요.',[route('plaza')]);
  if(/예술가|무형|공예|전통|목조각|장인|인디|음악|창작/.test(q))return answer('예술가 페이지에서 무형유산 장인과 인디 작가 자리를 볼 수 있어요. 아직 소개는 준비 중입니다.',[route('heritage')]);
  if(/이야기|이름|소개|ai|유래|화혜목/.test(q))return answer('화혜목은 부산의 로컬 문화를 디지털 체험으로 잇는 교육 프로젝트입니다.',[route('about')]);
  if(!q||/현재|메뉴|처음|안녕|어떻게|체험|입장/.test(q))return start(c);
  return answer('요청에 맞는 안내를 찾지 못했어요. 공간과 예술가를 선택하거나 검색해보세요.',[...menu(),{kind:'search',query:String(input).slice(0,300),label:'사이트 검색'}]);
 };
 return {start,reply};
}
