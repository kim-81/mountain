import test from 'node:test';
import assert from 'node:assert/strict';
import {officialCourseReviews,officialReviewsFor,officialCourseReviewPanel,toggleOfficialCourseComparison} from '../web/js/official-course-review.js';
test('공식 코스 대조는 출처·날짜·편도 구간을 보존하며 GPX나 개방 확인으로 승격하지 않는다',()=>{
 assert.equal(officialCourseReviews.length,22);
 assert.equal(new Set(officialCourseReviews.map(r=>r.id)).size,22);
 for(const route of officialCourseReviews){
  const url=new URL(route.source);assert.equal(url.protocol,'https:');assert.ok(['www.knps.or.kr','www.jeju.go.kr','archive.knps.or.kr'].includes(url.hostname));
  assert.match(route.checkedAt,/^2026-11-30$/);assert.ok(['편도','왕복','원문 구간'].includes(route.basis));assert.ok(route.km>0);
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

test('왕복·원문 구간과 아카이브 출처를 보존하고 다른 산의 코스를 비교에 섞지 않는다',()=>{
 const jiri=officialReviewsFor('지리산');assert.equal(jiri.length,4);assert.equal(jiri.find(r=>r.id==='official-jiri-kalbowi').basis,'왕복');assert.equal(jiri.find(r=>r.id==='official-jiri-kalbowi').km,10.8);
 assert.equal(officialReviewsFor('지리산(통영)').length,0);assert.equal(officialReviewsFor('소백산').filter(r=>r.sourceKind==='archive').length,4);assert.equal(officialReviewsFor('덕유산').length,3);assert.equal(officialReviewsFor('적상산').length,1);
 let ids=[];for(const route of jiri.slice(0,3))ids=toggleOfficialCourseComparison('지리산',ids,route.id);
 assert.throws(()=>toggleOfficialCourseComparison('지리산',ids,jiri[3].id),/최대 3개/);
 assert.throws(()=>toggleOfficialCourseComparison('지리산',ids,officialReviewsFor('덕유산')[0].id),/이 산/);
 const html=officialCourseReviewPanel('지리산',{compared:ids});assert.ok(html.includes('거리·시간의 기준이 서로 다릅니다'));assert.ok(html.includes('10.8 km'));assert.ok(html.includes('왕복'));assert.ok(!html.includes('5.4 km'));
 const archive=officialCourseReviewPanel('소백산');assert.ok(archive.includes('공단 아카이브 참고 · 현행 재대조 전'));assert.ok(!archive.includes('운영기관 안내 수치 대조</span>'));
});
