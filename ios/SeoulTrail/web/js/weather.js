import {backend,apiRequest} from './api.js';
import {weatherAge,kmaWeatherSource as weatherSource} from './weather-data.js';
import {weatherPoint} from './weather-points.js';
import {escapeHTML as e} from './core.js';
const states=new Map();
const pending=new Map();
function validWeather(data,id){return data?.provider==='kma'&&data.mountainId===id&&Number.isFinite(data.validAt)&&data.validAt>=data.modelTime&&data.validAt<=data.fetchedAt+2*3600000&&Array.isArray(data.days)&&data.days.length>0&&data.days.length<=3&&data.days.every(day=>day&&Number.isFinite(day.time))&&weatherAge(data)!=='expired';}
function cached(id) {
  try {
    const data=JSON.parse(localStorage.getItem('sangil-weather-'+id)||'null');
    return validWeather(data,id)?data:null;
  } catch {return null;}
}
export function weatherState(id) {
  if(!states.has(id)){const data=cached(id);states.set(id,{status:data&&weatherAge(data)==='fresh'?'ready':'idle',data,error:null});}
  return states.get(id);
}
export function loadWeather(mountain,{connection=backend,request=apiRequest}={}) {
  if(!weatherPoint(mountain?.id))return Promise.resolve();
  if(pending.has(mountain.id))return pending.get(mountain.id);
  const state=weatherState(mountain.id);
  state.status='loading';state.error=null;
  const work=(async()=>{
  try {
    if(!connection.available||connection.features?.kmaWeather!==1)throw Error('기상청 날씨 연결 준비 중입니다. 인증키 설정과 서버 업데이트 후 이용할 수 있습니다.');
    const data=(await request('weather/'+mountain.id)).weather;
    if(!validWeather(data,mountain.id))throw Error('기상청 예보의 제공처·유효 시간 또는 형식을 확인할 수 없습니다.');
    state.data=data;state.status='ready';
    try{localStorage.setItem('sangil-weather-'+mountain.id,JSON.stringify(data));}catch{/* 날씨 캐시 실패는 산행 기록 저장에 영향을 주지 않습니다. */}
  }catch(error){state.error=error.message;state.status='error';}
  })();
  pending.set(mountain.id,work);work.finally(()=>{if(pending.get(mountain.id)===work)pending.delete(mountain.id);});return work;
}
const value=(number,unit='')=>typeof number==='number'&&Number.isFinite(number)?`${Math.round(number)}${unit}`:'미확인';
const when=(time,day=false)=>Number.isFinite(time)?new Date(time).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',...(day?{month:'numeric',day:'numeric',weekday:'short'}:{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}):'시각 미확인';
export function weatherPanel(mountain) {
  const state=weatherState(mountain.id),age=weatherAge(state.data);
  const data=age==='expired'?null:state.data;
  const stale=data&&(age!=='fresh'||data.stale||state.error||!navigator.onLine);
  const status=state.status==='loading'?'날씨를 확인하고 있어요':data?(stale?'이전 예보 · 최신 정보 재확인 필요':'최근 수신한 예보'):state.error?'날씨 연결 실패':'날씨 조회 준비';
  return `<div class="weather-strip"><div class="weather-heading"><h3>산행 날씨</h3><span class="data-badge ${data&&!stale?'verified':'sample'}">${e(status)}</span></div>
    ${data?`<div class="weather-now"><b>${value(data.temperature,'°')} · ${e(data.label)}</b><span>가까운 예보 시각 ${e(when(data.validAt))} · 바람 ${value(data.wind,'m/s')}</span></div><div class="weather-days">${data.days.map(day=>`<div><b>${e(when(day.time,true))}</b><span>${e(day.label)}</span><span>최저 ${value(day.low,'°')} / 최고 ${value(day.high,'°')}</span><span>제공 시간대 최대 강수 확률 ${value(day.rainProbability,'%')}</span></div>`).join('')}</div><p>수신 ${e(when(data.fetchedAt))} · 발표 ${e(when(data.modelTime))}</p><p>오늘 남은 시간대만 포함될 수 있으며, 일 최저·최고가 원문에 없으면 미확인으로 표시합니다.</p>`:'<p>아직 유효한 기상청 예보가 없습니다. 서버 연결 준비 또는 인터넷 상태를 확인해 주세요.</p>'}
    ${state.error?`<p class="form-error">${e(state.error)}</p>`:''}
    <button class="outline" data-action="weather-refresh" data-id="${mountain.id}" ${state.status==='loading'?'disabled':''}>날씨 다시 확인</button>
    <p>산의 공개 대표 좌표를 포함한 5km 격자 예보입니다. 정상 관측값·탐방 통제 상태와는 다릅니다.</p><p><a href="${weatherSource.url}" target="_blank" rel="noopener">${weatherSource.name} 원문 ↗</a> · <a href="${weatherSource.licence}" target="_blank" rel="noopener">공공데이터포털 · 표시 형식 변환</a></p></div>`;
}
