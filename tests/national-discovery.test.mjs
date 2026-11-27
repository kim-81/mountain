import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {nationalDataset} from '../web/js/national-data.js';
import {discoveryMountains,nationalMountains,nationalMountain,matchesDiscovery,nationalMountainPage} from '../web/js/discovery.js';
import {catalogMountains} from '../web/js/catalog.js';
import {parseCSV,plainText,extractCourses,convertRows} from '../scripts/import-national-mountains.mjs';

test('전국 공식 자료 100개와 기존 8곳을 중복 없이 106곳으로 합친다',()=>{
 assert.equal(nationalMountains.length,100);assert.equal(discoveryMountains.length,106);
 assert.equal(new Set(discoveryMountains.map(m=>m.id)).size,106);
 for(const name of ['북한산','관악산'])assert.equal(discoveryMountains.filter(m=>m.name===name).length,1);
 for(const old of catalogMountains){const current=discoveryMountains.find(m=>m.id===old.id);assert.equal(current.courseId,old.courseId);assert.equal(current.km,old.km);}
 assert.equal(nationalMountains.reduce((n,m)=>n+m.referenceCourses.length,0),320);
 for(const m of nationalMountains){assert.ok(m.lat>=32&&m.lat<=40&&m.lng>=124&&m.lng<=132);assert.ok(m.regions.length);assert.ok(m.referenceCourses.every(c=>c.status==='reference-only'));}
});

test('전국 이름·동명 산 소재지·행정구역 별칭으로 검색한다',()=>{
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'한라산'))[0].regions[0],'제주');
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'설악산','강원')).length,1);
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'설악산','제주')).length,0);
 assert.ok(discoveryMountains.some(m=>matchesDiscovery(m,'강원특별자치도')));
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'서울특별시')).length,9);
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'백운산')).length,3);
 assert.equal(discoveryMountains.filter(m=>matchesDiscovery(m,'한 라 산')).length,1);
});

test('참고 코스 화면은 오래된 설명과 GPS 미제공을 표시하고 비교에 거리·시간을 만들지 않는다',()=>{
 const hallasan=discoveryMountains.find(m=>m.name==='한라산');const m=nationalMountain(hallasan.id);
 const html=nationalMountainPage(hallasan.id,m.referenceCourses.slice(0,2).map(c=>c.id));
 for(const text of ['현행 코스','GPS 안내','미제공','2025-04-21','참고 코스 4개','현재 탐방 가능 여부 미확인'])assert.ok(html.includes(text),text);
 assert.ok(!html.includes('data-action="start"'));assert.ok(!html.includes('data-action="choose-course"'));
 assert.ok(html.includes('course-comparison'));assert.ok(nationalMountainPage('missing').includes('찾지 못했어요'));
});

test('CSV 따옴표·줄바꿈과 HTML 텍스트 변환을 처리하고 원본과 생성 자료가 일치한다',async()=>{
 assert.deepEqual(parseCSV('a,b\n"첫째,둘째","줄1\n줄2"'),[['a','b'],['첫째,둘째','줄1\n줄2']]);
 assert.equal(plainText('&lt;script&gt;evil()&lt;/script&gt;&lt;b&gt;산&lt;/b&gt;'),'산');
 assert.equal(extractCourses('<tr><td>A</td><td>출발 - 정상</td><td>약 3시간</td></tr>')[0].timeText,'약 3시간');
 const raw=await fs.readFile(new URL('../data-sources/national/forest100.csv',import.meta.url),'utf8');
 assert.equal(convertRows(parseCSV(raw.replace(/^\uFEFF/,''))).length,100);
 assert.deepEqual(JSON.parse(await fs.readFile(new URL('../web/national-data/mountains.json',import.meta.url),'utf8')),nationalDataset);
});
