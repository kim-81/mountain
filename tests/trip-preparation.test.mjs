import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTripPreparation,tripPreparationFor,updateTripPreparation,tripPreparationItems} from '../web/js/trip-preparation.js';

test('출발 준비는 계정과 산별로 분리하며 기존 입력을 변경하지 않는다',()=>{
 const state={user:{id:'example-a'},tripPreparation:{}};
 const next=updateTripPreparation(state,'national-hallasan','water',true,123);
 assert.deepEqual(state.tripPreparation,{});state.tripPreparation=next;
 assert.deepEqual(tripPreparationFor(state,'national-hallasan'),{checks:['water'],updatedAt:123});
 assert.deepEqual(tripPreparationFor({...state,user:{id:'example-b'}},'national-hallasan').checks,[]);
 assert.deepEqual(tripPreparationFor({...state,user:null},'national-hallasan').checks,[]);
 assert.deepEqual(tripPreparationFor(state,'national-seoraksan').checks,[]);
 state.tripPreparation=updateTripPreparation(state,'national-hallasan','water',true,124);
 assert.equal(tripPreparationFor(state,'national-hallasan').checks.length,1);
 state.tripPreparation=updateTripPreparation(state,'national-hallasan','water',false,125);
 assert.deepEqual(tripPreparationFor(state,'national-hallasan').checks,[]);
});

test('저장 데이터는 알려진 준비 항목만 보존하고 위치·임의 속성과 잘못된 구조를 버린다',()=>{
 const normalized=normalizeTripPreparation({guest:{'national-hallasan':{checks:['water','water','unknown',null],updatedAt:1,lat:37,phone:'example'},broken:null},broken:[]});
 assert.deepEqual(normalized,{guest:{'national-hallasan':{checks:['water'],updatedAt:1}}});
 assert.deepEqual(normalizeTripPreparation(null),{});
 assert.deepEqual(normalizeTripPreparation([]),{});
 const text=JSON.stringify(normalized);assert.ok(!text.includes('lat'));assert.ok(!text.includes('phone'));
 assert.throws(()=>updateTripPreparation({user:null},'bad id','water',true),/확인/);
 assert.throws(()=>updateTripPreparation({user:null},'valid-id','unknown',true),/확인/);
 assert.equal(tripPreparationItems.length,6);
});
