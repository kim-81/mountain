// 공식 GPX 원본만 읽는 빌드 도구입니다. 경로를 임의로 이어 붙이지 않습니다.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {nationalDataset} from '../web/js/national-data.js';
import {distanceKm} from '../web/js/core.js';

const root=new URL('../',import.meta.url);
const textValue=value=>String(value||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').trim();
const attribute=(tag,name)=>{const match=tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\x27]([^"\x27]+)["\x27]'));return match?Number(match[1]):NaN;};
export function parseOfficialGPX(xml){
 if(xml.length>4*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<gpx\b/.test(xml)||!/<\/gpx>\s*$/.test(xml))throw Error('지원하지 않는 GPX');
 const groups=[...xml.matchAll(/<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/g)];
 const segments=groups.map(group=>[...group[1].matchAll(/<trkpt\b([^>]*)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)].map(match=>({lat:attribute(match[1],'lat'),lng:attribute(match[1],'lon')})));
 if(!segments.length||segments.some(segment=>segment.length<2))throw Error('선형 경로 없음');
 if(segments.flat().some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||p.lat<32||p.lat>40||p.lng<124||p.lng>132))throw Error('대한민국 범위 밖 좌표');
 let km=0,maxStepMeters=0;
 for(const segment of segments)for(let i=1;i<segment.length;i++){const step=distanceKm(segment[i-1],segment[i]);km+=step;maxStepMeters=Math.max(maxStepMeters,step*1000);}
 const track=xml.match(/<trk\b[^>]*>([\s\S]*?)<trkseg/);
 const name=textValue(track?.[1].match(/<name>([\s\S]*?)<\/name>/)?.[1]);
 const pois=[...xml.matchAll(/<wpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/wpt>)/g)].map(match=>({lat:attribute(match[1],'lat'),lng:attribute(match[1],'lon'),name:textValue(match[2]?.match(/<name>([\s\S]*?)<\/name>/)?.[1])})).filter(p=>p.name&&Number.isFinite(p.lat)&&Number.isFinite(p.lng));
 return {segments,km,maxStepMeters,name,pois};
}
// 미리보기만 가볍게 만듭니다. 계산 거리는 단순화 전 원본 좌표를 사용합니다.
export function previewSegments(segments){return segments.map(points=>{
 const step=Math.max(1,Math.ceil((points.length-1)/299));
 return points.filter((_,i)=>i===0||i===points.length-1||i%step===0).map(p=>[p.lat,p.lng]);
});}
export async function importRoutes(){
 const folder=new URL('data-sources/national/gpx-20220112/100대명산/',root);
 const routes=[];const rejected=[];const hashes=new Set();let files=0;
 for(const directory of (await fs.readdir(folder)).sort()){
  const mountain=nationalDataset.mountains.find(m=>m.name===directory);
  for(const file of (await fs.readdir(new URL(encodeURIComponent(directory)+'/',folder))).sort()){
   files++;const relative=directory+'/'+file;const xml=await fs.readFile(new URL(encodeURIComponent(directory)+'/'+encodeURIComponent(file),folder),'utf8');
   try{
    if(!mountain)throw Error('산 이름 매칭 실패');
    const parsed=parseOfficialGPX(xml);const points=parsed.segments.flat();
    if(parsed.km<0.1||parsed.km>100)throw Error('길이 범위 검토 필요');
    if(parsed.maxStepMeters>300)throw Error('300m 초과 좌표 간격');
    if(Math.min(...points.map(p=>distanceKm(p,{lat:mountain.lat,lng:mountain.lng})))>15)throw Error('산 위치와 15km 이상 차이');
    const geometryHash=crypto.createHash('sha256').update(JSON.stringify(parsed.segments)).digest('hex');
    if(hashes.has(geometryHash))throw Error('동일 좌표 중복');hashes.add(geometryHash);
    const id='gpx-'+crypto.createHash('sha256').update(relative).digest('hex').slice(0,14);
    routes.push({id,mountainId:mountain.id,mountainName:mountain.name,name:parsed.name||file.replace(/\.gpx$/,''),sourceFile:relative,sourceSha256:crypto.createHash('sha256').update(xml).digest('hex'),km:Number(parsed.km.toFixed(2)),maxStepMeters:Math.round(parsed.maxStepMeters),pointCount:points.length,segments:previewSegments(parsed.segments),start:points[0],end:points.at(-1),landmarks:parsed.pois.filter(p=>distanceKm(p,points[0])<0.15||distanceKm(p,points.at(-1))<0.15).slice(0,6).map(p=>p.name),status:'preview-only',fieldVerified:false});
   }catch(error){rejected.push({file:relative,reason:error.message});}
  }
 }
 const coverage=nationalDataset.mountains.map(m=>({id:m.id,name:m.name,routes:routes.filter(r=>r.mountainId===m.id).length}));
 const source={title:'한국등산트레킹지원센터_산림청 100대명산',url:'https://www.data.go.kr/data/15098177/fileData.do',fileDate:'2022-01-12',portalModifiedAt:'2025-09-03',retrievedAt:'2026-11-27',license:'이용허락범위 제한 없음',notice:'2022년 공개 GPX입니다. 현재 통제·예약·시설·안전 상태는 미확인입니다. 지도 미리보기 전용이며 산행 안내로 사용하지 마세요.'};
 const data={source,routes};
 await fs.writeFile(new URL('web/js/national-routes-data.js',root),'export const nationalRouteDataset='+JSON.stringify(data)+';\n');
 const report={source,files,accepted:routes.length,rejected,coverage,mountainsWithRoutes:coverage.filter(m=>m.routes>0).length,mountainsWithThreeOrMore:coverage.filter(m=>m.routes>=3).length};
 await fs.writeFile(new URL('docs/national-route-validation.json',root),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({files,accepted:routes.length,rejected:rejected.length,mountains:report.mountainsWithRoutes,threeOrMore:report.mountainsWithThreeOrMore}));
 return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await importRoutes();
