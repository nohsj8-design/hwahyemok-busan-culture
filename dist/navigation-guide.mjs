export const ROUTES={home:'MAIN',films:'무형유산 예술가',artists:'인디 예술가',about:'화혜목 이야기'};
export function createNavigationGuide(){
 const menu=()=>Object.entries(ROUTES).map(([route,label])=>({kind:'route',route,label}));
 const answer=(text,actions=menu())=>({text,actions,state:{}});
 const start=(c={})=>answer(`현재 ‘${ROUTES[c.route]||'MAIN'}’ 화면입니다. 부산 로컬 문화를 탐험하고 조작하는 디지털 체험을 준비합니다. 첫 맵에서 걷고 연주하고 그리는 3D 체험을 할 수 있습니다. 실존 예술가·영상은 공란입니다.`);
 const reply=(input,c={})=>{const q=String(input).trim().toLowerCase().replace(/\s/g,'').slice(0,300);
 if(/개인정보|대화저장|저장하|외부전송/.test(q))return answer('대화는 외부로 전송하거나 저장하지 않습니다. 새로고침이나 대화 초기화로 지워집니다. 이전 브라우저 기록은 모음집에서 직접 지울 수 있어요.',[{kind:'info',page:'privacy',label:'개인정보 안내'}]);
 if(/광장|로터리|서면|맵|월드/.test(q))return answer('첫 맵은 ‘현대로 넘어온 서면 로터리 부산탑’입니다. 3D로 걷고 연주하고 그릴 수 있으며, 캐릭터·작품은 내 브라우저에만 저장됩니다.',[{kind:'route',route:'plaza',label:'광장 시연 입장'}]);
 if(/프로그램|신청|예약|결제|가격|취소/.test(q))return answer('프로그램 신청 기능은 제거했습니다. 화혜목은 부산 로컬 디지털 체험을 준비하는 서비스로, 오프라인 신청·예약·결제를 받지 않습니다. 서면 광장의 3D 체험은 이용할 수 있습니다.');
 if(/무형|공예|전통|목조각|장인/.test(q))return answer('무형유산 예술가 화면은 공예의 작업 세계를 탐험할 입구입니다. 콘텐츠는 공란이며 실제 장인의 출연·협업은 없습니다.',[menu()[1]]);
 if(/인디|음악|서면|창작/.test(q))return answer('인디 예술가 화면은 부산의 장소와 창작을 경험할 입구입니다. 서면 광장 3D 체험을 볼 수 있고, 예술가 기록은 공란입니다.',[menu()[2]]);
 if(/이야기|이름|소개|ai|유래/.test(q))return answer('화혜목은 부산 로컬 문화를 디지털 경험으로 재해석하는 프로토타입입니다. AI는 콘텐츠 제작과 구현에 활용하는 수단입니다.',[menu()[3]]);
 if(/모음집|저장한/.test(q))return answer('3D 광장 작품집은 연주·그림을 내 브라우저에 저장합니다. 사이트 배지 모음집은 별개이며, 모음집에서 브라우저 기록을 지울 수 있습니다.',[{kind:'collection',label:'모음집 열기'}]);
 if(!q||/현재|메뉴|처음|안녕|어떻게|체험|입장/.test(q))return start(c);
 return answer('요청에 맞는 안내를 찾지 못했어요. 분야를 선택하거나 검색해보세요.',[...menu(),{kind:'search',query:String(input).slice(0,300),label:'사이트 검색'}]);};return {start,reply};}
