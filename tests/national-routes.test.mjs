import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {parseOfficialGPX,previewSegments} from '../scripts/import-national-routes.mjs';
import {nationalRouteDataset} from '../web/js/national-routes-data.js';
import {nationalRoutesFor,nationalRoutesPanel,nationalRoutePreview,sortedNationalRoutes,toggleNationalRouteComparison,routePointMapURL,filteredNationalRoutes,nationalRouteCards} from '../web/js/national-routes.js';

test('전국 경로 검색은 원문 경유지·거리·즐겨찾기를 함께 적용하며 원본을 변경하지 않는다',()=>{
 const source=nationalRoutesFor('한라산'),before=source.map(r=>r.id);
 for(const distance of ['under5','5to10','10plus']){
  const results=filteredNationalRoutes('한라산',{distance,sort:'short'});
  assert.ok(results.every(r=>distance==='under5'?r.km<5:distance==='5to10'?r.km>=5&&r.km<10:r.km>=10));
  assert.deepEqual(results.map(r=>r.km),results.map(r=>r.km).toSorted((a,b)=>a-b));
 }
 assert.equal(['under5','5to10','10plus'].flatMap(distance=>filteredNationalRoutes('한라산',{distance})).length,source.length);
 assert.deepEqual(filteredNationalRoutes('한라산',{scope:'favorites',favorites:[source[1].id,'다른 산']}),[source[1]]);
 assert.equal(filteredNationalRoutes('한라산',{query:'없는경유지검사'}).length,0);
 assert.ok(filteredNationalRoutes('한라산',{query:' 경로 ２ '}).some(r=>r.id===source[1].id));
 assert.deepEqual(nationalRoutesFor('한라산').map(r=>r.id),before);
});

test('검색 결과는 경로 번호와 선택을 유지하고 결과 밖의 이전 선택을 명확히 알린다',()=>{
 const routes=nationalRoutesFor('한라산');
 const html=nationalRouteCards('한라산',routes[0].id,{scope:'favorites',favorites:[routes[1].id],compared:[routes[1].id]});
 assert.ok(html.includes('경로 2'));assert.ok(html.includes('✓ 비교에 담음'));
 assert.ok(html.includes('아래 미리보기는 이전에 선택한 경로'));
 assert.ok(!html.includes('data-id="'+routes[0].id+'"'));
 const empty=nationalRouteCards('한라산',routes[0].id,{query:'<script>'});
 assert.ok(empty.includes('조건에 맞는 경로가 없어요'));assert.ok(!empty.includes('<script>'));
 // ID는 자료에 따라 다를 수 있으므로 실제 ID로도 점검합니다.
 const mountain=nationalMountains.find(m=>m.name==='한라산');
 const page=nationalMountainPage(mountain.id);
 assert.ok(page.includes('aria-label="산 상세 바로가기"'));assert.ok(page.includes('id="national-reference-section"'));
});
import {nationalMountainPage,nationalMountains} from '../web/js/discovery.js';

test('공식 GPX 가져오기는 잘못된 좌표·외부 엔티티를 거부하고 분리된 구간을 보존한다',()=>{
 const point=(lat,lon)=>`<trkpt lat="${lat}" lon="${lon}"></trkpt>`;
 const xml=`<gpx><trk><name>테스트</name><trkseg>${point(37,127)}${point(37.001,127)}</trkseg><trkseg>${point(38,128)}${point(38.001,128)}</trkseg></trk></gpx>`;
 const route=parseOfficialGPX(xml);assert.equal(route.segments.length,2);assert.ok(route.km<0.3);assert.ok(route.maxStepMeters<120);
 assert.throws(()=>parseOfficialGPX(xml.replace('37.001','bad')),/범위 밖/);
 assert.throws(()=>parseOfficialGPX('<!DOCTYPE gpx>'+xml),/지원하지/);
 assert.throws(()=>parseOfficialGPX('<gpx><wpt lat="37" lon="127"/></gpx>'),/선형 경로 없음/);
 const sampled=previewSegments([Array.from({length:1300},(_,i)=>({lat:37+i/100000,lng:127}))])[0];
 assert.ok(sampled.length<=301);assert.deepEqual(sampled[0],[37,127]);assert.deepEqual(sampled.at(-1),[37+1299/100000,127]);
});

test('거리 정렬은 원본 순서·선택·경로 번호를 유지하고 다른 산 경로는 비교에서 차단한다',()=>{
 const source=nationalRoutesFor('한라산'),before=source.map(r=>r.id);
 const short=sortedNationalRoutes('한라산','short'),long=sortedNationalRoutes('한라산','long');
 assert.deepEqual(short.map(r=>r.km),[...source.map(r=>r.km)].sort((a,b)=>a-b));
 assert.deepEqual(long.map(r=>r.km),[...source.map(r=>r.km)].sort((a,b)=>b-a));
 assert.deepEqual(nationalRoutesFor('한라산').map(r=>r.id),before);
 const html=nationalRoutesPanel('한라산',source[1].id,{sort:'short'});
 assert.ok(html.includes(`value="${source[1].id}" selected>경로 2`));
 assert.ok(nationalRoutesPanel('한라산','',{sort:'short'}).includes(`value="${source[0].id}" selected>경로 1`));
 let ids=[];for(const r of source.slice(0,3))ids=toggleNationalRouteComparison('한라산',ids,r.id);
 assert.throws(()=>toggleNationalRouteComparison('한라산',ids,source[3].id),/최대 3개/);
 assert.throws(()=>toggleNationalRouteComparison('한라산',ids,nationalRoutesFor('설악산')[0].id),/이 산의/);
 assert.equal(toggleNationalRouteComparison('한라산',ids,source[0].id).length,2);
 const panel=nationalRoutesPanel('한라산',source[1].id,{compared:ids});
 assert.ok(panel.includes('좌표 경로 3개 비교'));assert.ok(panel.includes('원본 시작점 지도'));assert.ok(!panel.includes('data-action="start"'));
});

test('비교 개략도는 공통 축척을 사용하고 외부 지도 링크는 유효한 공개 좌표만 포함한다',()=>{
 const a={mountainName:'검사',segments:[[[37,127],[37.01,127.01]]]};
 const b={mountainName:'검사',segments:[[[37,127],[37.1,127.1]]]};
 const svg=nationalRoutePreview(a,[a,b]);
 const lines=[...svg.matchAll(/<polyline points="([^"]+)"/g)].map(m=>m[1].split(' '));
 assert.equal(lines[0][0],lines[1][0]);assert.notEqual(lines[0][1],lines[1][1]);assert.ok(svg.includes('동일 축척 비교'));
 const url=new URL(routePointMapURL({lat:33.361,lng:126.536}));assert.equal(url.hostname,'www.openstreetmap.org');assert.equal(url.searchParams.get('mlat'),'33.361000');assert.equal(url.searchParams.get('mlon'),'126.536000');
 assert.equal(routePointMapURL({lat:NaN,lng:127}),'');assert.equal(routePointMapURL({lat:0,lng:0}),'');
});

test('597개 경로는 99개 산에 대응하고 중복 ID·과도한 좌표 간격을 포함하지 않는다',async()=>{
 const routes=nationalRouteDataset.routes;assert.equal(routes.length,597);assert.equal(new Set(routes.map(r=>r.id)).size,597);
 const report=JSON.parse(await fs.readFile(new URL('../docs/national-route-validation.json',import.meta.url),'utf8'));
 assert.equal(report.files,607);assert.equal(report.accepted+report.rejected.length,607);assert.equal(report.mountainsWithRoutes,99);
 assert.equal(report.mountainsWithThreeOrMore,71);
 for(const route of routes){assert.equal(route.status,'preview-only');assert.equal(route.fieldVerified,false);assert.ok(route.maxStepMeters<=300);assert.ok(route.km>0);assert.ok(route.sourceSha256.match(/^[a-f0-9]{64}$/));assert.ok(nationalMountains.some(m=>m.name===route.mountainName));}
 for(const name of ['백운산(광양)','백운산(정선)','백운산(포천)'])assert.ok(nationalRoutesFor(name).every(r=>r.mountainName===name));
});

test('전국 상세는 경로 선택과 개략도를 제공하되 GPS 시작 버튼이나 참고 코스 자동 연결을 만들지 않는다',()=>{
 const routes=nationalRoutesFor('한라산');assert.equal(routes.length,5);
 const panel=nationalRoutesPanel('한라산',routes[1].id);assert.ok(panel.includes(`value="${routes[1].id}" selected`));assert.ok(panel.includes('배경 지도 없음'));assert.ok(panel.includes('2022-01-12'));assert.ok(panel.includes('아래 참고 코스와 자동 대응하지 않습니다'));
 const m=nationalMountains.find(m=>m.name==='한라산');const page=nationalMountainPage(m.id,[],routes[1].id);
 assert.ok(page.includes('national-route-select'));assert.ok(!page.includes('data-action="start"'));assert.ok(nationalRoutesPanel('두타산').includes('검토 중'));
 assert.ok(nationalRoutePreview({...routes[0],mountainName:'<script>'}).includes('&lt;script&gt;'));
});
