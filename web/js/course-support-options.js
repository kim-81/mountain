import {facilityById,nearbyFacilities,facilityKinds} from './facilities.js';
import {facilityDatabase} from './facility-database.js';
import {escapeHTML as e} from './core.js';
import {renderOfflineMap} from './offline-map.js';

// 출발점은 기존 공개지도 자료의 시설 ID로 연결합니다. 경로 좌표로 사용하지 않습니다.
const starts={
  'bukhan-baegundae':'node/11384850174',
  'bukhan-fortress':'node/368631027',
  'bukhan-daenammun':'node/368631027',
  'bukhan-bogungmun':'node/442881674'
};
export function courseStart(courseId){return facilityById(starts[courseId])||null;}
export function courseFacilities(courseId,{kind='all',radius=1}={}){
  const start=courseStart(courseId);if(!start)return null;
  const mountain={id:'bukhansan',lat:start.lat,lng:start.lng,facilityStart:start};
  return {...nearbyFacilities(mountain,{kind,radius,origin:'start'}),start};
}
export function courseSupportPanel(course,{kind='all',radius=1}={}){
  const result=courseFacilities(course.id,{kind,radius});
  if(!result)return '<section class="panel"><h2>출발점 정보를 확인 중입니다</h2></section>';
  const start=result.start;
  const mapURL=`https://map.naver.com/p/search/${encodeURIComponent(start.name)}`;
  const map=renderOfflineMap(null,[],null,{id:'course-area-'+course.id,mountainId:'bukhansan',center:start,facilities:result.items});
  const categories=['all','toilets','parking','restaurant','cafe','convenience','drinking_water','information'];
  return `<section class="panel course-arrival"><span class="eyebrow">BEFORE YOU GO</span><h2>출발점과 이동 준비</h2><h3>${e(start.name)}</h3><p>코스 출발 안내소의 공개지도 등록 위치입니다. 실제 입구·보행 접근 경로는 현장에서 확인하세요.</p><div class="button-row"><a class="outline" href="${mapURL}" target="_blank" rel="noopener">지도에서 교통편 확인 ↗</a><a class="small-link" href="${e(start.sourceUrl)}" target="_blank" rel="noopener">출발점 등록 원문 ↗</a></div><p>${e(course.access)}</p>${course.id==='bukhan-baegundae'?'<p>공식 안내는 우이동 버스 종점에서 코스 진입부까지 2km 넘는 접근 구간이 있다고 설명합니다. 편도 1.9km에 접근 이동이 모두 포함되는 것은 아닙니다.</p>':''}<p>귀가는 도착점 ${e(course.end)}에서 하산·이동을 추가로 계획하세요. 아래 목록은 정상·하산점 주변이 아닌 출발 안내소 주변입니다.</p><a class="small-link" href="${e(course.source)}" target="_blank" rel="noopener">공식 코스·접근 안내 ↗</a></section>
  <section class="panel course-nearby"><span class="eyebrow">AROUND THE START</span><h2>출발점 주변 시설·식당</h2><p>${e(start.name)} 기준 <b>직선거리</b>입니다. 영업·개방·음용 상태와 실제 보행 접근은 미확인입니다. 맛집 순위나 광고 추천이 아닙니다.</p><label class="course-radius">표시 반경<select id="course-facility-radius">${[.5,1,3].map(r=>`<option value="${r}" ${r===Number(radius)?'selected':''}>${r}km 이내</option>`).join('')}</select></label><div class="filter-row">${categories.map(k=>`<button class="chip ${kind===k?'selected':''}" data-action="course-facility-filter" data-kind="${k}" aria-pressed="${kind===k}">${facilityKinds[k]}</button>`).join('')}</div><p class="muted">경로선 없이 주변 배경지도와 시설 위치만 표시합니다.</p>${map}<p class="muted">수집 범위 내 ${result.count}곳 중 가까운 ${result.items.length}곳 · 지도 자료 기준 ${e(facilityDatabase.sourceBaseAt.slice(0,10))}</p><div class="facility-list">${result.items.map((item,index)=>`<article class="facility-item"><div><span class="data-badge">${index+1} · ${e(facilityKinds[item.kind])}</span><h4>${e(item.name||facilityKinds[item.kind]+' (이름 미등록)')}</h4><p>직선 약 ${item.distanceKm<1?Math.round(item.distanceKm*1000)+'m':item.distanceKm.toFixed(1)+'km'}${item.approximate?' · 영역 대표 좌표':''}</p>${item.openingHours?`<p>등록 운영 시간 ${e(item.openingHours)} · 현재 영업 미확인</p>`:''}</div><div class="facility-links"><button class="small-link" data-action="course-facility-focus" data-id="${e(item.id)}">지도에 표시</button><a class="small-link" href="${e(item.sourceUrl)}" target="_blank" rel="noopener">등록 원문 ↗</a><a class="small-link" href="https://map.naver.com/p/search/${encodeURIComponent(item.name||start.name+' '+facilityKinds[item.kind])}" target="_blank" rel="noopener">지도 검색 ↗</a></div></article>`).join('')||'<div class="empty"><p>수집한 자료에 해당 조건의 시설이 없습니다. 반경이나 분류를 바꿔 확인하세요. 시설이 실제로 없다는 의미는 아닙니다.</p></div>'}</div><p class="muted"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL-1.0</a></p></section>`;
}
