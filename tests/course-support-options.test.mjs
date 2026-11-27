import test from 'node:test';
import assert from 'node:assert/strict';
import {courseStart,courseFacilities,courseSupportPanel} from '../web/js/course-support-options.js';
import {bukhansanCourses,navigationRouteFor} from '../web/js/course-options.js';
import {facilityById,facilityReference} from '../web/js/facilities.js';

test('코스별 시설 기준점은 실제 등록 안내소를 사용하며 GPS 경로로 변환하지 않는다',()=>{
  const expected=['node/11384850174','node/368631027','node/368631027','node/442881674'];
  bukhansanCourses.forEach((course,index)=>{
    assert.equal(courseStart(course.id),facilityById(expected[index]));
    const result=courseFacilities(course.id,{kind:'toilets',radius:1});
    assert.equal(result.reference.lat,result.start.lat);
    assert.equal(result.reference.lng,result.start.lng);
    assert.ok(result.items.length>0);
    assert.ok(result.items.every(item=>item.kind==='toilets'&&item.distanceKm<=1));
    assert.equal(navigationRouteFor('bukhansan',{bukhansan:course.id},{segments:[]}),null);
  });
  assert.equal(courseFacilities('not-a-course'),null);
  assert.equal(courseStart('not-a-course'),null);
});

test('코스 출발점별 식당 검색과 반경은 구분되고 없는 시설은 만들어내지 않는다',()=>{
  const ui=courseFacilities('bukhan-baegundae',{kind:'restaurant',radius:1});
  const fortress=courseFacilities('bukhan-fortress',{kind:'restaurant',radius:1});
  assert.notEqual(ui.start.lng,fortress.start.lng);
  assert.ok(ui.items.every(item=>item.kind==='restaurant'&&item.distanceKm<=1));
  assert.ok(fortress.items.every(item=>item.kind==='restaurant'&&item.distanceKm<=1));
  assert.ok(ui.count<fortress.count);
  assert.equal(courseFacilities('bukhan-fortress',{kind:'unknown'}).count,0);
  const mountain={lat:37,lng:127,facilityStart:{lat:999,lng:127}};
  assert.equal(facilityReference(mountain,'start',null).lat,37);
});

test('시설 안내는 출발점·직선거리·과거 자료·광고 미추천·접근 시간 구분을 표시한다',()=>{
  const html=courseSupportPanel(bukhansanCourses[0],{kind:'restaurant',radius:1});
  for(const text of ['직선거리','영업·개방','맛집 순위나 광고 추천이 아닙니다','ODbL-1.0','출발 안내소','2km','2026-11-05'])assert.ok(html.includes(text),text);
  assert.ok(html.includes('map.naver.com/p/search/'));
  assert.ok(html.includes('course-area-bukhan-baegundae'));
});
