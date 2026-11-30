// 공식 공개 페이지의 제목·날짜만 읽습니다. 페이지의 코드와 임의 주소는 사용하지 않습니다.
export const noticeSources={
  knps:{name:'국립공원공단 탐방 통제',url:'https://www.knps.or.kr/front/portal/safe/acsCtrList.do?menuNo=8000340'},
  seoultrail:{name:'서울둘레길 공지',url:'https://gil.seoul.go.kr/bbsctt/list.do?key=2304100032'},
  citywall:{name:'서울 한양도성 공지',url:'https://seoulcitywall.seoul.go.kr/board/B0001.do?bcaId=0&pageIndex=1'}
};
// 공식 통제 목록의 사무소 ID·공원 명칭을 일치시켜 다른 공원의 상태가 섞이지 않게 합니다.
export const knpsOffices={
 '0001':['지리산','지리산경남'],'0002':['지리산','지리산전북'],'0003':['지리산','지리산전남'],'0004':['경주','경주'],'0005':['계룡산','계룡산'],'0006':['한려해상','한려해상'],'0007':['한려해상','한려해상동부'],'0008':['설악산','설악산'],'0009':['속리산','속리산'],'0010':['내장산','내장산'],'0011':['내장산','내장백암'],'0012':['가야산','가야산'],'0013':['덕유산','덕유산'],'0014':['태안해안','태안해안'],'0015':['다도해해상','다도해해상'],'0016':['다도해해상','다도해서부'],'0017':['치악산','치악산'],'0018':['월악산','월악산'],'0019':['북한산','북한산'],'0020':['북한산','북한산도봉'],'0021':['소백산','소백산'],'0022':['소백산','소백산북부'],'0023':['월출산','월출산'],'0024':['변산반도','변산반도'],'0025':['무등산','무등산'],'0026':['무등산','무등산동부'],'0027':['오대산','오대산'],'0028':['주왕산','주왕산'],'0029':['태백산','태백산'],'0030':['팔공산','팔공산동부'],'0031':['팔공산','팔공산서부'],'0032':['금정산','금정산']
};
export function knpsParkFor(mountain){
 const name=typeof mountain==='object'?mountain?.name:'';
 if((typeof mountain==='string'?mountain:mountain?.id)==='bukhansan')return '북한산';
 if(name==='적상산')return '덕유산';if(name==='도봉산')return '북한산';
 const exact=['가야산','계룡산','금정산','내장산','덕유산','무등산','북한산','설악산','소백산','속리산','오대산','월악산','월출산','주왕산','지리산','치악산','태백산','팔공산'];
 return exact.includes(name)?name:null;
}
export function noticeSourceFor(value){const id=typeof value==='object'?value?.id:value;return knpsParkFor(value)?'knps':['inwangsan','bukhaksan'].includes(id)?'citywall':typeof value==='object'&&id?.startsWith('national-')?null:'seoultrail';}
function plain(text){return text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]*>/g,' ').replace(/&(?:#(\d+)|#x([a-f\d]+)|([a-z]+));/gi,(all,n,x,name)=>{if(n||x){const code=parseInt(n||x,n?10:16);return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[name.toLowerCase()]||all;}).replace(/\s+/g,' ').trim().slice(0,300);}
export function parseOfficialNotices(sourceId,html,fetchedAt=Date.now()){
  if(!Object.hasOwn(noticeSources,sourceId)||typeof html!=='string'||html.length>2*1024*1024||!Number.isFinite(fetchedAt))throw Error('공식 공지 응답을 확인할 수 없습니다.');
  const source=noticeSources[sourceId],items=[];
  if(sourceId==='knps'){
    for(const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]){
      const id=row.match(/rstId=(\d{4})\b/)?.[1],office=knpsOffices[id],cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>plain(m[1]));
      if(!office||![3,4].includes(cells.length))continue;
      const [park,title]=office,status=cells.at(-2),date=cells.at(-1);
      if(cells[0]!==park||(cells.length===4?cells[1]:cells[0])!==title||!['정상','부분통제','전면통제'].includes(status)||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(date))continue;
      const stamp=Date.parse(date.replace(' ','T')+':00+09:00');
      if(!Number.isFinite(stamp)||new Date(stamp+9*3600000).toISOString().slice(0,16).replace('T',' ')!==date)continue;
      items.push({id,park,title,status,date,url:'https://www.knps.or.kr/front/portal/safe/acsCtrDtl.do?menuNo=8000340&rstId='+id});
    }
  }else if(sourceId==='seoultrail'){
    for(const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[]){
      const link=row.match(/<a\b[^>]*href="javascript:goView\('(\d{10})'\);"[^>]*>([\s\S]*?)<\/a>/i),date=row.match(/<td\b[^>]*class="data"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/td>/i)?.[1];
      if(link&&date&&plain(link[2]))items.push({id:link[1],title:plain(link[2]),date,url:'https://gil.seoul.go.kr/bbsctt/view.do?key=2304100032&sc_bbscttSn='+link[1]});
    }
  }else{
    const addCityNotice = (id, title, date) => {
      const cleaned = title ? plain(title) : '';
      if (cleaned && date) items.push({id,title:cleaned,date,url:'https://seoulcitywall.seoul.go.kr/board/B0001.do?act=read&bpoId='+id+'&bcaId=0&pageIndex=1'});
    };
    for (const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || []) {
      const link = row.match(/<a\b[^>]*href="\?act=read&amp;bpoId=(\d{1,9})&amp;bcaId=0&amp;pageIndex=1"[^>]*>([\s\S]*?)<\/a>/i);
      const date = row.match(/<td\b[^>]*class="date"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/td>/i)?.[1];
      if (link) addCityNotice(link[1], link[2], date);
    }
    for(const link of html.matchAll(/<a\b[^>]*href="\?act=read&amp;bpoId=(\d{1,9})&amp;bcaId=0&amp;pageIndex=1"[^>]*>([\s\S]*?)<\/a>/gi)){
      const title=link[2].match(/<strong\b[^>]*class="title"[^>]*>([\s\S]*?)<\/strong>/i)?.[1],date=link[2].match(/<i\b[^>]*class="date"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/i>/i)?.[1];
      addCityNotice(link[1], title, date);
    }
  }
  if(!items.length)throw Error('공식 페이지의 표시 형식이 바뀌었거나 공지 자료가 없습니다. 원문을 확인해 주세요.');
  return {sourceId,source:source.name,url:source.url,fetchedAt,items:[...new Map(items.map(item=>[item.id,item])).values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,sourceId==='knps'?64:24)};
}
export function noticeAge(data,now=Date.now()){const age=now-data?.fetchedAt;return !Number.isFinite(age)||age< -60000||age>30*60000?'expired':age>5*60000?'stale':'fresh';}

export function selectNotices(data, mountain) {
  if (data.sourceId === 'knps') {const park=knpsParkFor(mountain);return park?data.items.filter(item=>(item.park||knpsOffices[item.id]?.[0])===park).slice(0,6):[];}
  const number = data.sourceId === 'seoultrail' && mountain.courseId?.match(/^seoul-dulle-(\d+)$/)?.[1];
  const byNumber = number ? new RegExp(`(?:^|[^\\d])0?${number}\\s*코스`) : null;
  const names = [mountain.name];
  if (mountain.id === 'bukhaksan') names.push('백악');
  const relevant = [];
  const other = [];
  for (const item of data.items) {
    const safety = /통제|우회|폐쇄|출입\s*(?:제한|금지)|이용\s*불가/.test(item.title);
    const matches = byNumber?.test(item.title) || names.some(name => name && item.title.includes(name));
    (safety && matches ? relevant : other).push(item);
  }
  return [...relevant, ...other].slice(0, 6);
}
