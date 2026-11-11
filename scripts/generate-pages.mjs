import {readFileSync,writeFileSync} from 'node:fs';
const base=new URL('../dist/',import.meta.url);
const template=readFileSync(new URL('index.html',base),'utf8');
writeFileSync(new URL('main.html',base),template);
const root='https://hwahyemok-busan-culture.vercel.app/';
for(const [file,title] of [['heritage.html','무형유산 예술가'],['indie.html','인디 예술가'],['about.html','화혜목 이야기'],['collection.html','나의 모음집'],['loading.html','광장 입장'],['map.html','서면 광장'],['loading-mokgong.html','목공방 (가제)'],['loading-hwahye.html','화혜 공방 (가제)'],['404.html','페이지 없음']]){
 let html=template;
 const match=html.match(/(<script id="site-structured-data" type="application\/ld\+json">)([\s\S]*?)(<\/script>)/);
 const data=JSON.parse(match[2]);
 const page=data['@graph'].find(n=>n['@type']==='CollectionPage');
 page['@id']=root+file+'#webpage';page.url=root+file;page.name='화혜목 — '+title;
 page.description=title+' 화면의 프로토타입입니다. 부산 로컬 3D 광장을 체험하는 기획 예시·시연 상태입니다. 실존 예술가·영상·예약·결제는 제공하지 않습니다. 작품은 내 브라우저에만 저장합니다.';
 html=html.replace(match[0],match[1]+'\n'+JSON.stringify(data,null,2)+'\n'+match[3]);
 html=html.replace(/(<link rel="canonical" href=")[^"]+/, '$1'+root+file).replace(/(<meta property="og:url" content=")[^"]+/,'$1'+root+file);
 html=html.replace(/<title>[^<]+<\/title>/,'<title>화혜목 — '+title+'</title>');
 html=html.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]+/g,'$1화혜목 — '+title);
 writeFileSync(new URL(file,base),html);
}
console.log('Generated MAIN, category, story and experience HTML pages.');
