import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCourseMemory,courseMemoryFor,toggleCourseFavorite,rememberCourse} from '../web/js/course-memory.js';
import {visibleCourses} from '../web/js/course-options.js';
import {normalizeState} from '../web/js/store.js';

test('최근 본 코스는 중복을 합치고 잘못된 값·미래 시각·없는 코스를 제외한다',()=>{
 const now=Date.now();const memory=normalizeCourseMemory({favorites:['bukhan-baegundae','bad','bukhan-baegundae'],recent:[{id:'bukhan-baegundae',viewedAt:now-5},{id:'bukhan-baegundae',viewedAt:now},{id:'bukhan-bogungmun',viewedAt:now+172800000},{id:'bad',viewedAt:now}]});
 assert.deepEqual(memory.favorites,['bukhan-baegundae']);assert.deepEqual(memory.recent,[{id:'bukhan-baegundae',viewedAt:now}]);
 const next=rememberCourse(memory,'bukhan-fortress',now+1);
 assert.equal(next.recent[0].id,'bukhan-fortress');assert.equal(memory.recent.length,1);
 assert.deepEqual(toggleCourseFavorite(memory,'bukhan-baegundae').favorites,[]);
 assert.throws(()=>toggleCourseFavorite(memory,'bad'));
});

test('코스 관심 목록은 계정·비회원 영역을 구분하고 기존 기록과 산 즐겨찾기를 보존한다',()=>{
 const record={id:'old',mountainId:'achasan',km:1,minutes:20,points:[]};
 const state=normalizeState({user:{id:'user-a',name:'예시'},records:[record],favorites:['achasan'],coursePersonal:{'user-a':{favorites:['bukhan-baegundae']},'user-b':{favorites:['bukhan-fortress']},guest:{favorites:['bukhan-bogungmun']}}});
 assert.deepEqual(courseMemoryFor(state).favorites,['bukhan-baegundae']);
 assert.deepEqual(courseMemoryFor({...state,user:{id:'user-b'}}).favorites,['bukhan-fortress']);
 assert.deepEqual(courseMemoryFor({...state,user:null}).favorites,['bukhan-bogungmun']);
 assert.deepEqual(state.records,[record]);assert.deepEqual(state.favorites,['achasan']);
});

test('관심 코스 정렬과 즐겨찾기 필터는 거리 수치와 원래 코스 순서를 바꾸지 않는다',()=>{
 const original=visibleCourses().map(c=>c.id);const preferences={favorites:['bukhan-bogungmun'],recent:[{id:'bukhan-fortress',viewedAt:Date.now()}]};
 assert.equal(visibleCourses('all','personal',preferences)[0].id,'bukhan-bogungmun');
 assert.deepEqual(visibleCourses('favorites','default',preferences).map(c=>c.id),['bukhan-bogungmun']);
 assert.deepEqual(visibleCourses('favorites').map(c=>c.id),[]);
 assert.deepEqual(visibleCourses().map(c=>c.id),original);
 assert.equal(visibleCourses('all','personal',preferences)[0].km,2.4);
});
