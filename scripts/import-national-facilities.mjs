import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {distanceKm} from '../web/js/core.js';
const root=new URL('../',import.meta.url);
export function cleanPublicFacility(item){
 if(!item||typeof item!=='object')return null;
 const t=item.tags||{};if(!['node','way','relation'].includes(item.type)||!Number.isSafeInteger(item.id)||item.id<=0)return null;
 if(['private','no'].includes(t.access)||['yes','true'].includes(t.disused)||t.abandoned==='yes'||t.demolished==='yes'||['closed','off'].includes(t.opening_hours))return null;
 const kind=t.amenity;if(!['toilets','parking','restaurant','cafe'].includes(kind))return null;
 const lat=item.lat??item.center?.lat,lng=item.lon??item.center?.lon;
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<32||lat>40||lng<124||lng>132)return null;
 const text=(value,length=160)=>typeof value==='string'?value.slice(0,length):null;
 const name=text(t['name:ko']||t.name);if(['restaurant','cafe'].includes(kind)&&!name)return null;
 const id=item.type+'/'+item.id;
 return {id,kind,name,lat,lng,approximate:item.type!=='node',openingHours:text(t.opening_hours),fee:text(t.fee,40),access:text(t.access,40),cuisine:text(t.cuisine,80),address:text([t['addr:city'],t['addr:street'],t['addr:housenumber']].filter(Boolean).join(' ')),sourceUrl:'https://www.openstreetmap.org/'+id,sourceModifiedAt:text(item.timestamp,40)};
}
export async function importNationalFacilities(){
 const features=new Map(),mountains=[],sourceTimes=[],retrievedTimes=[];
 for(let batch=0;batch<10;batch++){
  const raw=JSON.parse(await fs.readFile(new URL(`data-sources/national/facilities/batch-${String(batch).padStart(2,'0')}.json`,root),'utf8'));
  if(raw.remark||!raw.osm3s?.timestamp_osm_base||!Array.isArray(raw.elements)||!Array.isArray(raw.mountains))throw Error('불완전한 배치 '+batch);
  mountains.push(...raw.mountains);sourceTimes.push(...(raw.sourceTimes||[raw.osm3s.timestamp_osm_base]));retrievedTimes.push(raw.retrievedAt);
  for(const item of raw.elements){const clean=cleanPublicFacility(item);if(clean)features.set(clean.id,clean);}
 }
 if(mountains.length!==99||new Set(mountains.map(m=>m.name)).size!==99)throw Error('산별 시설 수집 범위가 예상과 다릅니다.');
 const retained=new Map(),index={};
 for(const mountain of mountains){
  const ids=new Set();
  for(const anchor of mountain.anchors){const counts={};const sorted=[...features.values()].map(item=>({item,km:distanceKm(anchor,item)})).filter(row=>row.km<=1.6).sort((a,b)=>a.km-b.km||a.item.id.localeCompare(b.item.id));
   for(const {item} of sorted){if((counts[item.kind]||0)>=20)continue;counts[item.kind]=(counts[item.kind]||0)+1;ids.add(item.id);retained.set(item.id,item);}
  }
  index[mountain.name]={ids:[...ids],routeIds:mountain.routeIds};
 }
 const source={name:'OpenStreetMap 시설 등록 정보',url:'https://www.openstreetmap.org/copyright',license:'ODbL-1.0',licenseUrl:'https://opendatacommons.org/licenses/odbl/1-0/',baseFrom:sourceTimes.sort()[0],baseTo:sourceTimes.at(-1),retrievedAt:retrievedTimes.sort().at(-1),radiusKm:1.5,notice:'현재 영업·개방·접근 가능 여부는 현장 미확인입니다. 직선거리이며 실제 걷는 거리나 맛집 평가 순위가 아닙니다.'};
 const data={source,mountainIndex:index,features:[...retained.values()]};
 await fs.writeFile(new URL('web/js/national-facilities-data.js',root),'export const nationalFacilityDataset='+JSON.stringify(data)+';\n');
 const report={source,mountains:mountains.length,mountainsWithFacilities:Object.values(index).filter(m=>m.ids.length).length,queriedRoutes:mountains.reduce((n,m)=>n+m.routeIds.length,0),features:data.features.length,countsByKind:Object.fromEntries(['restaurant','cafe','parking','toilets'].map(kind=>[kind,data.features.filter(f=>f.kind===kind).length]))};
 await fs.writeFile(new URL('docs/national-facility-coverage.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));return data;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await importNationalFacilities();
