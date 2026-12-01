const region=document.querySelector('.culture-news');
if(region){
 const host=region.querySelector('.culture-news-empty');
 const empty=message=>{host.className='culture-news-results culture-news-vacant';host.replaceChildren();const art=document.createElement('div');art.className='culture-calendar';art.setAttribute('aria-hidden','true');art.innerHTML='<span></span><i></i><i></i><i></i><i></i><i></i><i></i>';host.append(art,text('strong',message))};
 const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node};
 try{
  const response=await fetch('/api/culture-news');
  if(!response.ok)throw Error('unavailable');
  const data=await response.json();
  host.replaceChildren();
  host.className='culture-news-results';
  if(!data.items.length){empty('다음 문화소식을 기다리고 있어요')}
  for(const item of data.items){
   const row=document.createElement(item.url?'a':'div');row.className='culture-news-item';
   if(item.url){row.href=item.url;row.target='_blank';row.rel='noopener noreferrer'}
   row.append(text('strong',item.title),text('small',[item.date,item.time,item.district,item.place].filter(Boolean).join(' · ')));
   if(item.benefit)row.append(text('span',item.benefit));
   host.append(row);
  }
  host.append(text('small',data.source));
 }catch{
  empty('문화소식을 잠시 불러올 수 없습니다.');
 }
}
