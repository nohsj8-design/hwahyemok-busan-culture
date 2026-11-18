import './navigation-data.js';
export const ROUTES={home:'MAIN',spaces:'공간',plaza:'서면광장',heritage:'예술가',collection:'아이템 모음집',about:'화혜목 이야기'};
export function createNavigationGuide(){
 const route=key=>({kind:'route',route:key,label:ROUTES[key]});
 const menu=()=>['home','spaces','heritage','collection','about'].map(route);
 const answer=(text,actions=menu())=>({text,actions,state:{}});
 const start=(c={})=>answer(`현재 ‘${ROUTES[c.route]||'MAIN'}’ 화면입니다. MAIN에서 캐릭터를 고르고, 공간에서 서면광장·해운대·광안리·부산역을 살펴보세요. 지금은 서면광장만 입장할 수 있어요.`);
 const reply=(input,c={})=>{const q=String(input).trim().toLowerCase().replace(/\s/g,'').slice(0,300);
 if(/개인정보|대화저장|저장하|외부전송/.test(q))return answer('대화는 외부로 전송하거나 저장하지 않습니다. 캐릭터와 광장 데이터는 현재 브라우저에 보관됩니다.',[{kind:'info',page:'privacy',label:'개인정보 안내'}]);
 if(/해운대|광안리|부산역|맵이동|공간이동/.test(q))return answer('해운대·광안리·부산역은 준비 중입니다. 앞으로 맵 안의 활동을 통해 공간을 오가는 방향이며, 현재는 서면광장만 입장할 수 있어요.',[route('spaces')]);
 if(/목공방|화혜(?!목)|꽃신|나무/.test(q))return answer('공간 메뉴는 부산의 장소를 중심으로 바뀌었습니다. 전통과 창작을 여러 공간에서 함께 만나는 방향으로 준비하고 있어요.',[route('spaces')]);
 if(/배지/.test(q))return answer('배지 획득은 아직 준비 중입니다. 아이템 모음집에는 맵에서 얻어 보관 중인 아이템이 표시돼요.',[{kind:'collection',label:'아이템 모음집 열기'}]);
 if(/아이템|모음집|작품집|보관|기록/.test(q))return answer('아이템 모음집은 맵에서 얻은 아이템을 모아 보는 곳입니다. 지금은 서면광장에서 주워 작품집에 보관한 그림 종이를 볼 수 있어요. 연주·소원·탑돌이는 아이템에 포함되지 않습니다.',[{kind:'collection',label:'아이템 모음집 열기'}]);
 if(/캐릭터|역할|모습/.test(q))return answer('MAIN에서 역할·캐릭터·옷차림·활동명을 미리 고르고 입장할 수 있어요. 맵 안에서도 캐릭터를 바꿀 수 있습니다.',[route('home')]);
 if(/예술가|무형|공예|전통|목조각|장인|인디|음악|창작|홍보|업로드|유튜브|sns|인스타|아마추어/.test(q))return answer('예술가는 누구나 이미지·유튜브 영상·SNS 링크로 자신의 작품과 활동을 소개하는 공개 공간입니다. 게시 기능은 아직 준비 중이에요.',[route('heritage')]);
 if(/공간둘러|전체공간|공간목록/.test(q))return answer('서면광장·해운대·광안리·부산역을 공간 메뉴에서 살펴보세요. 현재는 서면광장만 열려 있어요.',[route('spaces')]);
 if(globalThis.HWM_NAVIGATION.plazaKeywords.some(word=>q.includes(word)))return answer('서면광장은 지금 입장할 수 있는 첫 공간입니다. 부산탑 아래에서 걷고 연주하고 그리며, 그림 종이를 주워 아이템 모음집에 담아 보세요.',[route('plaza')]);
 if(/이야기|이름|소개|ai|유래|화혜목/.test(q))return answer('화혜목은 부산의 공간을 탐험하고, 예술을 체험하며, 누구나 창작을 소개하는 세계를 만들어 가는 교육 프로젝트입니다.',[route('about')]);
 if(!q||/현재|메뉴|처음|안녕|어떻게|체험|입장/.test(q))return start(c);
 return answer('요청에 맞는 안내를 찾지 못했어요. 공간과 예술가를 선택하거나 검색해 보세요.',[...menu(),{kind:'search',query:String(input).slice(0,300),label:'사이트 검색'}]);};
 return {start,reply};
}
