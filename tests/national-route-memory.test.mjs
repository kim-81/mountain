import test from 'node:test';
import assert from 'node:assert/strict';
import {nationalRouteDataset} from '../web/js/national-routes-data.js';
import {normalizeNationalRouteMemory,nationalRouteMemoryFor,toggleNationalRouteFavorite,savedNationalRoutesPanel,routeMountainId} from '../web/js/national-route-memory.js';
import {normalizeState} from '../web/js/store.js';
const [a,b]=nationalRouteDataset.routes;

test('전국 경로 즐겨찾기는 알려진 ID만 저장하며 입력 목록을 바꾸지 않는다',()=>{
 const original={favorites:[a.id,'missing',a.id]};const normalized=normalizeNationalRouteMemory(original);
 assert.deepEqual(normalized.favorites,[a.id]);const added=toggleNationalRouteFavorite(normalized,b.id);
 assert.deepEqual(added.favorites,[b.id,a.id]);assert.deepEqual(normalized.favorites,[a.id]);assert.deepEqual(original.favorites,[a.id,'missing',a.id]);
 assert.deepEqual(toggleNationalRouteFavorite(added,a.id).favorites,[b.id]);assert.throws(()=>toggleNationalRouteFavorite(added,'unknown'));
 assert.deepEqual(normalizeNationalRouteMemory(null),{favorites:[]});
});
test('전국 경로는 계정과 비회원을 분리하며 기존 기록·북한산 선택과 즐겨찾기를 보존한다',()=>{
 const record={id:'old',mountainId:'achasan',km:1,minutes:10,points:[]};
 const state=normalizeState({user:{id:'user-a',name:'예시'},records:[record],favorites:['achasan'],courseSelections:{bukhansan:'bukhan-baegundae'},coursePersonal:{'user-a':{favorites:['bukhan-baegundae']}},nationalRoutePersonal:{'user-a':{favorites:[a.id]},'user-b':{favorites:[b.id]},guest:{favorites:[a.id,b.id]},'invalid/key':{favorites:[a.id]}}});
 assert.deepEqual(nationalRouteMemoryFor(state).favorites,[a.id]);assert.deepEqual(nationalRouteMemoryFor({...state,user:{id:'user-b'}}).favorites,[b.id]);assert.deepEqual(nationalRouteMemoryFor({...state,user:null}).favorites,[a.id,b.id]);
 assert.deepEqual(state.records,[record]);assert.deepEqual(state.favorites,['achasan']);assert.equal(state.courseSelections.bukhansan,'bukhan-baegundae');assert.deepEqual(state.coursePersonal['user-a'].favorites,['bukhan-baegundae']);assert.equal(state.nationalRoutePersonal['invalid/key'],undefined);
 const restored=normalizeState(JSON.parse(JSON.stringify(state)));assert.deepEqual(nationalRouteMemoryFor(restored).favorites,[a.id]);
});
test('저장 목록은 같은 경로 ID를 열고 북한산·관악산의 기존 산 ID에 맞춰 연결한다',()=>{
 const bukhan=nationalRouteDataset.routes.find(r=>r.mountainName==='북한산');assert.equal(routeMountainId(bukhan),'bukhansan');assert.equal(routeMountainId(nationalRouteDataset.routes.find(r=>r.mountainName==='관악산')),'gwanaksan');
 const html=savedNationalRoutesPanel({favorites:[a.id,b.id],accountLabel:'member'},1);
 assert.ok(html.includes('현재 계정'));assert.ok(html.includes(`data-action="open-national-route" data-id="${a.id}"`));assert.ok(html.includes('저장한 경로 더 보기'));assert.ok(!html.includes('data-action="start"'));
 assert.ok(savedNationalRoutesPanel({favorites:[]}).includes('비회원'));assert.ok(savedNationalRoutesPanel({favorites:[]}).includes('다른 기기로 동기화되지 않습니다'));
});
