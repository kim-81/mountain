import {bukhansanCourses} from './course-data.js';
const known=id=>bukhansanCourses.some(course=>course.id===id);

// 산행 이력이 아닌, 이 기기에서 살펴본 코스 목록입니다.
export function normalizeCourseMemory(input){
  const value=input&&typeof input==='object'?input:{};
  const favorites=Array.isArray(value.favorites)?[...new Set(value.favorites.filter(known))]:[];
  const recent=new Map();
  if(Array.isArray(value.recent))for(const item of value.recent){
    if(!item||!known(item.id)||!Number.isFinite(item.viewedAt)||item.viewedAt<=0||item.viewedAt>Date.now()+86400000)continue;
    if(!recent.has(item.id)||recent.get(item.id).viewedAt<item.viewedAt)recent.set(item.id,{id:item.id,viewedAt:item.viewedAt});
  }
  return {favorites,recent:[...recent.values()].sort((a,b)=>b.viewedAt-a.viewedAt).slice(0,20)};
}
export function courseMemoryFor(state){return normalizeCourseMemory(state.coursePersonal?.[state.user?.id||'guest']);}
export function toggleCourseFavorite(memory,id){
  if(!known(id))throw Error('코스를 찾지 못했어요.');
  const next=normalizeCourseMemory(memory);
  next.favorites=next.favorites.includes(id)?next.favorites.filter(value=>value!==id):[...next.favorites,id];
  return next;
}
export function rememberCourse(memory,id,viewedAt=Date.now()){
  if(!known(id))return normalizeCourseMemory(memory);
  const next=normalizeCourseMemory(memory);
  return normalizeCourseMemory({...next,recent:[...next.recent.filter(item=>item.id!==id),{id,viewedAt}]});
}
