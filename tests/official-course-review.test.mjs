import test from 'node:test';
import assert from 'node:assert/strict';
import {officialCourseReviews,officialReviewsFor,officialCourseReviewPanel} from '../web/js/official-course-review.js';
test('공식 코스 대조는 출처·날짜·편도 구간을 보존하며 GPX나 개방 확인으로 승격하지 않는다',()=>{
 assert.equal(officialCourseReviews.length,10);
 assert.equal(new Set(officialCourseReviews.map(r=>r.id)).size,10);
 for(const route of officialCourseReviews){
  const url=new URL(route.source);assert.equal(url.protocol,'https:');assert.ok(['www.knps.or.kr','www.jeju.go.kr'].includes(url.hostname));
  assert.match(route.checkedAt,/^2026-11-30$/);assert.equal(route.basis,'편도');assert.ok(route.km>0);
  assert.equal(route.geometryMatched,false);assert.equal(route.fieldVerified,false);assert.equal(route.openingStatus,'unknown');
 }
});
test('공식 시간이 충돌하면 숫자 하나로 확정하지 않고 양쪽 설명과 출처를 표시한다',()=>{
 const conflict=officialCourseReviews.filter(r=>r.conflict);assert.equal(conflict.length,2);assert.ok(conflict.every(r=>r.minutes===null));
 const html=officialCourseReviewPanel('한라산');assert.ok(html.includes('4시간 30분'));assert.ok(html.includes('5시간'));
 assert.ok(html.includes('소요 시간 재확인 필요'));assert.ok(html.includes('공식 예약 확인'));
 assert.ok(!html.includes('data-action="start"'));assert.ok(html.includes('현재 개방 여부는 미확인'));
 assert.equal(officialReviewsFor('한라산').length,4);assert.equal(officialCourseReviewPanel('미등록예시산'),'');
});
