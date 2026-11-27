import {bukhansanCourses} from './course-data.js';

// 서버와 앱이 같은 코스 ID·표시 정보를 사용합니다.
export function planCourseFields(input){
  if(input.courseId==null||input.courseId==='')return {};
  const course=bukhansanCourses.find(c=>c.id===input.courseId&&c.mountainId===input.mountainId);
  if(!course)throw Error('산과 코스의 연결을 확인해 주세요.');
  const {id,name,start,end,km,minutes,basis}=course;
  return {courseId:id,courseSnapshot:{name,start,end,km,minutes,basis}};
}
export function resolvePlanChoice(value,mountains){
  const course=bukhansanCourses.find(c=>c.id===value);
  if(course)return {mountainId:course.mountainId,...planCourseFields({mountainId:course.mountainId,courseId:course.id})};
  const mountain=mountains.find(m=>'legacy:'+m.id===value);
  if(!mountain)throw Error('일정의 코스를 선택해 주세요.');
  return {mountainId:mountain.id};
}
export function serverSupportsCoursePlan(backend,courseId){
  return Boolean(backend.available&&backend.user&&(!courseId||backend.features?.coursePlans===1));
}
