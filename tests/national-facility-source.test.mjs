import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPublicFacility} from '../scripts/import-national-facilities.mjs';
import {nationalFacilityPlan} from '../scripts/fetch-national-facilities.mjs';
test('시설 자료는 공개 접근·유효 좌표·지원 분류만 선별하고 원문 주소를 고정한다',()=>{
 const sample={type:'node',id:123,lat:37.5,lon:127,tags:{amenity:'restaurant',name:'예시 식당',opening_hours:'09:00-18:00',website:'javascript:alert(1)'}};
 const item=cleanPublicFacility(sample);assert.equal(item.name,'예시 식당');assert.equal(item.sourceUrl,'https://www.openstreetmap.org/node/123');assert.equal(item.website,undefined);
 assert.equal(cleanPublicFacility(null),null);assert.equal(cleanPublicFacility({...sample,tags:{...sample.tags,access:'private'}}),null);
 assert.equal(cleanPublicFacility({...sample,tags:{...sample.tags,disused:'yes'}}),null);
 assert.equal(cleanPublicFacility({...sample,tags:{...sample.tags,opening_hours:'closed'}}),null);
 assert.equal(cleanPublicFacility({...sample,lat:91}),null);assert.equal(cleanPublicFacility({...sample,id:-1}),null);assert.equal(cleanPublicFacility({...sample,tags:{amenity:'restaurant'}}),null);
 assert.equal(cleanPublicFacility({...sample,tags:{amenity:'toilets'}}).kind,'toilets');
 assert.equal(cleanPublicFacility({type:'way',id:55,center:{lat:37.5,lon:127},tags:{amenity:'parking'}}).approximate,true);
});
test('시설 수집은 99개 산에서 최대 4개 GPX의 원본 시작·끝을 사용하며 사용자 GPS를 요구하지 않는다',()=>{
 const plan=nationalFacilityPlan();assert.equal(plan.length,99);assert.equal(new Set(plan.map(m=>m.name)).size,99);
 for(const mountain of plan){assert.ok(mountain.routeIds.length<=4);assert.ok(mountain.routeIds.length>0);assert.ok(mountain.anchors.length<=8);assert.ok(mountain.anchors.every(p=>p.lat>=32&&p.lat<=40&&p.lng>=124&&p.lng<=132));}
});
