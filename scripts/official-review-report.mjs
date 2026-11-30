import fs from 'node:fs/promises';
import {nationalMountains} from '../web/js/discovery.js';
import {officialReviewsFor,officialCourseReviews} from '../web/js/official-course-review.js';
import {nationalRoutesFor} from '../web/js/national-routes.js';
const mountains=nationalMountains.map(m=>({id:m.id,name:m.name,officialMetadataReviewed:officialReviewsFor(m.name).length,operatorCourseSources:officialReviewsFor(m.name).filter(r=>r.sourceKind==='operator').length,archiveReferenceSources:officialReviewsFor(m.name).filter(r=>r.sourceKind==='archive').length,conflicts:officialReviewsFor(m.name).filter(r=>r.conflict).length,publicGPXPreviews:nationalRoutesFor(m.name).length,geometryMatched:0,openingStatus:'unknown'}));
const report={checkedDateKST:'2026-11-30',scope:'운영기관 코스 안내의 구간·거리·시간을 대조. GPX 좌표와 현장·개방 상태는 미검증.',reviewedMountains:mountains.filter(m=>m.officialMetadataReviewed).length,reviewedCourses:officialCourseReviews.length,operatorCourseSources:officialCourseReviews.filter(r=>r.sourceKind==='operator').length,archiveReferenceSources:officialCourseReviews.filter(r=>r.sourceKind==='archive').length,conflicts:officialCourseReviews.filter(r=>r.conflict).length,gpxGuidanceEnabled:false,mountains};
await fs.writeFile(new URL('../docs/official-course-review-coverage.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({reviewedMountains:report.reviewedMountains,reviewedCourses:report.reviewedCourses,conflicts:report.conflicts,gpxGuidanceEnabled:false},null,2));
