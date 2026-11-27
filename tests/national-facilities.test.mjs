import test from 'node:test';
import assert from 'node:assert/strict';
import {nationalFacilityDataset as data} from '../web/js/national-facilities-data.js';
import {nationalNearbyFacilities,nationalFacilitiesPanel} from '../web/js/national-facilities.js';
import {nationalRoutesFor} from '../web/js/national-routes.js';
test('전국 시설 자료는 99개 산에 수집 범위를 표시하며 유효한 공개 좌표와 고정 출처를 제공한다',()=>{
 assert.equal(Object.keys(data.mountainIndex).length,99);assert.ok(data.features.length>0);assert.equal(new Set(data.features.map(f=>f.id)).size,data.features.length);
 for(const item of data.features){assert.ok(['restaurant','cafe','parking','toilets'].includes(item.kind));assert.ok(item.lat>=32&&item.lat<=40&&item.lng>=124&&item.lng<=132);assert.equal(item.sourceUrl,'https://www.openstreetmap.org/'+item.id);}
 for(const [name,index] of Object.entries(data.mountainIndex)){assert.ok(index.routeIds.length<=4);assert.ok(index.routeIds.every(id=>nationalRoutesFor(name).some(route=>route.id===id)));assert.ok(index.ids.every(id=>data.features.some(f=>f.id===id)));}
});
test('시설 검색은 선택 경로의 시작/끝과 직선 반경·분류를 적용하고 다른 산 번호를 사용하지 않는다',()=>{
 let found;
 for(const name of Object.keys(data.mountainIndex)){const result=nationalNearbyFacilities(name,null,{radius:1.5,limit:30});if(result.count){found={name,result};break;}}
 assert.ok(found);assert.ok(found.result.items.every((item,i,all)=>item.distanceKm<=1.5&&(i===0||item.distanceKm>=all[i-1].distanceKm)));
 for(const kind of ['restaurant','parking','toilets','cafe'])assert.ok(nationalNearbyFacilities(found.name,null,{kind,radius:.5}).items.every(item=>item.kind===kind&&item.distanceKm<=.5));
 const name=found.name,route=nationalRoutesFor(name)[0];const end=nationalNearbyFacilities(name,route.id,{origin:'end'});assert.deepEqual(end.reference,route.end);
 const unsupported=nationalRoutesFor(name).find(r=>!data.mountainIndex[name].routeIds.includes(r.id));if(unsupported)assert.equal(nationalNearbyFacilities(name,unsupported.id).queried,false);
 assert.equal(nationalNearbyFacilities('없는 산','missing').route,null);
});
test('시설 화면은 HTML을 이스케이프하고 실제 영업·접근 가능 여부를 보장하지 않는다',()=>{
 let name,item;
 for(const key of Object.keys(data.mountainIndex)){const result=nationalNearbyFacilities(key,null,{radius:1.5});if(result.items.length){name=key;item=data.features.find(f=>f.id===result.items[0].id);break;}}
 const before=item.name;item.name='<img src=x onerror=bad()>';
 try{const html=nationalFacilitiesPanel(name,null,{radius:1.5,open:true});assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img src=x'));assert.ok(html.includes('현재 영업'));assert.ok(html.includes('직선거리'));assert.ok(html.includes('실제 걷는 길'));assert.ok(!html.includes('data-action="start"'));assert.ok(html.includes('ODbL-1.0'));}finally{item.name=before;}
});
