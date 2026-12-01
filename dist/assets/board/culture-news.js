const region=document.querySelector('.culture-news');
if(region){
 const host=region.querySelector('.culture-news-empty');
 const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node};
 try{
  const response=await fetch('/api/culture-news');
  if(!response.ok)throw Error('unavailable');
  const data=await response.json();
  host.replaceChildren();
  host.className='culture-news-results';
  if(!data.items.length){host.append(text('strong','현재 안내할 예정 프로그램이 없습니다.'))}
  for(const item of data.items){
   const row=document.createElement(item.url?'a':'div');row.className='culture-news-item';
   if(item.url){row.href=item.url;row.target='_blank';row.rel='noopener noreferrer'}
   row.append(text('strong',item.title),text('small',[item.date,item.time,item.district,item.place].filter(Boolean).join(' · ')));
   if(item.benefit)row.append(text('span',item.benefit));
   host.append(row);
  }
  host.append(text('small',data.source));
 }catch{
  host.replaceChildren(text('strong','문화소식을 잠시 불러올 수 없습니다.'));
 }
}
