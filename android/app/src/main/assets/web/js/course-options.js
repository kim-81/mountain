import {courseSupportPanel} from './course-support-options.js';
import {escapeHTML as e,formatTime} from './core.js';

// 공식 안내 수치와 지도 경로의 준비 상태를 별도로 관리합니다.
import {bukhansanCourses as courseData} from './course-data.js';
export const bukhansanCourses=courseData;

export function selectedCourseFor(mountainId,selections={}) {
  return bukhansanCourses.find(c=>c.mountainId===mountainId&&c.id===selections[mountainId]) || null;
}
export function navigationRouteFor(mountainId,selections,legacyRoute) {
  // 산에 저장된 기존 둘레길·사용자 GPX를 다른 코스의 경로로 재사용하지 않습니다.
  return selectedCourseFor(mountainId,selections) ? null : legacyRoute;
}
export function visibleCourses(type='all',sort='default',preferences={}) {
  const list=bukhansanCourses.filter(c=>type==='favorites'?(preferences.favorites||[]).includes(c.id):type==='all'||c.type===type);
  if(sort==='personal'){const score=c=>((preferences.favorites||[]).includes(c.id)?10:0)+Math.max(0,4-(preferences.recent||[]).findIndex(item=>item.id===c.id))*((preferences.recent||[]).some(item=>item.id===c.id)?1:0);list.sort((a,b)=>score(b)-score(a));}
  if(sort==='distance')list.sort((a,b)=>a.km-b.km);
  if(sort==='duration')list.sort((a,b)=>a.minutes-b.minutes);
  return list;
}
export function toggleCompared(ids,id) {
  if(!bukhansanCourses.some(c=>c.id===id))throw Error('비교할 코스를 찾지 못했어요.');
  const valid=[...new Set(ids)].filter(id=>bukhansanCourses.some(c=>c.id===id));
  if(valid.includes(id))return valid.filter(value=>value!==id);
  if(valid.length===3)throw Error('한 번에 최대 3개 코스를 비교할 수 있어요.');
  return [...valid,id];
}
const routeBadge='<span class="course-status">GPS 경로 준비 중</span>';
const official = c => `<a class="source-link" href="${e(c.source)}" target="_blank" rel="noopener">국립공원공단 공식 안내 ↗</a>`;
export function courseListPage({type='all',sort='default',compared=[],selectedId='',favorites=[],recent=[]}={}) {
  return `<div class="course-browser"><a class="small-link" href="#home">← 산 둘러보기</a><section class="course-hero"><span class="eyebrow">BUKHANSAN · 서울 / 경기</span><h1>북한산, 나에게 맞는 길</h1><p>정상을 향하는 길부터 성곽을 만나는 길까지.<br>거리와 시간을 비교하고 나의 코스를 골라보세요.</p><small>배경은 산 풍경 일러스트입니다.</small></section><div class="section-heading"><div><span class="eyebrow">FIND YOUR TRAIL</span><h2>비교할 코스 ${visibleCourses(type,sort,{favorites,recent}).length}개</h2></div><label class="course-sort">정렬<select id="course-sort"><option value="default" ${sort==='default'?'selected':''}>기본 순서</option><option value="distance" ${sort==='distance'?'selected':''}>거리 짧은 순</option><option value="duration" ${sort==='duration'?'selected':''}>시간 짧은 순</option><option value="personal" ${sort==='personal'?'selected':''}>내 관심 코스 순</option></select></label></div><div class="filter-row">${[['all','전체'],['summit','정상 등정'],['fortress','계곡·성곽'],['favorites','즐겨찾기']].map(([id,label])=>`<button class="chip ${type===id?'selected':''}" data-action="course-filter" data-filter="${id}" aria-pressed="${type===id}">${label}</button>`).join('')}</div><p class="course-basis">코스 2~3개를 담아 비교하세요. 거리·시간은 모두 공식 안내의 <b>편도 기준</b>입니다. 접근·휴식·하산 시간은 별도로 고려하세요.</p><div class="course-option-grid">${visibleCourses(type,sort).map(c=>`<article class="course-option ${selectedId===c.id?'is-chosen':''}"><div class="course-option-top"><span class="tag">${c.typeLabel}</span>${selectedId===c.id?'<span class="chosen-label">선택한 코스</span>':''}</div><button class="course-favorite-button" data-action="course-favorite" data-id="${c.id}" aria-pressed="${favorites.includes(c.id)}" aria-label="${c.name} 즐겨찾기">${favorites.includes(c.id)?'♥ 즐겨찾기':'♡ 즐겨찾기'}</button><h3><a href="#course/${c.id}">${c.name} ↗</a></h3><div class="course-metrics"><b>${c.km}<small> km</small></b><b>${formatTime(c.minutes)}</b><span>편도</span></div><p class="course-endpoints">${c.start}<br><span>↓</span> ${c.end}</p><p>${c.difficulty}</p>${routeBadge}<div class="course-option-actions"><button class="outline" data-action="compare-toggle" data-id="${c.id}" aria-pressed="${compared.includes(c.id)}">${compared.includes(c.id)?'✓ 비교에 담음':'+ 비교에 담기'}</button><a class="small-link" href="#course/${c.id}">코스 살펴보기 →</a></div></article>`).join('')||'<div class="panel empty"><p>아직 즐겨찾는 코스가 없어요. 코스의 하트를 눌러 담아보세요.</p></div>'}</div><div class="course-legacy panel"><h3>기존에 이용하던 둘레길을 찾으시나요?</h3><p>서울둘레길 18코스 · 북한산 종로는 위 정상·성곽 코스와 다른 경로입니다. 기존 기록과 저장 경로는 유지됩니다.</p><button class="outline" data-action="legacy-course" data-id="bukhansan">기존 둘레길 정보 보기</button></div><div class="course-compare-bar ${compared.length?'':'is-empty'}"><div><b>비교할 코스 ${compared.length}/3</b><small>2~3개를 담아 비교하세요.</small></div><button class="primary" data-action="compare-open" ${compared.length<2?'disabled':''}>${compared.length}개 코스 비교 →</button></div></div>`;
}
export function courseComparePage(ids=[]) {
  const courses=[...new Set(ids)].map(id=>bukhansanCourses.find(c=>c.id===id)).filter(Boolean).slice(0,3);
  if(courses.length<2)return '<section class="panel empty"><h1>비교할 코스를 골라주세요</h1><p>2~3개 코스를 담으면 같은 기준으로 비교할 수 있어요.</p><a class="primary" href="#courses">코스 목록으로</a></section>';
  const rows=[['산행 유형',c=>c.typeLabel],['편도 거리',c=>`${c.km} km`],['편도 예상 시간',c=>formatTime(c.minutes)],['구간 난이도',c=>c.difficulty],['출발',c=>c.start],['도착',c=>c.end],['주요 경유지',c=>c.waypoints.join(' → ')],['접근·귀가',c=>c.access],['주의할 점',c=>c.notes],['경로 준비',c=>c.pending]];
  return `<section class="course-browser"><a class="small-link" href="#courses">← 코스 목록</a><div class="page-heading"><div><span class="eyebrow">CHOOSE YOUR PACE</span><h1>북한산 코스 비교</h1><p>거리뿐 아니라 오르막과 귀가 방법까지 살펴보세요.</p></div></div><p class="course-basis">모두 편도 안내입니다. 표가 넓으면 좌우로 밀어 비교하세요.</p><div class="course-table-scroll" role="region" aria-label="북한산 코스 비교표" tabindex="0"><table class="course-comparison"><caption>북한산 ${courses.length}개 코스 · 공식 안내 확인 2026.11.25</caption><thead><tr><th scope="col">비교 항목</th>${courses.map(c=>`<th scope="col"><a href="#course/${c.id}">${c.name}</a><button class="small-link" data-action="compare-toggle" data-id="${c.id}" aria-label="${c.name} 비교에서 제외">제외 ×</button></th>`).join('')}</tr></thead><tbody>${rows.map(([label,value])=>`<tr><th scope="row">${label}</th>${courses.map(c=>`<td>${e(value(c))}</td>`).join('')}</tr>`).join('')}<tr><th scope="row">선택</th>${courses.map(c=>`<td><button class="primary" data-action="choose-course" data-id="${c.id}">${c.name} 선택</button></td>`).join('')}</tr></tbody></table></div><p class="course-basis">경로 검증이 끝나기 전까지 GPS 안내는 시작할 수 없습니다. 코스 선택은 준비 화면에 반영됩니다.</p><div class="course-sources">${courses.map(c=>`<div><b>${c.name}</b>${official(c)}</div>`).join('')}</div></section>`;
}
export function courseInfoPage(id,selectedId='',supportOptions={},favorites=[]) {
  const c=bukhansanCourses.find(c=>c.id===id);
  if(!c)return '<section class="panel empty"><h1>코스를 찾지 못했어요</h1><a href="#courses">코스 목록으로 돌아가기</a></section>';
  return `<section class="course-browser course-info"><a class="small-link" href="#courses">← 북한산 코스 목록</a><div class="course-hero compact"><span class="eyebrow">${c.typeLabel} / 북한산</span><h1>${c.name}</h1><p>${c.start} → ${c.end}</p></div><div class="course-info-summary"><div><span>편도 거리</span><b>${c.km} km</b></div><div><span>편도 예상 시간</span><b>${formatTime(c.minutes)}</b></div><div><span>구간 난이도</span><b>${c.difficulty}</b></div></div><p class="course-basis">접근·휴식·하산은 포함하지 않은 공식 편도 안내입니다.</p><div class="panel course-preparing">${routeBadge}<h2>코스 정보를 먼저 확인하세요</h2><p>${c.pending} 검토 중인 선을 실제 경로처럼 표시하지 않으며 GPS 안내도 시작하지 않습니다.</p></div><div class="course-info-grid"><section class="panel"><h2>주요 경유지</h2><ol>${[c.start,...c.waypoints].map(label=>`<li>${label}</li>`).join('')}</ol></section><section class="panel"><h2>산행 전 확인</h2><p>${c.notes}</p><h3>이동·귀가</h3><p>${c.access}</p><p>아래에서 출발 안내소 주변 시설과 식당을 확인할 수 있어요. 하산점 주변 자료와는 구분합니다.</p></section></div>${courseSupportPanel(c,supportOptions)}${official(c)}<p class="muted">공식 안내 확인 ${c.checkedAt} · 오늘의 개방 여부를 뜻하지 않습니다.</p><div class="course-detail-footer"><button class="outline" data-action="course-favorite" data-id="${c.id}" aria-pressed="${favorites.includes(c.id)}">${favorites.includes(c.id)?'♥ 코스 즐겨찾기 해제':'♡ 코스 즐겨찾기'}</button><button class="outline" data-action="plan" data-id="${c.mountainId}" data-course-id="${c.id}">이 코스로 일정 만들기</button><button class="primary" data-action="choose-course" data-id="${c.id}">${selectedId===c.id?'선택한 코스로 준비 화면 보기':'이 코스 선택'}</button><button class="outline" data-action="compare-toggle" data-id="${c.id}">비교에 담기 / 빼기</button></div></section>`;
}
