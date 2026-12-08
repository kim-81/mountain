import test from 'node:test';
import assert from 'node:assert/strict';
import {kmaGrid,kmaBase,kmaItems,parseKmaForecast,fetchKmaForecast,kmaWeatherLabel} from '../server/kma-weather.mjs';
import {weatherMountains} from '../web/js/weather-points.js';
import {weatherAge} from '../web/js/weather-data.js';
import {createWeatherService} from '../server/weather.mjs';
import {backend} from '../web/js/api.js';
import {loadWeather,weatherState,weatherPanel} from '../web/js/weather.js';
const now=Date.parse('2026-11-27T10:00:00+09:00'),base=kmaBase(now);
const mountain=weatherMountains.find(m=>m.name==='한라산');
function fixture(m=mountain){const grid=kmaGrid(m.lat,m.lng);return Object.entries({TMP:'0',WSD:'2',REH:'60',SKY:'1',PTY:'0',POP:'0',TMN:'-1',TMX:'5'}).map(([category,fcstValue])=>({...grid,baseDate:base.base_date,baseTime:base.base_time,fcstDate:'20261127',fcstTime:'1000',category,fcstValue}));}
const response=items=>({response:{header:{resultCode:'00'},body:{totalCount:items.length,items:{item:items}}}});

test('전국 106개 날씨 지점의 격자와 발표 시각을 한국 시간으로 계산한다',()=>{
 assert.equal(weatherMountains.length,106);assert.deepEqual(kmaGrid(37.5665,126.978),{nx:60,ny:127});assert.deepEqual(kmaGrid(35.1796,129.0756),{nx:98,ny:76});
 assert.throws(()=>kmaGrid(NaN,127));for(const m of weatherMountains){const g=kmaGrid(m.lat,m.lng);assert.ok(g.nx>0&&g.nx<150&&g.ny>0&&g.ny<254);}
 assert.deepEqual(base,{base_date:'20261127',base_time:'0800',time:Date.parse('2026-11-27T08:00:00+09:00')});
 assert.equal(kmaBase(Date.parse('2026-11-27T02:15:00+09:00')).base_date,'20261126');
 assert.equal(kmaBase(Date.parse('2026-11-27T02:30:00+09:00')).base_time,'0200');
});

test('기상청 예보는 0과 결측을 구분하고 격자·발표일·날짜 오류를 거부한다',()=>{
 const items=fixture(),data=parseKmaForecast(items,mountain,base,now);assert.equal(data.provider,'kma');assert.equal(data.temperature,0);assert.equal(data.days[0].rainProbability,0);assert.equal(data.days[0].low,-1);assert.equal(data.feelsLike,null);assert.equal(data.gust,null);
 assert.equal(parseKmaForecast(items.filter(i=>!['TMN','TMX'].includes(i.category)),mountain,base,now).days[0].low,null);
 assert.equal(weatherAge(data,now),'fresh');assert.equal(weatherAge(data,now+7*3600000),'expired');
 assert.throws(()=>parseKmaForecast(items.map(i=>({...i,nx:1})),mountain,base,now),/격자/);
 assert.throws(()=>parseKmaForecast(items.map(i=>({...i,baseDate:'20261126'})),mountain,base,now),/발표/);
 assert.throws(()=>parseKmaForecast(items.map(i=>({...i,fcstDate:'20260231'})),mountain,base,now),/날짜/);
 assert.throws(()=>kmaItems({response:{header:{resultCode:'30'}}}));assert.equal(kmaWeatherLabel(1,3),'눈');
});

test('서버 인증키는 URL에 한 번만 인코딩하고 오류 응답으로 노출하지 않는다',async()=>{
 let url;const data=await fetchKmaForecast(mountain,{now:()=>now,serviceKey:'not-real%2Bkey%3D',fetcher:async value=>{url=new URL(value);return {ok:true,json:async()=>response(fixture())};}});
 assert.equal(data.mountainId,mountain.id);assert.equal(url.protocol,'https:');assert.equal(url.hostname,'apis.data.go.kr');assert.equal(url.searchParams.get('serviceKey'),'not-real+key=');
 await assert.rejects(fetchKmaForecast(mountain,{serviceKey:'',fetcher:()=>{throw Error('unexpected');}}),/아직 설정/);
 await assert.rejects(fetchKmaForecast(mountain,{serviceKey:'not-real-secret',fetcher:async()=>{throw Error('not-real-secret');}}),error=>!error.message.includes('not-real-secret'));
});

test('기상청 여러 페이지를 끝까지 받으며 페이지 누락·인증 오류는 정상 예보로 만들지 않는다',async()=>{
 const all=[...fixture(),...Array.from({length:993},(_,i)=>({...fixture()[0],category:'EXTRA'+i}))];let pages=[];
 const data=await fetchKmaForecast(mountain,{serviceKey:'not-real',now:()=>now,fetcher:async value=>{const page=Number(new URL(value).searchParams.get('pageNo'));pages.push(page);const raw=response(all.slice((page-1)*1000,page*1000));raw.response.body.totalCount=all.length;return {ok:true,json:async()=>raw};}});
 assert.deepEqual(pages,[1,2]);assert.equal(data.temperature,0);
 await assert.rejects(fetchKmaForecast(mountain,{serviceKey:'not-real',now:()=>now,fetcher:async()=>({ok:true,json:async()=>({response:{header:{resultCode:'30'}}})})}),/가져오지 못/);
});

test('기상청 서비스는 요청 중복을 막고 실패 시 이전 수신 시각을 보존한다',async()=>{
 let time=now,calls=0,fail=false;const service=createWeatherService({serviceKey:'not-real',now:()=>time,fetcher:async()=>{calls++;await new Promise(resolve=>setImmediate(resolve));if(fail)throw Error('offline');return {ok:true,json:async()=>response(fixture())};}});
 const [a,b]=await Promise.all([service(mountain.id),service(mountain.id)]);assert.equal(calls,1);assert.equal(a.fetchedAt,b.fetchedAt);
 time+=20*60000;fail=true;const stale=await service(mountain.id);assert.equal(stale.stale,true);assert.equal(stale.fetchedAt,now);
 time+=7*3600000;await assert.rejects(service(mountain.id),e=>e.status===503);
});

test('클라이언트는 옛 서버·다른 제공처를 차단하고 재조회 실패 시 이전 기상청 예보임을 표시한다',async()=>{
 const realNow=Date.now(),data={...parseKmaForecast(fixture(),mountain,base,now),fetchedAt:realNow,modelTime:realNow,validAt:realNow};let calls=0;
 const connection={available:true,features:{kmaWeather:1}};
 await loadWeather(mountain,{connection:{available:true,features:{}},request:async()=>{calls++;}});assert.equal(calls,0);assert.equal(weatherState(mountain.id).status,'error');
 const request=async()=>{calls++;await new Promise(resolve=>setImmediate(resolve));return {weather:data};};
 await Promise.all([loadWeather(mountain,{connection,request}),loadWeather(mountain,{connection,request})]);assert.equal(calls,1);assert.equal(weatherState(mountain.id).status,'ready');
 await loadWeather(mountain,{connection,request:async()=>{throw Error('검사용 실패');}});assert.equal(weatherState(mountain.id).data.fetchedAt,realNow);assert.ok(weatherPanel(mountain).includes('이전 예보'));
 await loadWeather(mountain,{connection,request:async()=>({weather:{...data,provider:'open-meteo'}})});assert.equal(weatherState(mountain.id).status,'error');assert.equal(backend.available,false);
});

test('개인정보 공유 중지 상태에서도 공개 기상청 예보는 별도로 조회한다',async()=>{const t=Date.now();const data={...parseKmaForecast(fixture(),mountain,base,now),fetchedAt:t,modelTime:t,validAt:t};let calls=0;await loadWeather(mountain,{connection:{available:false,features:{publicTestMode:1,kmaWeather:1}},request:async()=>{calls++;return {weather:data};}});assert.equal(calls,1);assert.equal(weatherState(mountain.id).status,'ready');});
