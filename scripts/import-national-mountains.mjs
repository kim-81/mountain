import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

// 공공데이터포털 CSV를 순수 텍스트로 변환합니다. 원문 HTML은 앱에서 실행하지 않습니다.
export function parseCSV(text){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(Boolean))rows.push(row);row=[];value='';}else value+=c;}
 if(quoted)throw Error('CSV 따옴표 형식 오류');if(value||row.length){row.push(value);rows.push(row);}return rows;
}
export function decodeEntities(text){
 let value=String(text||'');for(let i=0;i<4;i++){const before=value;value=value.replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&nbsp;/g,' ');if(value===before)break;}return value;
}
export function plainText(text){return decodeEntities(text).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<br\s*\/?\s*>|<\/p>|<\/li>/gi,'\n').replace(/<[^>]+>/g,'').replace(/\\t/g,' ').replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n').trim();}
export function extractCourses(html){
 return [...decodeEntities(html).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell=>plainText(cell[1]))).filter(cells=>cells.length>=2&&cells[1]).map((cells,index)=>({id:'reference-'+(index+1),label:cells[0],pathText:cells[1],timeText:cells[2]||'원문 미제공',basis:'원문 기준 · 편도/왕복 미대조',status:'reference-only'}));
}
const regionPatterns=[['서울',/서울/],['부산',/부산/],['대구',/대구/],['인천',/인천/],['광주',/광주광역/],['대전',/대전/],['울산',/울산/],['세종',/세종/],['경기',/경기도/],['강원',/강원/],['충북',/충청북/],['충남',/충청남/],['전북',/전라북|전북/],['전남',/전라남/],['경북',/경상북/],['경남',/경상남/],['제주',/제주/]];
export function convertRows(rows){
 if(rows.length!==101||rows[0].length!==11)throw Error('공식 100개 행과 11개 열을 확인하세요.');
 const names=new Set();return rows.slice(1).map((r,index)=>{
  if(r.length!==11||names.has(r[0]))throw Error('열 수 또는 산 이름 중복 오류: '+r[0]);names.add(r[0]);
  const lat=Number(r[9]),lng=Number(r[10]);if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<32||lat>40||lng<124||lng>132)throw Error('좌표 범위 확인: '+r[0]);
  const regions=regionPatterns.filter(([,pattern])=>pattern.test(r[1])).map(([name])=>name);if(!regions.length)throw Error('지역 미분류: '+r[0]);
  return {id:'national-'+createHash('sha256').update(r[0].normalize('NFKC')).digest('hex').slice(0,12),sourceRow:index+1,name:r[0],address:r[1],regions,elevation:Number(r[2])||null,lat,lng,difficultyText:plainText(r[3]),selectionReason:plainText(r[4]),overview:plainText(r[5]),hikingPoints:plainText(r[6]),referenceCourses:extractCourses(r[7]),transportText:plainText(r[8])};
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const root=new URL('../',import.meta.url);const bytes=await fs.readFile(new URL('data-sources/national/forest100.csv',root));const rows=parseCSV(bytes.toString('utf8').replace(/^\uFEFF/,''));const mountains=convertRows(rows);
 const dataset={source:{title:'산림청 국립자연휴양림관리소 숲나들e 숲길 100대명산 정보',url:'https://www.data.go.kr/data/15112801/fileData.do',license:'이용허락범위 제한 없음',licenseUrl:'https://www.data.go.kr/ugs/selectPortalPolicyView.do',fileDate:'2025-04-21',portalModifiedAt:'2026-09-03',retrievedAt:'2026-11-27',sha256:createHash('sha256').update(bytes).digest('hex'),notice:'원문에는 과거 시설명·교통 설명이 포함될 수 있습니다. 현행 코스·통제·운영 상태와 대조하지 않은 참고 자료입니다.'},mountains};
 await fs.mkdir(new URL('web/national-data/',root),{recursive:true});await fs.writeFile(new URL('web/national-data/mountains.json',root),JSON.stringify(dataset));await fs.writeFile(new URL('web/js/national-data.js',root),'// 공식 CSV에서 자동 생성. scripts/import-national-mountains.mjs로 갱신합니다.\nexport const nationalDataset='+JSON.stringify(dataset)+';\n');
 console.log(JSON.stringify({mountains:mountains.length,referenceCourses:mountains.reduce((n,m)=>n+m.referenceCourses.length,0),sourceDate:dataset.source.fileDate}));
}
