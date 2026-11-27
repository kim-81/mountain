// 기상청 단기예보 어댑터. 인증키는 서버 환경변수로만 전달합니다.
export const kmaSource={name:'기상청 단기예보',url:'https://www.weather.go.kr/w/weather/forecast/short-term.do',licence:'https://www.data.go.kr/data/15084084/openapi.do'};
const HOUR=3600000,KST=9*HOUR;
export function kmaGrid(lat,lng){
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<32||lat>40||lng<124||lng>132)throw Error('예보 조회 좌표가 올바르지 않습니다.');
 // 기상청 동네예보 5km Lambert 격자: 표준위도 30/60도, 기준경도 126도, 기준위도 38도.
 const rad=Math.PI/180,re=6371.00877/5,slat1=30*rad,slat2=60*rad;
 const sn=Math.log(Math.cos(slat1)/Math.cos(slat2))/Math.log(Math.tan(Math.PI/4+slat2/2)/Math.tan(Math.PI/4+slat1/2));
 const sf=Math.pow(Math.tan(Math.PI/4+slat1/2),sn)*Math.cos(slat1)/sn;
 const ro=re*sf/Math.pow(Math.tan(Math.PI/4+38*rad/2),sn);
 const ra=re*sf/Math.pow(Math.tan(Math.PI/4+lat*rad/2),sn),theta=(lng-126)*rad*sn;
 return {nx:Math.floor(ra*Math.sin(theta)+43+0.5),ny:Math.floor(ro-ra*Math.cos(theta)+136+0.5)};
}
const digits=time=>new Date(time+KST).toISOString().replace(/[-:T]/g,'').slice(0,12);
export function kmaBase(now){
 // 발표 직후의 배포 지연을 피하도록 30분의 여유를 둡니다.
 const safe=now-30*60000;const date=new Date(safe+KST),hour=date.getUTCHours();
 const slot=[23,20,17,14,11,8,5,2].find(value=>value<=hour);
 const stamp=slot===undefined?Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()-1,23)-KST:Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate(),slot)-KST;
 return {base_date:digits(stamp).slice(0,8),base_time:digits(stamp).slice(8,10)+'00',time:stamp};
}
function forecastTime(date,time){
 if(!/^\d{8}$/.test(String(date))||!/^\d{4}$/.test(String(time)))throw Error('예보 날짜 형식 오류');
 const hour=Number(time.slice(0,2)),minute=Number(time.slice(2));
 if(hour>24||minute>59||hour===24&&minute!==0)throw Error('예보 시각 오류');
 const midnight=Date.parse(`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}T00:00:00+09:00`);
 if(!Number.isFinite(midnight)||digits(midnight).slice(0,8)!==date)throw Error('예보 날짜 오류');
 const value=Date.parse(`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}T${hour===24?'00':time.slice(0,2)}:${time.slice(2)}:00+09:00`)+(hour===24?24*HOUR:0);
 if(!Number.isFinite(value))throw Error('예보 시각 오류');return value;
}
const numeric=(raw,min,max)=>{if(raw===null||raw===undefined||String(raw).trim()==='')return null;const value=Number(raw);return Number.isFinite(value)&&value>=min&&value<=max?value:null;};
export function kmaWeatherLabel(sky,pty){
 const rain={1:'비',2:'비/눈',3:'눈',4:'소나기',5:'빗방울',6:'빗방울/눈날림',7:'눈날림'};
 if(rain[pty])return rain[pty];return {1:'맑음',3:'구름 많음',4:'흐림'}[sky]||'상태 미확인';
}
export function kmaItems(raw){
 if(raw?.response?.header?.resultCode!=='00')throw Error('기상청 응답을 확인할 수 없습니다. 인증·승인 상태와 호출 한도를 확인해 주세요.');
 const body=raw.response.body;const items=body?.items?.item;
 if(!Array.isArray(items)||!items.length||items.length>1000)throw Error('기상청 예보 항목이 없습니다.');
 if(!Number.isInteger(Number(body.totalCount))||Number(body.totalCount)<items.length||Number(body.totalCount)>5000)throw Error('기상청 예보 개수를 확인할 수 없습니다.');
 return {items,total:Number(body.totalCount)};
}
export function parseKmaForecast(items,mountain,base,now=Date.now()){
 const grid=kmaGrid(mountain.lat,mountain.lng),slots=new Map();
 for(const item of items){
  if(Number(item.nx)!==grid.nx||Number(item.ny)!==grid.ny||item.baseDate!==base.base_date||item.baseTime!==base.base_time)throw Error('예보 격자·발표 시각이 요청과 다릅니다.');
  const time=forecastTime(item.fcstDate,item.fcstTime);if(time<base.time||time>now+7*24*HOUR)throw Error('예보 기간 범위 오류');if(!slots.has(time))slots.set(time,{});slots.get(time)[item.category]=item.fcstValue;
 }
 const timeline=[...slots.entries()].sort((a,b)=>a[0]-b[0]);
 const near=timeline.find(([time,values])=>time>=now-15*60000&&time<=now+2*HOUR&&numeric(values.TMP,-100,70)!==null);
 if(!near)throw Error('가까운 시각의 기상청 예보가 없습니다.');
 const today=digits(now).slice(0,8),dates=[...new Set(timeline.map(([time])=>digits(time).slice(0,8)))].filter(date=>date>=today).slice(0,3);
 const days=dates.map(date=>{
  const entries=timeline.filter(([time])=>digits(time).slice(0,8)===date);
  const values=entries.map(([,value])=>value);const defined=(code,min,max)=>values.map(v=>numeric(v[code],min,max)).filter(v=>v!==null);
  const lows=defined('TMN',-100,70),highs=defined('TMX',-100,70),rain=defined('POP',0,100);
  const noon=entries.find(([time])=>digits(time).slice(8,10)==='12')||entries[0];
  return {time:forecastTime(date,'1200'),label:kmaWeatherLabel(Number(noon[1].SKY),Number(noon[1].PTY)),low:lows.length?Math.min(...lows):null,high:highs.length?Math.max(...highs):null,rainProbability:rain.length?Math.max(...rain):null,sunrise:null,sunset:null};
 });
 const [validAt,value]=near;
 return {provider:'kma',mountainId:mountain.id,fetchedAt:now,modelTime:base.time,validAt,temperature:numeric(value.TMP,-100,70),feelsLike:null,humidity:numeric(value.REH,0,100),wind:numeric(value.WSD,0,150),gust:null,label:kmaWeatherLabel(Number(value.SKY),Number(value.PTY)),days,grid,source:kmaSource};
}
export async function fetchKmaForecast(mountain,{fetcher=globalThis.fetch,now=Date.now,serviceKey=process.env.KMA_SERVICE_KEY||''}={}){
 if(!serviceKey.trim())throw Error('기상청 인증키가 서버에 아직 설정되지 않았습니다.');
 const time=now(),base=kmaBase(time),grid=kmaGrid(mountain.lat,mountain.lng);const items=[];
 let key=serviceKey.trim();try{if(key.includes('%'))key=decodeURIComponent(key);}catch{throw Error('기상청 인증키 형식을 확인해 주세요.');}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  let total=Infinity;
  for(let page=1;items.length<total&&page<=5;page++){
   const url=new URL('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst');
   url.search=new URLSearchParams({serviceKey:key,pageNo:String(page),numOfRows:'1000',dataType:'JSON',base_date:base.base_date,base_time:base.base_time,nx:String(grid.nx),ny:String(grid.ny)}).toString();
   const response=await fetcher(url,{signal:controller.signal,credentials:'omit'});
   if(!response.ok)throw Error('기상청 제공처 연결 실패');
   const result=kmaItems(await response.json());total=result.total;items.push(...result.items);
  }
  if(items.length!==total)throw Error('기상청 예보 페이지 누락');
  return parseKmaForecast(items,mountain,base,time);
 }catch{throw Error('기상청 예보를 가져오지 못했습니다. 인증·승인 상태와 인터넷 연결을 확인해 주세요.');}
 finally{clearTimeout(timer);}
}
