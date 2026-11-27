import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {nationalRouteDataset} from '../web/js/national-routes-data.js';
import {distanceKm} from '../web/js/core.js';
const root=new URL('../data-sources/national/facilities/',import.meta.url);
// 앱 실행 중 공용 서버에 요청하지 않습니다. 개발 시 수집한 공개 자료를 오프라인으로 묶습니다.
export function nationalFacilityPlan(){
 const names=[...new Set(nationalRouteDataset.routes.map(r=>r.mountainName))].sort((a,b)=>a.localeCompare(b,'ko'));
 return names.map(name=>{const routes=nationalRouteDataset.routes.filter(r=>r.mountainName===name).slice(0,4);const anchors=[];
  for(const route of routes)for(const point of [route.start,route.end])if(!anchors.some(p=>distanceKm(p,point)<0.1))anchors.push(point);
  return {name,routeIds:routes.map(r=>r.id),anchors};
 });
}
async function fetchFacilityPart(endpoint,batch,label,anchors){
 const query='[out:json][timeout:25];('+anchors.map(p=>`nwr(around:1500,${p.lat.toFixed(6)},${p.lng.toFixed(6)})["amenity"~"^(toilets|parking|restaurant|cafe)$"];`).join('')+');out meta center;';
 const path=new URL(`batch-${String(batch).padStart(2,'0')}-part-${label}.json`,root);
 try{const data=JSON.parse(await fs.readFile(path,'utf8'));if(data.query===query&&!data.remark&&data.elements)return data;}catch{}
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','User-Agent':'SangilTtara/0.9 source-data-review'},body:new URLSearchParams({data:query}),signal:AbortSignal.timeout(35000)});
 let data;
 if(response.status===504&&anchors.length>3){
  const middle=Math.ceil(anchors.length/2);
  const a=await fetchFacilityPart(endpoint,batch,label+'a',anchors.slice(0,middle));
  const b=await fetchFacilityPart(endpoint,batch,label+'b',anchors.slice(middle));
  const times=[...(a.sourceTimes||[a.osm3s.timestamp_osm_base]),...(b.sourceTimes||[b.osm3s.timestamp_osm_base])].sort();
  data={elements:[...new Map([...a.elements,...b.elements].map(item=>[item.type+'/'+item.id,item])).values()],osm3s:{timestamp_osm_base:times[0]},sourceTimes:times};
 }else{
  if(!response.ok)throw Error('공개 시설 수집 HTTP '+response.status+' (batch '+batch+', part '+label+')');
  data=await response.json();if(data.remark||!Array.isArray(data.elements)||!data.osm3s?.timestamp_osm_base)throw Error('완전한 시설 응답이 아닙니다.');
 }
 await fs.writeFile(path,JSON.stringify({...data,query}));return {...data,query};
}
export async function fetchNationalFacilityBatch(batch){
 if(!Number.isInteger(batch)||batch<0||batch>9)throw Error('배치 번호는 0~9입니다.');
 await fs.mkdir(root,{recursive:true});const plan=nationalFacilityPlan().slice(batch*10,batch*10+10);
 const path=new URL(`batch-${String(batch).padStart(2,'0')}.json`,root);
 try{const existing=JSON.parse(await fs.readFile(path,'utf8'));if(existing.elements&&existing.mountains){console.log(JSON.stringify({batch,reused:true,elements:existing.elements.length}));return existing;}}catch{}
 const endpoint='https://maps.mail.ru/osm/tools/overpass/api/interpreter';
 const anchors=plan.flatMap(m=>m.anchors),elements=new Map(),sourceTimes=[],queries=[];
 for(let offset=0;offset<anchors.length;offset+=12){
  const data=await fetchFacilityPart(endpoint,batch,String(offset/12),anchors.slice(offset,offset+12));
  for(const item of data.elements)elements.set(item.type+'/'+item.id,item);sourceTimes.push(...(data.sourceTimes||[data.osm3s.timestamp_osm_base]));queries.push(data.query);
 }
 const result={elements:[...elements.values()],osm3s:{timestamp_osm_base:sourceTimes.sort()[0]},sourceTimes,mountains:plan,endpoint,queries,retrievedAt:new Date().toISOString(),radiusMeters:1500};
 await fs.writeFile(path,JSON.stringify(result));console.log(JSON.stringify({batch,mountains:plan.length,anchors:anchors.length,elements:result.elements.length,sourceBaseAt:result.osm3s.timestamp_osm_base}));return result;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await fetchNationalFacilityBatch(Number(process.argv[2]));
