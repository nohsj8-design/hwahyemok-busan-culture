const endpoint='https://apis.data.go.kr/6260000/BusanCultureDayService/getBusanCultureDay';
const clean=value=>String(value??'').replace(/<[^>]*>/g,'').trim().slice(0,500);
function findBody(value){
  if(!value||typeof value!=='object')return null;
  if(value.body||value.item||value.items)return value;
  for(const child of Object.values(value)){const found=findBody(child);if(found)return found}
  return null;
}
export default async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  const send=(status,data)=>res.status(status).json(data);
  if(req.method!=='GET'){res.setHeader('Allow','GET');return send(405,{error:'허용되지 않은 요청입니다.'})}
  const key=process.env.BUSAN_CULTURE_SERVICE_KEY?.trim();
  if(!key||key.length<10)return send(503,{error:'문화소식 연결을 준비하고 있습니다.',code:'CONFIGURATION'});
  try{
    const all=[];
    let total=0;
    for(let page=1;page<=10;page++){
      const url=new URL(endpoint);
      let decoded=key;try{decoded=decodeURIComponent(key)}catch{}
      url.searchParams.set('serviceKey',decoded);
      url.searchParams.set('pageNo',String(page));
      url.searchParams.set('numOfRows','100');
      url.searchParams.set('resultType','json');
      const response=await fetch(url,{signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('HTTP_'+response.status);
      const rawText=await response.text();
      let data;try{data=JSON.parse(rawText)}catch{throw Error('FORMAT')}
      if(data.OpenAPI_ServiceResponse)throw Error('AUTHORIZATION');
      const root=findBody(data);
      if(!root||!['00','0','0000','NORMAL_CODE'].includes(String(root.header?.resultCode??root.header?.code??'00')))throw Error('upstream');
      const body=root.body??root;
      const raw=body.items?.item??body.items??body.item??[];
      const rows=Array.isArray(raw)?raw:raw&&typeof raw==='object'?[raw]:[];
      all.push(...rows);
      total=Number(body.totalCount)||all.length;
      if(all.length>=total||!rows.length)break;
    }
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
    const items=all.flatMap(row=>{
      const date=clean(row.dt_ymd);
      const matches=[...date.matchAll(/(20\d{2})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/g)];
      if(!matches.length)return [];
      const dates=matches.map(m=>m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'));
      if(dates.at(-1)<today)return [];
      let href='';try{const u=new URL(clean(row.url));if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)href=u.href}catch{}
      return [{title:clean(row.program_nm)||clean(row.place_nm),date,time:clean(row.dt_time),place:clean(row.place_nm),district:clean(row.gugun),benefit:clean(row.benefit),url:href,sortDate:dates[0]}];
    }).sort((a,b)=>a.sortDate.localeCompare(b.sortDate));
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=1800, stale-while-revalidate=3600');
    return send(200,{items:items.slice(0,4),totalUpcoming:items.length,source:'부산광역시 · 문화가 있는 날',checkedAt:new Date().toISOString()});
  }catch(error){const reason=/^(HTTP_\d{3}|FORMAT|AUTHORIZATION)$/.test(error.message)?error.message:error.name==='TimeoutError'?'TIMEOUT':'RESPONSE';return send(502,{error:'문화소식을 잠시 불러올 수 없습니다.',code:reason})}
}
