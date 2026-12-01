import {knpsParkFor} from './official-notices-data.js';
import {toggleOfficialCourseComparison,officialReviewsFor} from './official-course-review.js';
import {recordLibraryControls,recordLibraryResults} from './record-library.js';
import {tripPreparationItems,tripPreparationFor,updateTripPreparation} from './trip-preparation.js';
import {encryptRecordBackup,decryptRecordBackup,isEncryptedRecordBackup,encryptedBackupSupported,ENCRYPTED_BACKUP_MAX_BYTES} from './encrypted-backup.js';
import {recordDetailPanel} from './record-view.js';
import {nationalFacilitiesPanel} from './national-facilities.js';
import {recordingMountain,createLocationSession,enforceRecordingMode,completedRecord} from './recording-mode.js';
import {makeNationalRouteBackup,parseNationalRouteBackup,mergeNationalRouteBackup,NATIONAL_BACKUP_MAX_BYTES} from './national-route-backup.js';
import {nationalRouteById,routeMountainId,nationalRouteMemoryFor,toggleNationalRouteFavorite,savedNationalRoutesPanel} from './national-route-memory.js';
import {nationalRoutesFor,nationalRouteCards,toggleNationalRouteComparison} from './national-routes.js';
import {discoveryMountains as mountains,nationalMountain,nationalMountainPage,discoveryRegions,matchesDiscovery} from './discovery.js';
import {courseMemoryFor,toggleCourseFavorite,rememberCourse} from './course-memory.js';
import {resolvePlanChoice,serverSupportsCoursePlan} from './plan-course.js';
import {APP_VERSION} from './app-release.js';
import {bukhansanCourses,selectedCourseFor,navigationRouteFor,toggleCompared,courseListPage,courseComparePage,courseInfoPage} from './course-options.js';
import {reviewImageURL,serverDraftId,serverSupportsMountainReviews,reviewStorageFor} from './review-client.js';
import {prepareReviewPhotos} from './photo-files.js';
import {facilityPanel,facilityById} from './facilities.js';
import {courseSupport} from './course-support.js';
import {noticeState,loadNotices,noticesPanel} from './official-notices.js';
import {weatherState,loadWeather,weatherPanel} from './weather.js';
import {levelNames} from './data.js';
import {catalogMountains as courseMountains,sourceLabel,preparationItems} from './catalog.js';
import {backend,apiRequest,connectBackend} from './api.js';
import {serverOrigin} from './server-config.js';
import {sharedPlanIdFromLink} from './share-links.js';
import {appendFix,nextDeviation} from './navigation.js';
import {parseGPX,geoMap} from './route-map.js';
import {bundledRoute,mapDataSummary,changeMapView,focusMapFacility,startMapDrag,moveMapDrag,endMapDrag,keyMapView,mapInteractionActive} from './offline-map.js';
import {escapeHTML as e,distanceKm,recommend,encodePlan,decodePlan,formatTime,validFix,validSchedule} from './core.js';
import {state,persist,uid} from './store.js';
import {parseRecordBackup,mergeRecordBackup,makeRecordBackup,recordGPX} from './record-files.js';

// 1. 공통 상태와 작은 도우미. 산 데이터는 data.js, 계산은 core.js에서 수정합니다.
const $=s=>document.querySelector(s);
function saveCourseMemory(next){const key=state.user?.id||'guest';const before=state.coursePersonal[key];state.coursePersonal[key]=next;if(!save()){if(before)state.coursePersonal[key]=before;else delete state.coursePersonal[key];return false;}return true;}
function saveNationalRouteMemory(next){const key=state.user?.id||'guest';const before=state.nationalRoutePersonal[key];state.nationalRoutePersonal[key]=next;if(!save()){if(before)state.nationalRoutePersonal[key]=before;else delete state.nationalRoutePersonal[key];return false;}return true;}
function chosenCourse(id){return selectedCourseFor(id,state.courseSelections);}
function routeFor(id){return navigationRouteFor(id,state.courseSelections,state.routes[id]||bundledRoute(id));}
function routeKind(route){return route?.provenance==='openstreetmap'?'OSM 기본 경로':'사용자 GPX';}
function mapOptions(m,id){return {mountainId:m.id,center:{lat:m.lat,lng:m.lng},id};}
const icons={home:'⌂',map:'⌁',plans:'▦',my:'♧'};
const tabs=[['home','발견하기'],['map','등산 지도'],['plans','함께 가요'],['my','나의 산행']];
let current='home', selected=mountains[0], filter='all', query='', location=null, active=null, watch=null, timer=null, pending=null;
let detailId=null, detailTab='course', sharedPlanId=null;
let discoveryLimit=24,savedRouteLimit=12,recordingMode='guided';
let discoveryRegion='all',nationalId='',nationalCompared={},nationalRouteSelections={},nationalRouteOptions={};
let recordFilters={query:'',month:'all',mode:'all',sort:'recent',limit:24};
let courseFacilityOptions={kind:'all',radius:1};
let courseType='all',courseSort='default',comparedCourses=[],courseInfoId='';
let reviewPhotos=[], fixStatus='위치 권한을 허용하면 실제 GPS 기록을 시작합니다.';
let backupGeneration=0;
let pendingBackup = null,pendingNationalBackup=null,nationalBackupGeneration=0;
let pendingRoute = null;
let recoveryTimer = null;
let recoverySessionId = null;
const reviewPages=new Map();let photoGeneration=0;
let facilityOptions={kind:'all',origin:'start',radius:1};
const nativeAndroid=()=>globalThis.AndroidTrail;
const nativeIOS=()=>globalThis.webkit?.messageHandlers?.trail;
function nativeCall(action,payload={}) { const message=JSON.stringify({action,...payload});if(nativeAndroid()){nativeAndroid().postMessage(message);return true;}if(nativeIOS()){nativeIOS().postMessage(message);return true;}return false;}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>$('#toast').classList.remove('visible'),4200);}
globalThis.onTrailExport = () => toast('기록 파일을 저장했어요.');
function save(){if(!persist()) {toast('저장 공간이 부족합니다. 사진이나 이전 기록을 정리해 주세요.');return false;}return true;}
function showDialog(html){backupGeneration++;pendingRoute=null;$('#dialog-body').innerHTML=`<button class="close" data-action="close" aria-label="닫기">×</button>${html}`;if(!$('#dialog').open)$('#dialog').showModal();}
function closeDialog(){backupGeneration++;pendingRoute=null;$('#dialog').close();}
function isDetailVisible(id, tab) {
  return detailId === id && detailTab === tab && $('#dialog').open
    && Boolean($('#dialog-body .detail-tabs'));
}
function downloadJSON(value, filename) {
  downloadFile(JSON.stringify(value, null, 2), filename, 'application/json');
}
function downloadFile(content, filename, mime,maximum=16*1024*1024) {
  if (new TextEncoder().encode(content).byteLength > maximum) throw Error('파일이 '+Math.floor(maximum/(1024*1024))+'MB를 초과합니다. 기록별 GPX로 나누어 저장해 주세요.');
  if (nativeCall('export', { content, filename })) return;
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function accountDialog() {
  if (!state.user) { login(); return; }
  const server = backend.available && backend.user?.id === state.user.id;
  showDialog(`<span class="eyebrow">YOUR ACCOUNT</span><h2>${e(state.user.name)}님</h2><p>${server ? '서버 계정입니다. GPS 기록과 GPX는 이 기기에 보관합니다.' : '이 기기에서 사용하는 예시 계정입니다.'}</p><div class="account-actions"><button class="outline wide" data-action="export-encrypted">기기 산행 기록 암호화 백업</button>${server ? '<button class="outline wide" data-action="export-account">서버의 내 자료 내보내기</button><button class="outline wide" data-action="password-dialog">비밀번호 변경</button><button class="subtle wide" data-action="delete-account-dialog">서버 계정 탈퇴</button>' : ''}<button class="outline wide" data-action="logout">로그아웃</button><button class="subtle wide" data-action="import-plan">공유 일정 코드 가져오기</button></div>`);
}
function login(then) {
    if (state.user && (!backend.available || backend.user?.id === state.user.id)) { then?.(); return; }
    if (backend.available && (active || state.activeSession)) { toast('진행 중인 산행을 저장한 뒤 서버 로그인을 확인해 주세요.'); return; }
    pending = then;
    const server = backend.available;
    showDialog(`<span class="eyebrow">WELCOME TO SANGIL TTARA</span><h2>나만의 산행을 모아보세요.</h2>
      <p>${server ? '연결된 서버에 계정을 만들고 일정을 함께 관리할 수 있어요. 테스트용 별명과 비밀번호를 사용하세요.' : '현재는 기기 저장 모드입니다. 예시 별명으로 기록을 체험하세요.'}</p>
      <form id="login-form">${server ? '<label>이용 방식<select name="mode"><option value="login">로그인</option><option value="register">테스트 계정 만들기</option></select></label>' : ''}
      <label>별명<input name="nickname" maxlength="20" autocomplete="username" required placeholder="예: 산길여행자"></label>
      ${server ? '<label>테스트 비밀번호<input name="password" type="password" minlength="8" maxlength="128" autocomplete="off" required placeholder="8자 이상 · 실제 사용 중인 비밀번호 입력 금지"></label>' : ''}
      <button class="primary wide">${server ? '계속하기' : '예시 계정으로 시작'}</button><p id="form-error" class="form-error" role="alert"></p></form>`);
  }
// 2. 화면을 그리는 함수. 문자열 안의 HTML이 실제 화면 구성입니다.
function nav(){for(const id of ['side-nav','bottom-nav'])$('#'+id).innerHTML=tabs.map(([key,label])=>`<a href="#${key}" class="nav-link ${(current===key||key==='home'&&['courses','compare','course','national'].includes(current))?'active':''}" ${(current===key||key==='home'&&['courses','compare','course','national'].includes(current))?'aria-current="page"':''}><span aria-hidden="true">${icons[key]}</span>${label}</a>`).join('');}
function pageTitle(kicker,title,description,action=''){return `<div class="page-heading"><div><span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${description}</p></div>${action}</div>`;}
function stats(m) {
    if(m.discoveryOnly){const n=nationalMountain(m.id);return `<div class="route-stats"><span>산 높이 ${m.elevation?e(m.elevation)+'m':'미제공'}</span><span>참고 코스 ${n.referenceCourses.length}개</span></div>`;}
    return `<div class="route-stats"><span>◷ ${formatTime(m.minutes)}</span><span>↔ ${m.km} km</span>${m.ascent == null ? '<span>↗ 상승량 미확인</span>' : `<span>↗ ${m.ascent} m${m.metadataStatus === 'sample' ? ' (예시)' : ''}</span>`}</div>`;
  }
function card(m,index=0){const favorite=state.favorites.includes(m.id);return `<article class="mountain-card"><div class="card-scene ${m.tint}"><img src="assets/landscape.svg" alt="산 능선 일러스트 · 실제 ${m.name} 사진 아님" loading="lazy"><span class="difficulty level-${m.level}">${m.discoveryOnly?'산 정보·참고 코스':levelNames[m.level]}</span><button class="favorite ${favorite?'checked':''}" data-action="favorite" data-id="${m.id}" aria-label="${m.name} 즐겨찾기" aria-pressed="${favorite}">${favorite?'♥':'♡'}</button><span class="scene-caption">${String(index+1).padStart(2,'0')} / SANGIL TTARA</span></div><div class="card-body"><span class="data-badge ${m.sourceUrl?'verified':'sample'}">${m.discoveryOnly?'공개자료 · 현행 코스 대조 전':m.sourceUrl?'공식 안내 수치 확인':'예시 코스'}</span><span class="district">${m.district}${location?` · 약 ${distanceKm(location,m).toFixed(1)}km 거리`:''}</span><h3><button class="text-button" data-action="detail" data-id="${m.id}">${m.name}<span>↗</span></button></h3><p>${m.title}</p>${m.id==='bukhansan'?'<span class="course-count">정상·성곽 코스 4개 비교</span>':''}${stats(m)}${officialReviewsFor(m.name).length?'<button class="course-favorite-button" data-action="official-detail" data-id="'+m.id+'">공식 출처 코스 '+officialReviewsFor(m.name).length+'개 보기 →</button>':''}<div class="card-bottom"><span>${m.mood}</span><button data-action="detail" data-id="${m.id}" class="small-link">코스 보기 →</button></div></div></article>`;}
function filtered(){let list=mountains.filter(m=>matchesDiscovery(m,query,discoveryRegion));if(filter==='official')list=list.filter(m=>officialReviewsFor(m.name).length>0);if(filter==='preview')list=list.filter(m=>nationalRoutesFor(m.name).length>=3);if(filter==='favorites')list=list.filter(m=>state.favorites.includes(m.id));if(filter==='easy')list=list.filter(m=>m.level===1);if(filter==='short')list=list.filter(m=>Number.isFinite(m.minutes)&&m.minutes>0&&m.minutes<=120);if(filter==='saved')list=list.filter(m=>state.saved.includes(m.id));if(filter==='personal')return recommend(list.filter(m=>!m.discoveryOnly),state.profile,state.favorites,state.records);if(location)list.sort((a,b)=>distanceKm(location,a)-distanceKm(location,b));return list;}
function renderCards() {
    const list = filtered();
    $('#results-count').textContent = `${list.length}개의 산 · 기존 코스 안내 ${list.filter(m => !m.discoveryOnly).length}곳 · 전국 공개자료 ${list.filter(m=>m.discoveryOnly).length}곳`;
    $('#mountain-grid').innerHTML = list.length ? list.slice(0,discoveryLimit).map(card).join('')+(list.length>discoveryLimit?'<button class="outline discovery-more" data-action="discovery-more">산 더 보기 ('+Math.min(discoveryLimit,list.length)+'/'+list.length+')</button>':'') : `<div class="empty"><h3>조건에 맞는 산이 없어요.</h3><p>검색어나 지역·조건을 바꾸면 더 많은 산을 볼 수 있어요.</p><button class="outline" data-action="discovery-reset">전체 산 보기</button></div>`;
  }

function releasePanel(compact=false){let installed='';try{installed=globalThis.AndroidTrail?.appVersion?.()||'';}catch{}const mismatch=installed&&installed!==APP_VERSION;if(compact)return `<div class="release-strip"><span><b>산길따라 ${e(APP_VERSION)}</b> · ${installed?'설치 '+e(installed)+' / ':''}화면 ${e(APP_VERSION)}</span><button class="small-link" data-action="release-notes">업데이트 내역 ↗</button>${mismatch?'<p role="alert">설치·화면 버전이 다릅니다. 앱을 완전히 종료한 뒤 다시 열어주세요.</p>':''}</div>`;return `<section class="release-panel" aria-label="앱 업데이트 내역"><span class="eyebrow">SANGIL TTARA / UPDATE</span><h2>산길따라 <span data-app-version>${e(APP_VERSION)}</span></h2><p>${installed?'Android 설치 버전 '+e(installed)+' · ':''}화면 버전 ${e(APP_VERSION)}</p>${mismatch?'<p role="alert" class="form-error">설치 버전과 화면 버전이 다릅니다. 앱을 완전히 종료한 뒤 다시 열어주세요. 기록을 지우거나 앱을 삭제하지 마세요.</p>':''}<p>전국 명산을 지역별로 찾고, 산 소개와 공개자료 참고 코스를 살펴보세요.</p><button class="primary" data-action="open-discovery">전국 산·코스 찾기 →</button><details><summary>최근 반영 내용과 남은 작업</summary><ul><li>Windows·iPhone 웹앱 설치 안내와 홈 화면 아이콘 추가</li><li>국립공원공단 32개 사무소의 공개 통제 목록 처리와 등록 산 20곳의 공원별 조회</li><li>공식 출처 7개 산 22개 코스 확대, 편도·왕복 기준 비교와 홈 필터</li><li>산행 기록 산 이름·월별·방식 검색과 최신순·거리순 정렬</li><li>전국 GPX 597개 경유지 검색·거리별 필터·경로 카드·즐겨찾기 보기</li><li>경로 3개 이상인 산 71곳 바로 찾기와 산 상세 빠른 이동 메뉴</li><li>산별 출발 준비 6항목 저장·계정 분리와 위치 기록 조작부 개선</li><li>백운대·북한산성·대남문·보국문 비교와 선택 저장</li><li>전국 106개 산 검색·지역 필터·공개자료 참고 코스 320개 추가</li><li>전국 GPX 원본 시작·끝 주변의 공개 식당·카페·주차장·화장실 자료 추가. 현재 영업·접근성은 미확인</li></ul></details></section>`; }
function home(){return `${releasePanel(true)}<section class="hero"><div class="hero-art"></div><div class="hero-content"><span class="eyebrow light">A LITTLE CLOSER TO NATURE</span><span class="coverage-pill">전국 ${mountains.length}개 산을 한곳에서</span><h1>오늘은 어느 산으로<br><em>떠나볼까요?</em></h1><p>산과 코스를 찾고, 주변 시설을 확인하세요.<br>나만의 산행은 GPS 기록으로 남겨요.</p><div class="hero-actions"><button class="cream-button" data-action="scroll-discovery">전국 명산 찾기 <span>↗</span></button><a class="hero-secondary" href="#map">GPS 산행 기록 →</a></div><div class="hero-foot"><span>산길따라 · 나의 다음 산행</span><span>산 풍경 일러스트</span></div></div></section><section class="discovery-hub" aria-label="산 검색과 탐색"><div class="section-heading" id="discovery-controls"><div><span class="eyebrow">EXPLORE YOUR NEXT TRAIL</span><h2>전국의 산, 지역별로 찾아요</h2></div><button class="subtle" data-action="locate">◎ 내 주변 산 찾기</button></div><div class="discovery-scope"><label>지역<select id="discovery-region"><option value="all">전국 전체</option>${discoveryRegions.map(region=>`<option value="${region}" ${discoveryRegion===region?'selected':''}>${region}</option>`).join('')}</select></label><p>참고 코스와 GPS 안내 가능 여부는 산 상세에서 확인하세요.</p></div><div class="search-row"><label class="search-box"><span aria-hidden="true">⌕</span><input id="search" type="search" placeholder="산 이름이나 지역을 검색하세요" value="${e(query)}" aria-label="산 이름 또는 지역 검색"></label><button class="outline" data-action="recommend">☷ 맞춤 조건</button></div><div class="filter-row">${[['all','전체 산'],['official','공식 출처 코스'],['preview','경로 3개 이상'],['favorites','즐겨찾는 산'],['easy','초보자 추천'],['short','2시간 이내'],['personal','나의 맞춤 추천'],['saved','저장한 코스']].map(([id,label])=>`<button class="chip ${filter===id?'selected':''}" data-action="filter" data-filter="${id}" aria-pressed="${filter===id}">${label}</button>`).join('')}</div><div class="results-meta"><span id="results-count"></span><button class="small-link" data-action="discovery-reset">조건 초기화</button><span>${location?'근사 대표 위치 기준 직선거리순':'전국 목록 · 위치 없이도 이용 가능'}</span></div><div id="mountain-grid" class="mountain-grid"></div></section><div class="national-featured">${['설악산','지리산','한라산'].map(name=>{const m=nationalMountain(mountains.find(x=>x.name===name)?.id);return m?'<button class="panel" data-action="detail" data-id="'+m.id+'"><span>전국 명산</span><b>'+e(m.name)+'</b><small>참고 코스 '+m.referenceCourses.length+'개 →</small></button>':'';}).join('')}</div><div class="journey-actions"><a href="#map"><span>01</span><b>산행 준비</b><small>지도·GPS 기록 확인 →</small></a><a href="#plans"><span>02</span><b>함께 가요</b><small>일정 만들고 공유하기 →</small></a><a href="#my"><span>03</span><b>나의 산행</b><small>기록·즐겨찾기 모아보기 →</small></a></div><div class="info-banner"><span class="info-symbol">i</span><div><b>편안한 산행은, 꼼꼼한 준비에서</b><p>코스를 미리 저장하고 출발 전 날씨와 탐방 통제를 확인하세요. 공식 안내 확인 여부와 경로 준비 상태를 코스별로 확인하세요.</p></div></div>`;}
function mountainReviewsPanel(m){const reviews=state.reviews.filter(r=>r.mountainId===m.id),reviewPage=reviewPages.get(m.id);return '<p class="muted">'+(serverSupportsMountainReviews(backend,m.id)?'서버의 후기·사진은 로그인하지 않은 사람도 볼 수 있습니다. 이 기기에만 저장한 후기는 다른 휴대폰에 공유되지 않습니다.':'현재는 이 기기에 후기를 보관합니다. 다른 휴대폰에는 공유되지 않습니다.')+'</p>'+`<div class="section-heading compact"><h3>산행 이야기 ${reviewPage?.total==null?reviews.length:reviewPage.total+reviews.filter(r=>r.storage!=='server').length}</h3><button class="small-link" data-action="review" data-id="${m.id}">후기 쓰기 +</button></div>
        ${reviews.length ? reviews.map(r => `<article class="review"><b>${e(r.author)}</b><span>★ ${r.rating} · ${e(r.date)} · ${r.storage === 'server' ? '서버 저장' : '이 기기'}</span><p>${e(r.text)}</p><div class="review-photos">${(r.photos||[]).map(photo=>reviewImageURL(photo)).filter(Boolean).map(photo=>`<img src="${e(photo)}" alt="산행 후기 사진 · 온라인에서 확인" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>${state.user?.id === r.userId ? `<button class="small-link" data-action="edit-review" data-id="${r.id}">수정</button> <button class="small-link" data-action="delete-review" data-id="${r.id}">삭제</button>` : ''}</article>`).join('') : '<p class="muted">첫 번째 산행 이야기를 남겨 주세요.</p>'}${reviewPage?.error?'<p class="form-error">'+e(reviewPage.error)+'</p>':''}<div class="button-row">${serverSupportsMountainReviews(backend,m.id)?'<button class="outline" data-action="reviews-refresh" data-id="'+m.id+'" '+(reviewPage?.status==='loading'?'disabled':'')+'>후기 새로고침</button>':''}${reviewPage?.nextCursor?'<button class="primary" data-action="reviews-more" data-id="'+m.id+'" '+(reviewPage.status==='loading'?'disabled':'')+'>이전 후기 더 보기</button>':''}</div>${reviewPage?.status==='loading'?'<p role="status">후기를 불러오고 있어요.</p>':''}`;}
function updateMountainReviews(id){const m=mountains.find(m=>m.id===id);if(!m)return;if(isDetailVisible(id,'reviews'))detail(m);else if(current==='national'&&nationalId===id){const panel=document.querySelector('#national-review-panel');if(panel)panel.innerHTML=mountainReviewsPanel(m);}}
function detail(m) {
    if(m.discoveryOnly){closeDialog();globalThis.location.hash='mountain/'+m.id;if(current==='national'&&nationalId===m.id)render();return;}
    if(detailId!==m.id)facilityOptions={kind:'all',origin:'start',radius:1};
    detailId = m.id;
    const support=courseSupport[m.id];
    const reviews = state.reviews.filter(r => r.mountainId === m.id);
    const reviewPage=reviewPages.get(m.id);
    const route = state.routes[m.id] || bundledRoute(m.id);
    const checklist = state.checklists[m.id] || [];
    const content = {
      course: ()=>`<span class="notice ${m.sourceUrl ? 'source-checked' : ''}">${sourceLabel(m)}</span>${stats(m)}
        <p class="course-name">${e(m.course)}</p><p class="muted">공식 둘레길 안내 수치는 정상 등정 코스와 다릅니다. 예시 코스는 별도로 표시합니다.</p>
        ${geoMap(route,[],null,mapOptions(m,'detail'))}<dl class="course-facts"><dt>출발 → 도착</dt><dd>${e(m.start)} → ${e(m.end)}</dd><dt>경로 준비</dt><dd>${route ? `${route.count}개 좌표 · ${route.km.toFixed(2)}km · ${routeKind(route)}` : '기본 경로 없음 · GPX로 추가 가능'}</dd><dt>난이도</dt><dd>${levelNames[m.level]}${m.levelBasis ? ' · '+e(m.levelBasis) : (m.sourceUrl ? ' · 공식 안내 기준' : ' · 예시')}</dd><dt>경사·코스 최고 고도</dt><dd>검증 데이터 미확보</dd></dl>
        ${route?.provenance==='openstreetmap'?`<div class="route-source"><b>OSM 기여자 경로 · 현장 미검증</b>공식 안내 거리 ${m.km}km / OSM 계산 거리 ${route.km.toFixed(2)}km · 두 자료는 출처와 측정 방식이 다릅니다.<br><a href="${e(route.sourceUrl)}" target="_blank" rel="noopener">원본 경로 확인 ↗</a> · OSM 기준 ${e(route.sourceBaseAt?.slice(0,10)||'미확인')}</div>`:''}
        ${m.waypoints.length ? `<h3>주요 경유지</h3><ol class="waypoints">${m.waypoints.map(p => `<li>${e(p)}</li>`).join('')}</ol>` : ''}
        ${m.sourceUrl ? `<a class="source-link" href="${m.sourceUrl}" target="_blank" rel="noopener">공식 코스 안내 확인 ↗</a>` : ''}
        <div class="detail-actions"><button class="primary" data-action="select" data-id="${m.id}">이 코스로 산행 준비 →</button><button class="outline" data-action="import-route" data-id="${m.id}">GPX 경로 가져오기</button><button class="outline" data-action="save-course" data-id="${m.id}">${state.saved.includes(m.id) ? '✓ 저장됨' : '↓ 코스 저장'}</button></div>`,
      prepare: ()=>`<div class="readiness"><b>출발 준비 ${checklist.length}/${preparationItems.length}</b><progress max="${preparationItems.length}" value="${checklist.length}"></progress></div>
        <div class="checklist">${preparationItems.map(([key, label]) => `<label class="checkbox"><input type="checkbox" data-checklist="${key}" data-mountain="${m.id}" ${checklist.includes(key) ? 'checked' : ''}>${label}</label>`).join('')}</div>
        <div class="detail-grid"><section><h3>교통·귀가</h3><p>${e(support?.transport||m.station)}${m.sourceUrl ? '' : ' (예시)'}</p></section><section><h3>시설·준비 안내</h3>${support?.notes?.length?'<ul class="support-notes">'+support.notes.map(note=>'<li>'+e(note)+'</li>').join('')+'</ul>':'<p>현재 운영 상태는 현장에서 확인하세요.</p>'}<button class="small-link" data-action="detail-tab" data-tab="facilities">주변 시설·식당 보기 →</button>${support?'<p class="muted">공식 안내 확인 '+e(support.checkedAt)+' · <a href="'+e(support.source)+'" target="_blank" rel="noopener">출처 확인 ↗</a></p>':''}</section></div>
        ${weatherPanel(m)}${noticesPanel(m)}`,
      facilities: ()=>facilityPanel(m,facilityOptions,route,items=>geoMap(route,[],null,{...mapOptions(m,'facilities'),facilities:items})),
      reviews: ()=>mountainReviewsPanel(m)
    };
    showDialog(`<span class="eyebrow">SANGIL TTARA / ${e(m.district)}</span><h2>${e(m.name)}</h2><p>${e(m.title)}</p>${nationalMountain(m.id)?'<a class="small-link" href="#mountain/'+m.id+'">전국 공개자료의 산 소개·참고 코스 보기 →</a>':''}
      <div class="detail-tabs" role="tablist" aria-label="코스 상세">${[['course', '코스 정보'], ['prepare', '산행 준비'], ['facilities','주변 시설'], ['reviews', '후기·사진']].map(([key, label]) => `<button role="tab" aria-selected="${detailTab === key}" class="${detailTab === key ? 'selected' : ''}" data-action="detail-tab" data-tab="${key}">${label}</button>`).join('')}</div><section role="tabpanel">${content[detailTab]()}</section>`);
    if(detailTab==='reviews'&&backend.available&&navigator.onLine&&!reviewPages.has(m.id))refreshMountainReviews(m.id);
    if(detailTab==='prepare'&&noticeState(m.id).status==='idle'&&navigator.onLine) refreshNotices(m);
    if(detailTab==='prepare'&&weatherState(m.id).status==='idle'&&navigator.onLine) refreshWeather(m);
  }
function refreshNotices(m) {
  if(!m)return;const work=loadNotices(m);
  if(current==='national'&&nationalId===m.id&&$('#national-control-panel'))$('#national-control-panel').innerHTML=noticesPanel(m);
  if(isDetailVisible(m.id,'prepare'))detail(m);
  work.finally(()=>{if(isDetailVisible(m.id,'prepare'))detail(m);if(current==='national'&&nationalId===m.id&&$('#national-control-panel'))$('#national-control-panel').innerHTML=noticesPanel(m);});
}
function tripPreparationPanel(m){const prepared=tripPreparationFor(state,m.id);return '<section class="trip-preparation-checklist" aria-label="출발 준비 체크리스트"><div class="trip-check-heading"><h3>나의 출발 준비</h3><b id="trip-preparation-count">'+prepared.checks.length+'/'+tripPreparationItems.length+'</b></div><p>이 기기의 현재 계정에 산별로 저장합니다. 체크 완료가 안전 확인이나 실시간 조회를 뜻하지 않습니다.</p><div class="checklist">'+tripPreparationItems.map(([key,label])=>'<label class="checkbox"><input type="checkbox" data-trip-check="'+key+'" data-mountain="'+m.id+'" '+(prepared.checks.includes(key)?'checked':'')+'>'+label+'</label>').join('')+'</div><button class="small-link" data-action="trip-preparation-reset" data-id="'+m.id+'">이 산의 준비 체크 초기화</button><span id="trip-preparation-status" role="status" aria-live="polite"></span></section>';}
function nationalControlPanel(m){const park=knpsParkFor(m);if(!park)return '';return '<details id="national-park-control" '+(nationalRouteOptions[m.id]?.controlOpen?'open':'')+'><summary>공식 공원 통제 확인 · '+e(park)+'</summary><div id="national-control-panel">'+noticesPanel(m)+'</div></details>';}
function nationalPreparation(m){return '<section class="panel national-preparation" id="national-preparation-section" tabindex="-1"><button class="primary wide" data-action="record-only" data-id="'+m.id+'">전국 GPS 위치 기록 준비 →</button><p>선택한 GPX 안내와 별개로, 내가 이동한 경로만 기록합니다.</p>'+tripPreparationPanel(m)+nationalControlPanel(m)+'<button class="outline wide" data-action="national-reviews">이 산의 후기·사진 보기 ↓</button><details id="national-preparation-details"><summary>날씨·출발 전 준비 확인</summary><div id="national-weather-panel">'+weatherPanel(m)+'</div><h3>출발 전에 확인하세요</h3><ul><li>현재 탐방 통제와 예약 여부를 공식 운영기관에서 확인</li><li>하산 시간과 일몰 시각을 확인하고 돌아올 시점 정하기</li><li>물·보온 의류·등산화·충전 상태와 비상 연락 방법 준비</li></ul><p>날씨 조회 성공이 코스 개방이나 안전을 뜻하지 않습니다.</p></details></section>';}
function refreshWeather(m) {
  if(!m)return;
  const update=()=>{if(current==='national'&&nationalId===m.id){const panel=document.querySelector('#national-weather-panel');if(panel)panel.innerHTML=weatherPanel(m);}else if(isDetailVisible(m.id,'prepare'))detail(m);};
  const work=loadWeather(m);update();work.finally(update);return work;
}
function reviewPhotoPreview() {
  return reviewPhotos.map((photo,index)=>{const url=reviewImageURL(photo);return url?`<div class="photo-preview-item"><img src="${e(url)}" alt="첨부 사진 ${index+1}" referrerpolicy="no-referrer"><button type="button" class="small-link" data-action="remove-photo" data-index="${index}">사진 ${index+1} 삭제</button></div>`:'';}).join('');
}
function updateReviewPhotos() {
  $('#photo-preview').innerHTML=reviewPhotoPreview();
  $('#photo-status').textContent=`${reviewPhotos.length}장 선택 · ${$('#review-form')?.dataset.storage==='server'?'서버에 공개 예정 · 로그인하지 않은 사람도 볼 수 있습니다. 얼굴·차량번호·집 주소를 확인하세요.':'이 기기에만 저장 예정 · 다른 휴대폰에 공유되지 않습니다.'}`;
}
async function refreshMountainReviews(id,more=false) {
  const previous=reviewPages.get(id);
  if(!serverSupportsMountainReviews(backend,id)||previous?.status==='loading'||(more&&!previous?.nextCursor))return;
  const page={...previous,status:'loading',error:null};reviewPages.set(id,page);
  updateMountainReviews(id);
  try {
    const result=await apiRequest(`reviews/page/${id}/${more?previous.nextCursor:0}`);
    if(reviewPages.get(id)!==page)return;
    const keep=state.reviews.filter(review=>review.storage!=='server'||review.mountainId!==id||more);
    state.reviews=[...new Map([...keep,...result.reviews].map(review=>[review.id,review])).values()];
    Object.assign(page,{status:'ready',total:result.total,nextCursor:result.nextCursor});save();
  } catch(error) {if(reviewPages.get(id)===page)Object.assign(page,{status:'error',error:error.message});}
  finally {if(reviewPages.get(id)===page)updateMountainReviews(id);}
}
function locationRecordingPage(){
 const recovery=state.activeSession&&!active;
 return pageTitle('GPS TRACKING','전국 위치 기록','내가 이동한 위치·거리·시간을 기기에 저장합니다. 경로 안내 기능은 제공하지 않습니다.')+'<section class="panel course-basis"><b>안내 경로 없는 위치 기록 모드</b><p>산 이름은 기록 분류용이며 현 위치나 등정 인증을 뜻하지 않습니다. 경로 안내·이탈 알림·자동 완주 판정은 사용하지 않습니다. 서울 밖에서는 저장된 배경지도가 없는 구역이 있습니다.</p></section>'+(recovery?'<div class="recovery-banner"><b>종료되지 않은 위치 기록이 있어요.</b><button class="primary" data-action="resume-session">위치 기록 이어가기</button><button class="outline" data-action="recover-finish">종료해 저장하기</button></div>':'')+'<div class="map-layout record-only-layout"><section class="panel map-panel"><label>기록할 산<select id="recording-mountain" '+(active||state.activeSession?'disabled':'')+'>'+mountains.map(m=>'<option value="'+m.id+'" '+(m.id===selected.id?'selected':'')+'>'+e(m.name)+' · '+e(m.regions.join('/'))+'</option>').join('')+'</select></label><div id="live-map">'+geoMap(null,active?.points||[],location,{...mapOptions(selected,'live'),recordOnly:true})+'</div><p class="muted">녹색 선은 수신한 이동 기록입니다. GPS 수신 공백은 직선으로 연결하지 않습니다. 배경 지도와 현장 표지판을 별도로 확인하세요.</p></section><aside class="panel recording"><span class="eyebrow">LOCATION RECORD ONLY</span><h2>'+e(selected.name)+'</h2><div class="live-stats"><div><b id="live-time">00:00:00</b><span>기록 시간</span></div><div><b id="live-distance">0.00</b><span>이동 거리 km</span></div></div><p id="gps-status" class="gps-status">'+e(fixStatus)+'</p><p id="gps-coordinate" class="muted"></p><p id="deviation-status" class="deviation-status">이탈 감지: 위치 기록 모드에서는 사용 안 함</p><button class="primary wide" data-action="'+(active?'finish':'start-record-only')+'" '+(recovery?'disabled':'')+'>'+(active?'■ 위치 기록 종료':'▶ 전국 위치 기록 시작')+'</button><button class="outline wide" data-action="locate">현재 위치 확인</button><button class="subtle wide" data-action="guided-map" '+(active||state.activeSession?'disabled':'')+'>기존 코스 지도 보기</button><small>GPS 권한이 필요합니다. 배터리 최적화·화면 잠금 중 기록은 실기기 확인이 필요합니다. 기록은 이 기기에 보관하며 서버로 자동 업로드하지 않습니다.</small></aside></div>';
}
function startLocationRecording(){
 login(()=>{if(active||state.activeSession){toast('이전 산행 기록을 먼저 저장해 주세요.');return;}const session=createLocationSession(selected.id,state.user?.id,uid());active=session;state.activeSession=session;if(!save()){active=null;state.activeSession=null;return;}recordingMode='record-only';beginGPS(false);});
}
function mapPage() {
 if(state.activeSession?.mode==='record-only'&&!active){recordingMode='record-only';selected=recordingMountain(state.activeSession.mountainId)||selected;}
 if(recordingMode==='record-only')return locationRecordingPage();
    const option=chosenCourse(selected.id);
    const m = option ? {...selected,course:option.name,courseId:option.id,km:option.km,minutes:option.minutes,start:option.start,end:option.end} : selected, route = routeFor(m.id);
    return `${pageTitle('ON THE TRAIL', '한 걸음씩, 나의 속도로', '경로와 준비 사항을 확인한 뒤 산행을 시작하세요.')}<button class="outline" data-action="record-only" data-id="${m.id}">전국 위치 기록 모드로 전환</button>
      ${option ? `<section class="panel course-connection-note"><span class="course-status">GPS 경로 준비 중</span><h2>${e(option.name)} · 선택한 코스</h2><p>${e(option.pending)} 이 코스의 경로와 GPS 안내는 아직 제공하지 않습니다. 아래 지도는 산 주변 배경만 표시합니다. 이 코스의 경로 저장은 준비 중이며 일정은 별도로 만들 수 있습니다.</p><div class="button-row"><a class="outline" href="#course/${option.id}">코스 정보 보기</a><a class="outline" href="#courses">다른 코스 비교</a><button class="subtle" data-action="reset-course" data-id="bukhansan">기존 둘레길로 전환</button></div></section>` : ''}
      ${state.activeSession && !active ? '<div class="recovery-banner"><b>종료되지 않은 산행 기록이 있어요.</b><button class="primary" data-action="resume-session">기록 이어가기</button><button class="outline" data-action="recover-finish">종료해 저장하기</button></div>' : ''}
      <div class="map-layout"><section class="panel map-panel"><div class="map-toolbar"><label>선택한 코스<select id="map-course">${courseMountains.map(x => `<option value="${x.id}" ${x.id === m.id ? 'selected' : ''}>${x.name} · ${chosenCourse(x.id)?.name || x.course}</option>`).join('')}</select></label><span class="tag">${route ? routeKind(route) : '기본 경로 없음'}</span></div>
      <div id="live-map">${geoMap(route,active?.points||[],location,mapOptions(m,'live'))}</div><div class="map-note"><b>${option ? '선택한 코스의 경로는 준비 중입니다. 주변 배경지도만 표시합니다.' : route ? '배경지도 위에서 선택 경로와 현재 위치를 확인하세요.' : '이 산은 배경지도만 제공됩니다. GPX를 가져와 경로를 추가하세요.'}</b><p>도로·산길·숲 배경지도는 앱에 포함됩니다. 등고선과 실시간 통제 정보는 포함되지 않으며, 기본 경로는 현장 미검증 자료입니다.</p></div><div class="button-row map-tools" ${option?'hidden':''}><button class="outline" data-action="import-route" data-id="${m.id}">GPX 가져오기</button>${state.routes[m.id]&&bundledRoute(m.id)?`<button class="subtle" data-action="use-bundled-route" data-id="${m.id}">OSM 기본 경로 사용</button>`:''}<button class="subtle" data-action="detail" data-id="${m.id}">코스·산행 준비 확인 ↗</button></div></section>
      <aside class="panel recording"><span class="eyebrow">TODAY’S WALK</span><h2>${m.name}</h2><p>${e(m.course)}</p>${option?'<p class="course-basis">편도 기준 · 접근·휴식·하산 시간 별도</p>':''}${stats(m)}<div class="live-stats"><div><b id="live-time">00:00:00</b><span>기록 시간</span></div><div><b id="live-distance">0.00</b><span>이동 거리 km</span></div></div><p id="gps-status" class="gps-status">${e(option?'경로 확인이 끝나면 GPS 안내를 이용할 수 있어요.':fixStatus)}</p><p id="gps-coordinate" class="muted"></p><p id="deviation-status" class="deviation-status"></p>
      <label class="checkbox"><input id="deviation-enabled" type="checkbox" ${active?.alertsEnabled ? 'checked' : ''} ${!route || active ? 'disabled' : ''}>선택 경로 기준 이탈 감지</label><small>70m 이상 벗어난 정확한 위치 신호가 연속 3회 수신되면 알립니다. 현장 검증 전 기능입니다.</small>
      <button class="primary wide" data-action="${active ? 'finish' : 'start'}" ${option&&!active?'disabled':''}>${active ? '■ 산행 종료' : option ? 'GPS 안내 준비 중' : '▶ GPS 산행 시작'}</button><button class="outline wide" data-action="save-course" data-id="${m.id}" ${option?'disabled':''}>${option ? '코스 경로 저장 준비 중' : state.saved.includes(m.id) ? '✓ 코스 저장됨' : '↓ 코스 오프라인 저장'}</button><button class="subtle wide" data-action="plan" data-id="${m.id}">이 코스로 일정 만들기 +</button><small>브라우저 백그라운드 알림은 제한될 수 있습니다. 네이티브의 화면 꺼짐 기록·알림은 실기기 검증이 필요합니다.</small></aside></div>`;
  }
function planCard(p) {
    const m = mountains.find(x => x.id === p.mountainId);
    const server = p.storage === 'server';
    return `<article class="panel plan-card"><span class="tag">${e(p.date)} · ${e(p.time)}</span><h3>${e(p.title)}</h3><p>${m?.name || ''} · ${e(p.place)}</p>${p.courseSnapshot?'<p class="plan-course-summary"><b>'+e(p.courseSnapshot.name)+'</b><br>'+e(p.courseSnapshot.start)+' → '+e(p.courseSnapshot.end)+'<br>편도 '+e(p.courseSnapshot.km)+'km · '+e(formatTime(p.courseSnapshot.minutes))+'</p>':''}<small>${server ? '서버에서 응답 동기화' : '기기에만 저장된 일정'}</small>
      <div class="participants">${p.responses?.length ? p.responses.map(r => `<span>${e(r.name)} · ${r.status === 'yes' ? '참가' : '불참'}</span>`).join('') : '아직 참가 응답이 없어요.'}</div><div class="button-row"><button class="primary" data-action="respond" data-id="${e(p.id)}" data-status="yes">참가</button><button class="outline" data-action="respond" data-id="${e(p.id)}" data-status="no">불참</button><button class="subtle" data-action="share" data-id="${e(p.id)}">링크 공유 ↗</button>${!server || p.ownerId === state.user?.id ? `<button class="subtle" data-action="delete-plan" data-id="${e(p.id)}">삭제</button>` : ''}</div></article>`;
  }
function plansPage() {
    return `${pageTitle('BETTER TOGETHER', '함께 걸으면, 더 좋은 길', '코스를 고른 뒤 날짜와 장소를 정해 공유하세요.', `<div class="button-row"><button class="outline" data-action="import-plan">공유 일정 가져오기</button><button class="primary" data-action="plan" data-id="${selected.id}">+ 새 일정</button></div>`)}<div class="info-banner"><span>↗</span><div><b>${backend.available ? '같은 서버에 접속한 사용자끼리 응답을 공유합니다.' : '현재 기기에 저장하는 모드입니다.'}</b><p>${backend.available ? '서버 일정은 10초마다 확인합니다. 기기 저장 일정과 코드로 가져온 일정은 참가 응답이 다른 기기와 합쳐지지 않습니다.' : '기기별 참가 응답은 합쳐지지 않습니다. 로컬 미리보기 서버를 실행하면 서버 계정을 사용할 수 있습니다.'}</p></div><button class="small-link" data-action="refresh-server">새로고침</button></div><div class="plan-list">${state.plans.length ? state.plans.map(planCard).join('') : '<div class="empty panel"><h2>함께할 다음 산행을 계획해요.</h2><p>마음에 드는 코스를 고르고 일정을 만들어 보세요.</p><a class="primary" href="#home">코스 둘러보기 →</a></div>'}</div>`;
  }
function legacyJournalPanel() {
  const legacy = state.journals?.['example-user'];
  if (state.user?.id === 'example-user' || (!legacy?.records?.length && !legacy?.favorites?.length)) return '';
  return '<section class="panel"><h3>이전 버전의 기기 기록이 있어요</h3><p>서버 계정 연결 전 체험 모드에서 보관한 기록·즐겨찾기를 확인하고 현재 영역에 복사할 수 있습니다. 원본은 유지됩니다.</p><button class="outline" data-action="legacy-records">이전 기기 기록 확인</button></section>';
}
function personalCoursePanel(){const memory=courseMemoryFor(state);const row=(course,viewedAt)=>`<article class="personal-course-row"><div><a href="#course/${course.id}"><b>${e(course.name)}</b></a><p>편도 ${course.km}km · ${formatTime(course.minutes)}</p>${viewedAt?'<small>'+e(new Date(viewedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+' 살펴봄</small>':''}</div><div class="button-row"><a class="outline" href="#course/${course.id}">코스 보기</a><button class="primary" data-action="choose-course" data-id="${course.id}">산행 준비</button></div></article>`;return `<section class="personal-courses panel"><div class="section-heading"><h2>즐겨찾는 코스</h2><a class="small-link" href="#courses">코스 둘러보기 →</a></div><p class="muted">현재 ${state.user?'로그인 계정':'비회원'}의 이 기기에 보관합니다. 산 즐겨찾기·오프라인 경로 저장과는 별도입니다.</p>${memory.favorites.map(id=>bukhansanCourses.find(c=>c.id===id)).filter(Boolean).map(c=>row(c)).join('')||'<p class="muted">코스의 하트를 눌러 즐겨찾기에 담아보세요.</p>'}<div class="section-heading"><h2>최근 본 코스</h2>${memory.recent.length?'<button class="small-link" data-action="clear-course-recent">목록 비우기</button>':''}</div><p class="muted">상세 정보를 살펴본 목록입니다. 실제 산행·완주 이력은 아래 기록에서 확인하세요.</p>${memory.recent.map(item=>{const c=bukhansanCourses.find(c=>c.id===item.id);return c?row(c,item.viewedAt):'';}).join('')||'<p class="muted">살펴본 코스가 아직 없어요.</p>'}</section>`;}
function myPage(){const records=state.records;return `${releasePanel(true)}${pageTitle('YOUR TRAIL JOURNAL','걸어온 길이, 나의 이야기','좋아하는 산과 소중한 걸음을 한곳에 모아요.',`<button class="outline" data-action="account">${state.user?'계정 관리':'로그인 / 체험'}</button>`)}<div class="summary-grid"><div class="panel"><span>나의 산행</span><b>${records.length}<small>회</small></b></div><div class="panel"><span>완주한 코스</span><b>${records.filter(r=>r.complete).length}<small>회</small></b></div><div class="panel"><span>총 이동 거리</span><b>${records.reduce((n,r)=>n+r.km,0).toFixed(1)}<small>km</small></b></div><div class="panel"><span>오프라인 저장</span><b>${state.saved.length}<small>개</small></b></div></div>${personalCoursePanel()}${savedNationalRoutesPanel({...nationalRouteMemoryFor(state),accountLabel:state.user?'member':'guest'},savedRouteLimit)}<div class="section-heading"><h2>나의 산행 기록</h2><div class="record-tools"><button class="small-link" data-action="export-encrypted">암호화 백업 ↓</button><button class="small-link" data-action="import-records">기록 가져오기 ↑</button><button class="small-link" data-action="export">일반 JSON ↓</button></div></div><p class="muted">다른 곳에 보관할 때는 암호화 백업을 권장합니다. 일반 JSON·GPX에는 이동 위치가 암호화되지 않은 상태로 포함됩니다.</p>${legacyJournalPanel()}${recordLibraryControls(records,recordFilters)}<div id="record-library-results">${recordLibraryResults(records,mountains,recordFilters)}</div><div class="section-heading"><h2>즐겨찾는 산</h2><span class="muted">${state.favorites.length}개</span></div><div class="mountain-grid">${mountains.filter(m=>state.favorites.includes(m.id)).map(card).join('')||'<p class="muted">마음에 드는 산의 하트를 눌러 보세요.</p>'}</div><div class="section-heading"><h2>저장한 코스·GPX</h2></div><div class="saved-list">${state.saved.map(id=>{const m=mountains.find(x=>x.id===id);return m?`<div class="panel saved-row"><span>${m.name} · ${routeFor(id)?'배경지도·경로 저장':'배경지도·코스 정보 저장'}</span><button class="small-link" data-action="remove-save" data-id="${id}">저장 해제</button></div>`:'';}).join('')||'<p class="muted">코스 상세에서 오프라인 저장을 선택하세요.</p>'}</div>`;}
function render(){nav();if(current==='national'){$('#main').innerHTML=nationalMountainPage(nationalId,nationalCompared[nationalId]||[],nationalRouteSelections[nationalId]||'',{...(nationalRouteOptions[nationalId]||{}),mountainFavorite:state.favorites.includes(nationalId),favorites:nationalRouteMemoryFor(state).favorites,facilityHTML:nationalFacilitiesPanel(nationalMountain(nationalId)?.name,nationalRouteSelections[nationalId],nationalRouteOptions[nationalId]?.facility||{})},nationalMountain(nationalId)?nationalPreparation(nationalMountain(nationalId)):'')+(nationalMountain(nationalId)?'<section class="panel national-review-panel" id="national-review-panel" tabindex="-1">'+mountainReviewsPanel(nationalMountain(nationalId))+'</section>':'');return;}if(current==='courses'){$('#main').innerHTML=courseListPage({type:courseType,sort:courseSort,compared:comparedCourses,selectedId:state.courseSelections?.bukhansan,favorites:courseMemoryFor(state).favorites,recent:courseMemoryFor(state).recent});return;}if(current==='compare'){$('#main').innerHTML=courseComparePage(comparedCourses);return;}if(current==='course'){$('#main').innerHTML=courseInfoPage(courseInfoId,state.courseSelections?.bukhansan,courseFacilityOptions,courseMemoryFor(state).favorites);return;}$('#main').innerHTML=({home,map:mapPage,plans:plansPage,my:myPage}[current]||home)();if(current==='home')renderCards();if(current==='map')updateRecording();}
function route() {
    const hash = window.location.hash.slice(1);
    if(hash.startsWith('mountain/')){nationalId=hash.slice(9);current='national';closeDialog();}
    else if(hash==='courses'||hash==='compare'){current=hash;}
    else if(hash.startsWith('course/')){if(current!=='course'||courseInfoId!==hash.slice(7)){courseFacilityOptions={kind:'all',radius:1};saveCourseMemory(rememberCourse(courseMemoryFor(state),hash.slice(7)));}courseInfoId=hash.slice(7);current='course';}
    else if (hash.startsWith('shared/')) {
      current = 'plans';
      sharedPlanId = hash.slice(7);
      if (/^[a-f0-9]{32}$/.test(sharedPlanId) && backend.available) refreshServer().catch(error => toast(error.message));
    } else if (hash.startsWith('plan/')) {
      try { const p = decodePlan(hash.slice(5), courseMountains); if (!state.plans.some(x => x.id === p.id)) { state.plans.push(p); save(); } current = 'plans'; }
      catch (error) { toast(error.message); current = 'plans'; }
    } else current = tabs.some(t => t[0] === hash) ? hash : 'home';
    render(); window.scrollTo(0, 0);
  }
function recommendDialog(){const p=state.profile;showDialog(`<span class="eyebrow">FIND YOUR PACE</span><h2>어떤 산행을 원하세요?</h2><p>현재의 체력에 맞춰 무리 없는 길부터 찾아보세요.</p><form id="recommend-form"><div class="form-grid"><label>등산 경험<select name="experience">${[[1,'처음이거나 익숙하지 않아요'],[2,'가끔 등산해요'],[3,'자주 등산해요']].map(([v,t])=>`<option value="${v}" ${p.experience==v?'selected':''}>${t}</option>`).join('')}</select></label><label>체력 수준<select name="fitness">${[[1,'가벼운 걷기가 편해요'],[2,'꾸준히 운동해요'],[3,'긴 산행도 자신 있어요']].map(([v,t])=>`<option value="${v}" ${p.fitness==v?'selected':''}>${t}</option>`).join('')}</select></label><label>원하는 산행 시간<select name="minutes">${[90,120,180,240,300].map(v=>`<option value="${v}" ${p.minutes==v?'selected':''}>${formatTime(v)} 이내</option>`).join('')}</select></label><label>이동 수단<select name="transport"><option value="transit" ${p.transport==='transit'?'selected':''}>대중교통</option><option value="car" ${p.transport==='car'?'selected':''}>자가용</option></select></label></div><p class="muted">즐겨찾기와 완주 이력도 추천 순서에 반영합니다. 공식 안내 수치를 비교한 추천이며, 현장 상태와 실시간 통제를 보장하지 않습니다.</p><button class="primary wide">맞춤 코스 보기 →</button></form>`);}
function planChoiceContext(choice){const info=choice.courseSnapshot;const server=serverSupportsCoursePlan(backend,choice.courseId);return `<div class="course-basis" data-plan-storage="${server?'server':'device'}">${info?'<b>'+e(info.name)+'</b><p>'+e(info.start)+' → '+e(info.end)+'<br>편도 '+info.km+'km · '+formatTime(info.minutes)+'</p>':''}<p>${server?'서버에 저장하고 초대 링크로 공유합니다. 링크를 아는 사람은 로그인하지 않아도 일정·만남 장소·참가자 닉네임을 볼 수 있습니다. 집 주소나 개인 연락처를 입력하지 마세요.':backend.available&&choice.courseId?'현재 서버는 새 코스 일정 저장을 지원하지 않아 이 기기에 저장합니다. 공유 코드는 전달할 수 있지만 참가 응답은 기기 간 합쳐지지 않습니다.':'이 기기에 저장합니다. 참가 응답은 기기 간 합쳐지지 않습니다.'}</p>${info?'<small>GPS 경로 안내와 자동 완주 판정은 준비 중입니다.</small>':''}</div>`;}
function updatePlanChoice(form){try{const choice=resolvePlanChoice(form.querySelector('[name=planCourse]').value,courseMountains);const title=form.querySelector('[name=title]');if(title.value===title.dataset.autoValue){const m=mountains.find(m=>m.id===choice.mountainId);title.value=m.name+' '+(choice.courseSnapshot?.name||'')+' 함께 걸어요';title.dataset.autoValue=title.value;}const place=form.querySelector('[name=place]');if(!place.value||place.value===place.dataset.autoValue){place.value=choice.courseSnapshot?.start||'';place.dataset.autoValue=place.value;}form.querySelector('#plan-choice-context').innerHTML=planChoiceContext(choice);}catch(error){toast(error.message);}}
function planDialog(id,courseId){if(id&&!courseMountains.some(m=>m.id===id)){toast('이 산의 코스 일정 연결은 준비 중입니다.');return;}login(()=>{const m=mountains.find(x=>x.id===id)||selected;const option=bukhansanCourses.find(c=>c.id===(courseId||chosenCourse(m.id)?.id));const value=option?.id||'legacy:'+m.id;const choice=resolvePlanChoice(value,courseMountains);showDialog(`<span class="eyebrow">LET’S WALK TOGETHER</span><h2>다음 산행을 약속해요.</h2><form id="plan-form" data-draft-id="${backend.available?serverDraftId():''}"><label>선택한 코스<select name="planCourse"><optgroup label="북한산 정상·성곽 코스">${bukhansanCourses.map(c=>'<option value="'+c.id+'" '+(c.id===value?'selected':'')+'>'+c.name+' · 편도 '+c.km+'km</option>').join('')}</optgroup><optgroup label="기존 둘레길·대표 코스">${courseMountains.map(x=>'<option value="legacy:'+x.id+'" '+('legacy:'+x.id===value?'selected':'')+'>'+x.name+' · '+x.course+'</option>').join('')}</optgroup></select></label><div id="plan-choice-context">${planChoiceContext(choice)}</div><label>일정 이름<input name="title" maxlength="80" data-auto-value="${e(m.name+' '+(option?.name||'')+' 함께 걸어요')}" value="${e(m.name+' '+(option?.name||'')+' 함께 걸어요')}" required></label><div class="form-grid"><label>날짜<input type="date" name="date" required></label><label>시간<input type="time" name="time" value="09:00" required></label></div><label>만나는 장소<input name="place" data-auto-value="${e(choice.courseSnapshot?.start||'')}" value="${e(choice.courseSnapshot?.start||'')}" maxlength="120" placeholder="예: 역 1번 출구 앞 (개인 주소 입력 금지)" required></label><button class="primary wide">일정 만들기</button><p class="form-error" id="form-error" role="alert"></p></form>`);});}
function reviewDialog(id,existing){if(!mountains.some(m=>m.id===id))throw Error('산을 확인해 주세요.');login(()=>{const storage=reviewStorageFor(backend,id,existing);photoGeneration++;reviewPhotos=existing?.photos?[...existing.photos]:[];showDialog(`<span class="eyebrow">TRAIL STORIES</span><h2>${mountains.find(m=>m.id===id)?.name} 산행 이야기</h2><form id="review-form" data-storage="${storage}" data-mountain="${id}" data-edit="${existing?.id||''}" data-draft-id="${storage==='server'?serverDraftId():''}" data-revision="${e(existing?.revision||'')}"><label>별점<select name="rating">${[5,4,3,2,1].map(n=>`<option value="${n}" ${existing?.rating==n?'selected':''}>${'★'.repeat(n)}</option>`).join('')}</select></label><label>후기<textarea name="text" rows="4" maxlength="1000" required placeholder="다음 등산객에게 도움이 될 이야기를 남겨 주세요.">${e(existing?.text||'')}</textarea></label><div id="photo-preview">${reviewPhotoPreview()}</div><label>사진 추가 (최대 3장)<input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><p class="muted" id="photo-status">${reviewPhotos.length}장 선택 · ${storage==='server'?"후기·사진은 서버에 공개되어 로그인하지 않은 사람도 볼 수 있습니다. 얼굴·차량번호·집 주소가 드러나지 않는지 확인해 주세요.":"이 기기에만 보관하며 다른 휴대폰에는 공유되지 않습니다."}</p><button type="button" class="small-link" data-action="clear-photos">첨부 사진 비우기</button><button class="primary wide">${storage==='server'?'후기·사진 공개하기':'후기 저장'}</button></form>`);});}
// 3. 실제 GPS 수신. 네이티브 앱에서는 운영체제 위치 서비스, 브라우저에서는 geolocation 사용.
function locate(){fixStatus='현재 위치를 확인하고 있어요.';toast(fixStatus);if(nativeCall('locate'))return;if(!navigator.geolocation){toast('이 환경에서는 위치 정보를 사용할 수 없어요.');return;}navigator.geolocation.getCurrentPosition(p=>onFix({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,time:p.timestamp}),()=>toast('위치를 확인하지 못했어요. 권한을 확인하거나 지역 검색을 이용하세요.'),{enableHighAccuracy:true,timeout:15000});}
function onFix(fix, deferUpdate = false) {
    if (!validFix(fix)) { fixStatus = '위치 정확도가 낮아 다음 GPS 신호를 기다립니다.'; if (!deferUpdate) updateRecording(); return false; }
    if (!Number.isFinite(fix.time) || fix.time < Date.now() - 86400000 || fix.time > Date.now() + 10000) return false;
    if (!location || fix.time >= (location.time || 0)) location = { lat: fix.lat, lng: fix.lng, time: fix.time };
    fixStatus = `GPS 수신 중 · 정확도 약 ${Math.round(fix.accuracy)}m`;
    let changed = false;
    if (active) {
      changed = appendFix(active, fix);
      active.deviation = nextDeviation(active.deviation, fix, active.routeSegments, active.alertsEnabled);
      if (active.deviation.alert) {
        toast('선택 경로에서 벗어났을 수 있어요. 현재 위치와 주변을 확인해 주세요.');
        // 네이티브는 서비스에서 별도 판정합니다. 브라우저에서만 화면 알림/기기 알림을 보냅니다.
        if (!nativeAndroid() && !nativeIOS() && globalThis.Notification?.permission === 'granted') new Notification('산길따라 · 경로 확인', { body: '가져온 경로에서 벗어났을 수 있어요. 주변과 위치를 확인해 주세요.' });
      }
      state.activeSession = active;
      if (!deferUpdate && changed && !persist()) fixStatus = '저장 공간이 부족합니다. 기록을 종료하고 내보내 주세요.';
    }
    if (!deferUpdate) {
      updateRecording();
      if (current === 'home') renderCards();
    }
    return changed;
  }
globalThis.onTrailLocation=onFix;
globalThis.onTrailLocations = fixes => {
  if (!Array.isArray(fixes) || !fixes.length) return;
  let changed = false;
  for (const fix of fixes) if (onFix(fix, true)) changed = true;
  if (changed && !persist()) fixStatus = '저장 공간이 부족합니다. 기록을 종료하고 내보내 주세요.';
  updateRecording();
  if (current === 'home') renderCards();
};
globalThis.onTrailRecovery = (fixes, sessionId) => {
  if (sessionId !== recoverySessionId || active?.id !== sessionId) return;
  clearTimeout(recoveryTimer);
  recoverySessionId = null;
  if (!Array.isArray(fixes)) { toast('기기에 남은 GPS 기록을 읽지 못했습니다.'); return; }
  globalThis.onTrailLocations(fixes);
  finish();
};
globalThis.onTrailError=message=>{fixStatus=String(message);toast(fixStatus);updateRecording();};
function updateRecording() {
    if (current !== 'map') return;
    const elapsed = active ? Math.max(0, Math.floor((Date.now() - active.startedAt) / 1000)) : 0;
    $('#live-time').textContent = [Math.floor(elapsed / 3600), Math.floor(elapsed / 60) % 60, elapsed % 60].map(n => String(n).padStart(2, '0')).join(':');
    $('#live-distance').textContent = (active?.km || 0).toFixed(2);
    $('#gps-status').textContent = recordingMode==='record-only'?fixStatus:chosenCourse(selected.id)?'경로 확인이 끝나면 GPS 안내를 이용할 수 있어요.':fixStatus;
    $('#gps-coordinate').textContent = location ? `현재 좌표 ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}` : '';
    if(!mapInteractionActive()) $('#live-map').innerHTML=geoMap(recordingMode==='record-only'?null:routeFor(selected.id),active?.points||[],location,{...mapOptions(selected,'live'),recordOnly:recordingMode==='record-only'});
    $('#deviation-status').textContent = active?.alertsEnabled ? (active.deviation?.distance == null ? '이탈 감지: GPS 신호 대기' : `선택 경로까지 약 ${active.deviation.distance}m${active.deviation.outside ? ' · 경로 확인 필요' : ''}`) : '이탈 감지: 사용 안 함';
  }
function start() {
    if(recordingMode==='record-only'){toast('위치 기록 시작 버튼을 이용해 주세요.');return;}
    if(!courseMountains.some(m=>m.id===selected.id)){toast('이 산은 현재 공개자료 탐색 단계입니다.');return;}
    if(chosenCourse(selected.id)){toast('선택한 코스의 경로 검증이 끝나기 전에는 GPS 안내를 시작할 수 없어요.');return;}
    const alertsEnabled = $('#deviation-enabled')?.checked || false;
    login(async () => {
      if (active || state.activeSession) { toast('이전 산행을 먼저 이어가거나 종료해 주세요.'); return; }
      active = { id: uid(), userId: state.user.id, mountainId: selected.id, courseId: selected.courseId, startedAt: Date.now(), points: [], km: 0, alertsEnabled, routeSegments: routeFor(selected.id)?.segments || [], deviation: null };
      state.activeSession = active;
      if (!save()) { active = null; state.activeSession = null; return; }
      if (alertsEnabled && !nativeAndroid() && !nativeIOS() && 'Notification' in globalThis && Notification.permission === 'default') await Notification.requestPermission();
      beginGPS(false);
    });
  }
function finish(){if(!active)return;if(active.mode==='record-only'){showDialog('<h2>위치 기록을 저장할까요?</h2><p>'+active.km.toFixed(2)+'km · GPS '+active.points.length+'개 지점</p><p>완주 판정 없이 이동 기록으로 저장합니다.</p><form id="finish-form"><button class="primary wide">위치 기록 종료하고 저장</button></form>');return;}showDialog(`<span class="eyebrow">WELL WALKED</span><h2>오늘도 수고했어요.</h2><p>${active.km.toFixed(2)}km · GPS ${active.points.length}개 지점이 기록되었습니다.</p><form id="finish-form"><label class="checkbox"><input type="checkbox" name="complete"> 선택한 코스를 완주했어요.</label><p class="muted">완주 여부는 직접 확인합니다. GPS만으로 판정하지 않습니다.</p><button class="primary wide">산행 종료하고 저장</button></form>`);}
async function saveCourse(id) {
    if (!state.saved.includes(id)) { state.saved.push(id); if (!save()) { state.saved = state.saved.filter(x => x !== id); return; } }
    let cached = Boolean(nativeAndroid() || nativeIOS());
    try {
      if ('caches' in globalThis && !cached) {
        const names = await caches.keys();
        for (const name of names.filter(n => n.startsWith('seoul-trail-'))) {
          const cache=await caches.open(name);
          const checks=await Promise.all(['index.html','js/map-database.js','js/offline-map.js','js/map-geometry.js'].map(file=>cache.match(new URL(file,globalThis.location.href))));
          if(checks.every(Boolean))cached=true;
        }
      }
    } catch { cached = false; }
    toast(`${routeFor(id) ? '코스와 경로 선택을 저장했어요.' : '코스 정보를 저장했어요. 이 산의 기본 경로는 없습니다.'} ${cached ? '서울 배경지도 오프라인 준비됨.' : '배경지도 캐시가 아직 준비되지 않았어요. 온라인에서 다시 확인해 주세요.'}`);
    if ($('#dialog').open) detail(mountains.find(m => m.id === id)); else render();
  }
async function sharePlan(id) {
    const p = state.plans.find(x => x.id === id);
    if (!p) return;
    if(p.courseId&&p.storage!=='server'){showDialog(`<h2>코스 일정 코드 공유</h2><p>산길따라 0.8.12 이상 앱에서 ‘함께 가요 → 공유 일정 가져오기’로 아래 코드를 입력하세요. 참가 응답은 기기 간 합쳐지지 않습니다.</p><label>일정 코드<textarea rows="5" readonly>${e(encodePlan(p))}</textarea></label><button class="primary wide" data-action="copy-plan-code">코드 복사</button>`);return;}
    const base = new URL(serverOrigin || locationHref());
    base.hash = p.storage === 'server' ? 'shared/' + id : 'plan/' + encodePlan(p);
    const url = base.href;
    const local = !/^https?:/.test(url) || ['127.0.0.1', 'localhost', 'appassets.androidplatform.net'].includes(base.hostname);
    showDialog(`<h2>일정 공유</h2><p>${local ? '현재 주소는 같은 PC에서만 열립니다. 다른 기기와 공유하려면 공개 HTTPS 서버가 필요합니다.' : '링크를 받은 사람이 일정을 확인할 수 있습니다.'}</p><label>공유 링크<textarea rows="3" readonly>${e(url)}</textarea></label>${p.storage !== 'server' ? `<label>다른 기기에서 가져올 코드<textarea rows="3" readonly>${e(encodePlan(p))}</textarea></label>` : ''}<button class="primary wide" data-action="copy-share" data-id="${e(id)}">링크 복사</button>`);
  }
function locationHref(){return globalThis.location.href;}
// 4. 버튼의 data-action 값으로 동작을 연결합니다. HTML에 새 버튼을 넣으면 이곳에 동작 추가.

function updateNationalRouteBrowser(){const m=nationalMountain(nationalId),target=document.querySelector('#national-route-browser');if(current!=='national'||!m||!target)return;target.innerHTML=nationalRouteCards(m.name,nationalRouteSelections[nationalId]||'',{...(nationalRouteOptions[nationalId]||{}),favorites:nationalRouteMemoryFor(state).favorites});}
function updateRecordLibrary(){if(current!=='my')return;const target=document.querySelector('#record-library-results');if(target)target.innerHTML=recordLibraryResults(state.records,mountains,recordFilters);}
document.addEventListener('input',event=>{if(event.target.id==='record-search'){recordFilters={...recordFilters,query:event.target.value.slice(0,100),limit:24};updateRecordLibrary();}if(event.target.id==='search'){query=event.target.value;discoveryLimit=24;renderCards();}if(event.target.id==='national-route-search'&&current==='national'){nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),query:event.target.value.slice(0,100),limit:12};updateNationalRouteBrowser();}});

// 5. 입력 양식 저장. 데이터는 store.js의 persist()를 통해 현재 기기에 저장합니다.

$('#dialog').addEventListener('click',event=>{if(event.target===$('#dialog'))closeDialog();});
window.addEventListener('hashchange',route);window.addEventListener('online',connection);window.addEventListener('offline',connection);
window.addEventListener('beforeunload',event=>{if(active){event.preventDefault();event.returnValue='';}});
function connection() {
  $('#connection').textContent = !navigator.onLine ? '오프라인' : (backend.available ? '서버 연결' : '기기 저장');
  $('#connection').classList.toggle('offline', !navigator.onLine);
}
if('serviceWorker'in navigator && /^https?:/.test(globalThis.location.protocol) && !nativeAndroid()&&!nativeIOS())navigator.serviceWorker.register('./sw.js').catch(()=>toast('오프라인 캐시를 준비하지 못했어요. 서버 실행 상태를 확인해 주세요.'));


// 기기 내 산행 기록은 계정마다 구분합니다. 서버로 위치 이력을 자동 전송하지 않습니다.
function switchUser(user) {
  recordFilters={query:'',month:'all',mode:'all',sort:'recent',limit:24};
  state.journals ||= {};
  const previous = state.user?.id || 'guest';
  state.journals[previous] = { records: state.records, favorites: state.favorites, profile: state.profile };
  if (previous !== (user?.id || 'guest')) {
    backupGeneration++;pendingBackup=null;
    pendingNationalBackup=null;nationalBackupGeneration++;
    const journal = state.journals[user?.id || 'guest'];
    state.records = journal?.records || [];
    state.favorites = journal?.favorites || [];
    state.profile = journal?.profile || { experience: 1, fitness: 1, minutes: 180, transport: 'transit' };
  }
  state.user = user;
  save();
}

async function refreshServer({includeReviews=true}={}) {
  if (!backend.available || !navigator.onLine) return;
  if(includeReviews){const reviews=await apiRequest('reviews');state.reviews=[...state.reviews.filter(r=>r.storage!=='server'),...reviews.reviews];reviewPages.clear();}
  let serverPlans = [];
  if (backend.user) serverPlans = (await apiRequest('plans')).plans;
  if (sharedPlanId) {
    const shared = (await apiRequest('plans/' + sharedPlanId)).plan;
    if (!serverPlans.some(p => p.id === shared.id)) serverPlans.push(shared);
  }
  state.plans = [...state.plans.filter(p => p.storage !== 'server'), ...serverPlans];
  save();
  if (current === 'plans') render();
  if (detailId && isDetailVisible(detailId,'reviews')) detail(mountains.find(m => m.id === detailId));
}

function beginGPS(resume) {
  fixStatus = 'GPS 신호를 기다립니다. 위치 권한을 확인해 주세요.';
  const handled = nativeCall('start', {
    resume, startedAt: active.startedAt, alertsEnabled: active.mode==='record-only'?false:active.alertsEnabled,
    routeSegments: active.mode==='record-only'?[]:active.routeSegments || []
  });
  if (!handled) {
    if (navigator.geolocation) watch = navigator.geolocation.watchPosition(
      p => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, time: p.timestamp }),
      () => globalThis.onTrailError('GPS를 수신하지 못했습니다. 위치 권한과 기기 설정을 확인해 주세요.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    else globalThis.onTrailError('이 환경에서는 GPS를 사용할 수 없습니다.');
  }
  clearInterval(timer);
  timer = setInterval(updateRecording, 1000);
  render();
}

function routeImportDialog(id) {
  if (active || state.activeSession) { toast('진행 중인 산행을 저장한 뒤 경로를 가져와 주세요.'); return; }
  const mountain = mountains.find(m => m.id === id);
  showDialog(`<span class="eyebrow">YOUR ROUTE, OFFLINE</span><h2>${e(mountain.name)} GPX 경로 가져오기</h2>
    <p>파일은 이 기기에서 읽고 저장합니다. 서울 8개 산 주변 배경지도와 함께 표시하며 실시간 통제 정보는 포함하지 않습니다.</p>
    <form id="route-import-form" data-mountain="${id}"><label>경로 이름<input name="routeName" required maxlength="80" value="${e(mountain.name)} 내 경로"></label>
    <label>GPX 파일 (3MB 이하)<input name="gpx" type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" required></label>
    <label class="checkbox"><input type="checkbox" name="confirmed" required>직접 확보한 경로이며 출처와 이용 조건을 확인했습니다.</label>
    <p class="muted">가져온 경로는 공식 검증 경로로 표시하지 않습니다. 여러 구간은 임의의 직선으로 연결하지 않습니다.</p>
    <button class="primary wide">경로 미리 보기</button><p id="form-error" class="form-error" role="alert"></p></form>`);
}

function previewImportedRoute(mountain, route) {
  const nearest = route.segments.reduce((distance, segment) =>
    segment.reduce((minimum, point) => Math.min(minimum, distanceKm(mountain, point)), distance), Infinity);
  const warning = nearest > 3
    ? `<p role="alert">가장 가까운 경로 지점도 산의 대표 위치에서 직선으로 약 ${nearest.toFixed(1)}km 떨어져 있습니다. 선택한 산과 파일이 맞는지 확인해 주세요.</p>` : '';
  showDialog(`<span class="eyebrow">GPX</span><h2>${e(mountain.name)} 경로 확인</h2>
    <p>${e(route.name)} · ${route.km.toFixed(2)}km · ${route.segments.length}개 구간 · ${route.count}개 좌표</p>
    ${warning}${geoMap(route, [], null, { ...mapOptions(mountain, 'gpx-preview'), resetView: true })}
    <p>공식 코스 안내와 출발·도착 위치를 비교해 주세요. ${state.routes[mountain.id] ? '저장하면 이 산에 가져왔던 경로를 교체합니다.' : '저장하면 이 산의 사용자 경로로 표시합니다.'}</p>
    <form id="route-confirm-form"><button class="primary wide">이 경로 저장</button><button type="button" class="outline wide" data-action="import-route" data-id="${mountain.id}">다른 파일 선택</button><p id="form-error" class="form-error" role="alert"></p></form>`);
  pendingRoute = { mountain, route, userId: state.user?.id ?? null };
}

async function handleAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action, id = button.dataset.id;
  try {
    if(action.startsWith('map-')) {changeMapView(action,button.dataset.mapId);return;}
    if(action==='use-bundled-route') {
      if(chosenCourse(id))throw Error('먼저 기존 둘레길로 전환해 주세요.');
      if(active)throw Error('산행 중에는 경로를 바꿀 수 없습니다.');
      delete state.routes[id];save();selected=mountains.find(m=>m.id===id);closeDialog();globalThis.location.hash='map';render();toast('OSM 기본 경로로 전환했어요.');return;
    }
    switch (action) {
      case 'record-more': recordFilters={...recordFilters,limit:recordFilters.limit+24};updateRecordLibrary();break;
      case 'record-filter-reset': recordFilters={query:'',month:'all',mode:'all',sort:'recent',limit:24};render();break;
      case 'release-notes': showDialog(releasePanel());break;
      case 'discovery-reset': query='';discoveryRegion='all';filter='all';discoveryLimit=24;render();document.querySelector('#search')?.focus({preventScroll:true});break;
      case 'discovery-more': discoveryLimit+=24;renderCards();break;
      case 'open-discovery': closeDialog();current='home';globalThis.location.hash='home';render();$('#discovery-controls')?.scrollIntoView({block:'start',behavior:'smooth'});break;
      case 'scroll-discovery': $('#discovery-controls')?.scrollIntoView({block:'start',behavior:'smooth'});break;
      case 'national-route-export': downloadJSON(makeNationalRouteBackup(nationalRouteMemoryFor(state)),'sangil-ttara-national-route-favorites.json');break;
      case 'national-route-import': {pendingNationalBackup=null;nationalBackupGeneration++;showDialog('<h2 class="national-backup-title">전국 경로 즐겨찾기 가져오기</h2><p>현재 '+(state.user?e(state.user.name)+' 계정':'비회원 영역')+'에 추가합니다. 기존 즐겨찾기를 지우지 않으며 계정·GPS 기록·산행 일정은 가져오지 않습니다.</p><form id="national-route-backup-file-form"><label>전국 경로 즐겨찾기 JSON (최대 256KB)<input type="file" accept=".json,application/json" required></label><button class="primary wide">파일 확인</button><p id="form-error" class="form-error" role="alert"></p></form>');break;}
      case 'trip-preparation-reset': {const m=nationalMountain(id);if(!m)break;const owner=state.user?.id||'guest',before=state.tripPreparation;const next={...before,[owner]:{...(before?.[owner]||{})}};delete next[owner][id];state.tripPreparation=next;if(!save()){state.tripPreparation=before;break;}const top=window.scrollY;render();window.scrollTo(0,top);toast('이 산의 준비 체크를 초기화했어요.');break;}
      case 'national-section': {if(current!=='national')break;const allowed=['official-course-comparison','official-course-review','national-gpx-section','national-reference-section','national-transport-section','national-intro-section','national-preparation-section','national-review-panel','national-facilities-section'];if(!allowed.includes(button.dataset.section))break;const section=document.getElementById(button.dataset.section);if(section){if(section.tagName==='DETAILS')section.open=true;section.scrollIntoView({block:'start',behavior:'smooth'});section.focus({preventScroll:true});}else toast('이 산의 주변 경로 자료는 아직 준비 중입니다.');break;}
      case 'national-official-compare': {const m=nationalMountain(nationalId);if(current!=='national'||!m)break;const options=nationalRouteOptions[nationalId]||{};const compared=toggleOfficialCourseComparison(m.name,options.officialCompared||[],id);nationalRouteOptions[nationalId]={...options,officialCompared:compared};const top=window.scrollY;render();if(compared.length>=2){document.querySelector('#official-course-comparison')?.scrollIntoView({block:'start',behavior:'smooth'});document.querySelector('#official-course-comparison')?.focus({preventScroll:true});}else window.scrollTo(0,top);break;}
      case 'national-official-clear': {if(current!=='national')break;nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),officialCompared:[]};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-gpx-select': {const m=nationalMountain(nationalId);if(current!=='national'||!m||!nationalRoutesFor(m.name).some(r=>r.id===id))throw Error('이 산의 경로를 선택해 주세요.');nationalRouteSelections[nationalId]=id;render();document.querySelector('#national-route-preview')?.scrollIntoView({block:'start',behavior:'smooth'});document.querySelector('#national-route-preview')?.focus({preventScroll:true});break;}
      case 'national-gpx-reset': {const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,query:'',distance:'all',scope:'all',limit:12};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-gpx-more': {const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,limit:Math.min(120,(options.limit||12)+12)};updateNationalRouteBrowser();break;}
      case 'national-gpx-favorite': {if(saveNationalRouteMemory(toggleNationalRouteFavorite(nationalRouteMemoryFor(state),id))){const top=window.scrollY;render();window.scrollTo(0,top);toast(nationalRouteMemoryFor(state).favorites.includes(id)?'이 기기의 전국 경로 즐겨찾기에 저장했어요.':'전국 경로 즐겨찾기를 해제했어요.');}break;}
      case 'national-saved-more': savedRouteLimit+=12;render();break;
      case 'open-national-route': {const route=nationalRouteById(id);if(!route)throw Error('저장한 경로를 찾지 못했어요.');nationalId=routeMountainId(route);nationalRouteSelections[nationalId]=id;current='national';closeDialog();globalThis.location.hash='mountain/'+nationalId;render();break;}
      case 'national-facility-kind': {if(current!=='national'||!['all','restaurant','cafe','parking','toilets'].includes(button.dataset.kind))break;const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,facility:{...(options.facility||{}),kind:button.dataset.kind,open:true,limit:6}};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-facility-more': {const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,facility:{...(options.facility||{}),open:true,limit:Math.min(30,(options.facility?.limit||6)+6)}};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-gpx-compare': {const m=nationalMountain(nationalId);if(current!=='national'||!m)throw Error('먼저 산 상세를 열어주세요.');const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,compared:toggleNationalRouteComparison(m.name,options.compared||[],id)};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-gpx-clear': {if(current!=='national')break;nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),compared:[]};const top=window.scrollY;render();window.scrollTo(0,top);break;}
      case 'national-compare': {const mountainId=button.dataset.mountain;const m=nationalMountain(mountainId);if(!m?.referenceCourses.some(c=>c.id===id))throw Error('참고 코스를 찾지 못했습니다.');const ids=nationalCompared[mountainId]||[];if(ids.includes(id))nationalCompared[mountainId]=ids.filter(value=>value!==id);else{if(ids.length>=3)throw Error('참고 코스는 최대 3개를 비교할 수 있어요.');nationalCompared[mountainId]=[...ids,id];}render();break;}
      case 'open-courses': closeDialog();current='courses';globalThis.location.hash='courses';render();break;
      case 'course-facility-filter': courseFacilityOptions.kind=button.dataset.kind;render();break;
      case 'course-facility-focus': focusMapFacility('course-area-'+courseInfoId,facilityById(id));document.querySelector('[data-map-view="course-area-'+courseInfoId+'"]')?.scrollIntoView({block:'center',behavior:'smooth'});break;
      case 'course-favorite': if(saveCourseMemory(toggleCourseFavorite(courseMemoryFor(state),id))){render();toast(courseMemoryFor(state).favorites.includes(id)?'코스 즐겨찾기에 추가했어요.':'코스 즐겨찾기를 해제했어요.');}break;
      case 'clear-course-recent': showDialog('<h2>최근 본 코스 목록을 비울까요?</h2><p>즐겨찾기와 산행 기록은 유지됩니다.</p><button class="primary wide" data-action="confirm-clear-course-recent">최근 본 목록만 비우기</button>');break;
      case 'confirm-clear-course-recent': if(saveCourseMemory({...courseMemoryFor(state),recent:[]})){closeDialog();render();}break;
      case 'course-filter': courseType=button.dataset.filter;render();break;
      case 'compare-toggle': comparedCourses=toggleCompared(comparedCourses,id);render();toast(comparedCourses.length+'개 코스를 비교에 담았어요.');break;
      case 'compare-open': if(comparedCourses.length<2)throw Error('2개 이상 코스를 골라주세요.');globalThis.location.hash='compare';break;
      case 'choose-course': {
        if(active||state.activeSession)throw Error('진행 중인 산행을 저장한 뒤 코스를 바꿔주세요.');
        const choice=bukhansanCourses.find(c=>c.id===id);if(!choice)throw Error('코스를 찾지 못했어요.');
        const before=state.courseSelections[choice.mountainId];state.courseSelections[choice.mountainId]=choice.id;
        if(!save()){if(before)state.courseSelections[choice.mountainId]=before;else delete state.courseSelections[choice.mountainId];break;}
        recordingMode='guided';selected=mountains.find(m=>m.id===choice.mountainId);closeDialog();globalThis.location.hash='map';render();toast(choice.name+'를 선택했어요. GPS 경로는 준비 중입니다.');break;
      }
      case 'reset-course': {
        if(active||state.activeSession)throw Error('산행을 저장한 뒤 코스를 바꿔주세요.');
        const before=state.courseSelections[id];delete state.courseSelections[id];if(!save()){state.courseSelections[id]=before;break;}render();break;
      }
      case 'legacy-course': detailTab='course';detail(mountains.find(m=>m.id===id));break;
      case 'national-reviews': {const panel=document.querySelector('#national-review-panel');if(panel){panel.scrollIntoView({block:'start'});panel.focus({preventScroll:true});}break;}
      case 'reviews-more': await refreshMountainReviews(id,true);break;
      case 'reviews-refresh': await refreshMountainReviews(id,false);break;
      case 'remove-photo': {const index=Number(button.dataset.index);if(Number.isInteger(index)&&index>=0&&index<reviewPhotos.length){photoGeneration++;reviewPhotos.splice(index,1);updateReviewPhotos();}break;}
      case 'facility-filter': facilityOptions.kind=button.dataset.kind;detail(mountains.find(m=>m.id===detailId));break;
      case 'facility-focus': focusMapFacility('facilities-'+detailId,facilityById(id));$('#dialog [data-map-view]')?.scrollIntoView({block:'center',behavior:'smooth'});break;
      case 'notices-refresh': refreshNotices(mountains.find(m=>m.id===id)); break;
      case 'weather-refresh': refreshWeather(mountains.find(m=>m.id===id)); break;
      case 'server-status':
        showDialog(`<span class="eyebrow">CONNECTION</span><h2>${backend.available ? '서버에 연결되어 있어요' : '현재 기기 저장 모드예요'}</h2><p>${serverOrigin ? '앱의 지정 서버: ' + e(serverOrigin) : (nativeAndroid() || nativeIOS()) ? '공유 서버 주소가 아직 준비되지 않았습니다. 지도와 산행 기록은 이 기기에서 이용할 수 있습니다.' : '같은 주소의 미리보기 서버에 연결합니다.'}</p>${backend.error ? `<p class="form-error">${e(backend.error)}</p>` : ''}<p>서버에 저장한 일정·후기와 기기 GPS 기록은 구분해서 보관합니다. 기기 자료를 서버로 자동 업로드하지 않습니다.</p><button class="primary wide" data-action="refresh-server">연결 다시 확인</button>`); break;
      case 'close': pendingBackup = null;pendingNationalBackup=null;nationalBackupGeneration++; closeDialog(); break;
      case 'account':
        accountDialog();
        break;
      case 'password-dialog':
        showDialog(`<h2>비밀번호 변경</h2><p>변경하면 다른 기기의 로그인도 해제됩니다.</p><form id="password-form"><label>현재 비밀번호<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><label>새 비밀번호<input name="newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>새 비밀번호 확인<input name="repeat" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><button class="primary wide">비밀번호 변경</button><p id="form-error" class="form-error" role="alert"></p></form>`); break;
      case 'delete-account-dialog':
        if (active || state.activeSession) throw Error('진행 중인 산행을 저장한 뒤 계정을 관리해 주세요.');
        showDialog(`<h2>서버 계정 탈퇴</h2><p>계정과 작성한 일정·후기·사진·참가 응답이 삭제되며 복구할 수 없습니다. 먼저 내 자료를 내보내세요. 다른 기기에 저장한 GPS 기록은 별도로 남습니다.</p><form id="delete-account-form"><label>현재 비밀번호<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><label>확인 문구<input name="confirm" placeholder="탈퇴" required></label><label class="checkbox"><input name="removeLocal" type="checkbox">이 기기에 남은 해당 계정의 기록·즐겨찾기도 삭제</label><button class="primary wide">계정과 서버 자료 삭제</button><p id="form-error" class="form-error" role="alert"></p></form>`); break;
      case 'export-account': {
        const data=await apiRequest('account/export');
        showDialog(`<span class="eyebrow">YOUR SERVER ARCHIVE</span><h2>서버 자료 보관하기</h2><p>일정 ${data.plans.length}개 · 후기 ${data.reviews.length}개 · 참가 응답 ${data.responses.length}개</p><p>전체 요약에는 사진 주소만 포함됩니다. 사진 원본을 함께 보관하려면 아래 후기별 파일도 저장하세요. 계정 탈퇴·후기 삭제 후에는 사진 주소로 볼 수 없습니다.</p><button class="primary wide" data-action="export-account-summary">전체 요약 저장</button><div class="archive-reviews">${data.reviews.map(review=>`<button class="outline wide" data-action="export-review" data-id="${review.id}">${e(mountains.find(m=>m.id===review.mountainId)?.name||'산행')} · ${e(review.date)} · 사진 ${(review.photos||[]).length}장 포함 저장</button>`).join('')||'<p>내가 작성한 후기가 없습니다.</p>'}</div><p class="muted">개인 보관용 JSON입니다. 서버로 다시 가져오는 기능은 포함하지 않습니다.</p>`);break;
      }
      case 'export-account-summary': downloadJSON(await apiRequest('account/export'), 'sangil-ttara-account-summary.json'); break;
      case 'export-review': downloadJSON(await apiRequest('account/export/reviews/'+id), 'sangil-ttara-review-'+id+'.json'); break;
      case 'logout':
        if (active || (state.activeSession && state.activeSession.userId === state.user?.id)) { toast('진행 중인 산행을 저장한 뒤 로그아웃해 주세요.'); return; }
        if (backend.available) { await apiRequest('auth/logout', 'POST', {}); backend.user = null; }
        switchUser(null); closeDialog(); await refreshServer(); render(); break;
      case 'locate': locate(); break;
      case 'recommend': recommendDialog(); break;
      case 'filter': filter = button.dataset.filter; render(); break;
      case 'official-detail': if(!nationalMountain(id))break;closeDialog();globalThis.location.hash='mountain/'+id;break;
      case 'detail': if(id==='bukhansan'&&!active){closeDialog();globalThis.location.hash='courses';break;} detailTab = 'course'; detail(mountains.find(m => m.id === id)); break;
      case 'detail-tab': detailTab = button.dataset.tab; detail(mountains.find(m => m.id === detailId)); break;
      case 'favorite': {
        if(!mountains.some(m=>m.id===id))break;const before=state.favorites;state.favorites = before.includes(id) ? before.filter(x => x !== id) : [...before, id];
        if(!save()){state.favorites=before;break;}render();break;}
      case 'select':
        if(!courseMountains.some(m=>m.id===id))throw Error('이 산은 현재 공개자료 탐색 단계입니다. GPS 산행 준비는 아직 제공하지 않습니다.');
        if ((active||state.activeSession) && (selected.id !== id||chosenCourse(id))) { toast('기록 중에는 코스를 바꿀 수 없어요.'); return; }
        const previousChoice=state.courseSelections[id];delete state.courseSelections[id];if(!save()){if(previousChoice)state.courseSelections[id]=previousChoice;break;}recordingMode='guided';selected = mountains.find(m => m.id === id); closeDialog(); globalThis.location.hash = 'map'; render(); break;
      case 'save-course': if(!courseMountains.some(m=>m.id===id))throw Error('이 산의 오프라인 코스 저장은 준비 중입니다.');if(chosenCourse(id))throw Error('이 코스의 경로 저장은 준비 중입니다.');await saveCourse(id); break;
      case 'remove-save': state.saved = state.saved.filter(x => x !== id); save(); render(); break;
      case 'import-route': if(!courseMountains.some(m=>m.id===id))throw Error('이 산의 앱 지도 연결은 준비 중입니다.');if(chosenCourse(id))throw Error('기존 둘레길로 전환한 뒤 해당 경로를 가져와 주세요.');routeImportDialog(id); break;
      case 'plan': planDialog(id,button.dataset.courseId); break;
      case 'review': reviewDialog(id); break;
      case 'edit-review': {
        const review = state.reviews.find(r => r.id === id);
        if (review?.userId === state.user?.id) reviewDialog(review.mountainId, review);
        break;
      }
      case 'delete-review':
        showDialog(`<h2>후기와 사진을 삭제할까요?</h2><p>삭제하면 복구할 수 없습니다.</p><button class="primary wide" data-action="confirm-delete-review" data-id="${e(id)}">후기와 사진 삭제</button>`);break;
      case 'confirm-delete-review': {
        const review = state.reviews.find(r => r.id === id);
        if (review?.userId !== state.user?.id) return;
        if (review.storage === 'server') await apiRequest('reviews/' + id, 'DELETE', {});
        state.reviews = state.reviews.filter(r => r.id !== id);reviewPages.delete(review.mountainId);save();detail(mountains.find(m => m.id === review.mountainId));break;
      }
      case 'clear-photos': photoGeneration++;reviewPhotos=[];$('#photo-input').value='';updateReviewPhotos();break;
      case 'record-only': {if(active||state.activeSession)throw Error('진행 중인 기록을 먼저 저장해 주세요.');const mountain=recordingMountain(id);if(!mountain)throw Error('기록할 산을 선택해 주세요.');selected=mountain;recordingMode='record-only';closeDialog();current='map';globalThis.location.hash='map';render();break;}
      case 'start-record-only': if(recordingMode==='record-only')startLocationRecording();break;
      case 'guided-map': if(active||state.activeSession)throw Error('진행 중인 위치 기록을 먼저 저장해 주세요.');recordingMode='guided';if(!courseMountains.some(m=>m.id===selected.id))selected=courseMountains[0];render();break;
      case 'start': start(); break;
      case 'finish':
        if (recoverySessionId) { toast('기기에 남은 GPS 기록을 확인 중입니다.'); break; }
        finish(); break;
      case 'resume-session':
      case 'recover-finish': {
        const session = state.activeSession;
        if (!session) return;
        if (!state.user || (session.userId && session.userId !== state.user.id)) { toast('기록을 시작한 계정으로 로그인해 주세요.'); return; }
        active = enforceRecordingMode(session);state.activeSession=active;recordingMode=active.mode==='record-only'?'record-only':'guided';
        if(recordingMode!=='record-only')delete state.courseSelections[session.mountainId];
        selected = mountains.find(m => m.id === session.mountainId) || selected;
        if (action === 'resume-session') beginGPS(true);
        else {
          render();
          recoverySessionId = session.id;
          if (nativeCall('replay-gps', { sessionId: session.id })) {
            recoveryTimer = setTimeout(() => {
              recoverySessionId = null;
              toast('기기에 남은 GPS 기록을 확인하지 못했습니다. 현재 기록은 유지됩니다.');
            }, 5000);
          } else {
            recoverySessionId = null;
            finish();
          }
        }
        break;
      }
      case 'respond': login(async () => {
        try {
          const plan = state.plans.find(p => p.id === id);
          if (plan.storage === 'server') {
            const result = await apiRequest('plans/' + id + '/response', 'POST', { status: button.dataset.status });
            state.plans = state.plans.map(p => p.id === id ? result.plan : p);
          } else {
            plan.responses = (plan.responses || []).filter(r => r.userId !== state.user.id);
            plan.responses.push({ userId: state.user.id, name: state.user.name, status: button.dataset.status });
          }
          save(); closeDialog(); render();
        } catch (error) { toast(error.message); }
      }); break;
      case 'share': await sharePlan(id); break;
      case 'copy-plan-code': {try{await navigator.clipboard.writeText($('#dialog textarea').value);toast('일정 코드를 복사했어요.');}catch{toast('코드 칸을 길게 눌러 복사해 주세요.');}break;}
      case 'copy-share': {
        const textarea = $('#dialog textarea');
        await navigator.clipboard.writeText(textarea.value); toast('링크를 복사했어요.'); break;
      }
      case 'delete-plan':
        showDialog(`<h2>일정을 삭제할까요?</h2><p>이 일정과 참가 응답이 삭제됩니다.</p><button class="primary wide" data-action="confirm-delete-plan" data-id="${e(id)}">삭제하기</button>`); break;
      case 'confirm-delete-plan': {
        const plan = state.plans.find(p => p.id === id);
        if (plan?.storage === 'server') await apiRequest('plans/' + id, 'DELETE', {});
        state.plans = state.plans.filter(p => p.id !== id); save(); closeDialog(); render(); break;
      }
      case 'delete-record':
        showDialog(`<h2>산행 기록을 삭제할까요?</h2><p>이 기기의 현재 계정에서 삭제됩니다. 보관하려면 먼저 기록을 내보내 주세요.</p><button class="primary wide" data-action="confirm-delete-record" data-id="${e(id)}">이 기록 삭제</button>`); break;
      case 'confirm-delete-record': {
        const before = state.records;
        state.records = before.filter(r => r.id !== id);
        if (!save()) { state.records = before; break; }
        closeDialog(); render(); toast('기록을 삭제했어요.'); break;
      }
      case 'record-detail': {
        const record=state.records.find(r=>r.id===id);
        if(!record)throw Error('기록을 찾을 수 없습니다.');
        showDialog(recordDetailPanel(record,mountains.find(m=>m.id===record.mountainId)?.name||'산행'));break;
      }
      case 'export-gpx': {
        const record = state.records.find(r => r.id === id);
        if (!record) throw Error('기록을 찾을 수 없습니다.');
        const name = mountains.find(m => m.id === record.mountainId)?.name || '산행 기록';
        downloadFile(recordGPX(record, name + ' · ' + record.date), `sangil-${record.mountainId}-${record.startedAt}.gpx`, 'application/gpx+xml'); break;
      }
      case 'legacy-records': {
        const legacy=state.journals?.['example-user'];
        if (!legacy) throw Error('이전 기기 기록을 찾을 수 없습니다.');
        showDialog(`<h2>이전 기기 기록 가져오기</h2><p>이 기기의 체험 모드 기록 ${legacy.records?.length || 0}개 · 즐겨찾기 ${legacy.favorites?.length || 0}개를 현재 ${state.user ? e(state.user.name) + ' 계정' : '비회원 영역'}에 복사합니다.</p><p>위치 기록은 서버에 업로드하지 않습니다. 같은 번호의 기록은 중복 추가하지 않으며 원본을 유지합니다.</p><button class="primary wide" data-action="confirm-legacy-records">확인한 기록·즐겨찾기 가져오기</button>`);break;
      }
      case 'confirm-legacy-records': {
        if (active || state.activeSession) throw Error('진행 중인 산행을 저장한 뒤 가져와 주세요.');
        const legacy=state.journals?.['example-user'];
        if (!legacy) throw Error('이전 기기 기록을 찾을 수 없습니다.');
        const records=parseRecordBackup(JSON.stringify(makeRecordBackup((legacy.records || []).map(record=>({...record,complete:record.complete === true})))),mountains);
        const merged=mergeRecordBackup(state.records,records,state.user?.id);
        const before={records:state.records,favorites:state.favorites};
        state.records=merged.records;
        state.favorites=[...new Set([...state.favorites,...(legacy.favorites || []).filter(id=>mountains.some(m=>m.id===id))])];
        if (!save()) { Object.assign(state,before);break; }
        closeDialog();render();toast('이전 기기 기록과 즐겨찾기를 가져왔어요.');break;
      }
      case 'import-records':
        if (active || state.activeSession) throw Error('진행 중인 산행을 저장한 뒤 기록을 가져와 주세요.');
        pendingBackup = null;
        showDialog(`<span class="eyebrow">YOUR TRAIL BACKUP</span><h2>산행 기록 가져오기</h2><p>산길따라에서 내보낸 JSON 기록 파일을 선택하세요. 파일을 확인한 뒤 추가할 기록 수를 보여드립니다.</p><p>현재 ${state.user ? e(state.user.name) + ' 계정' : '비회원 영역'}에 추가합니다. 기존 기록은 덮어쓰지 않으며 로그인 정보·서버 일정·후기는 가져오지 않습니다.</p><form id="backup-file-form"><label>기록 JSON 파일 (일반 16MB · 암호화 23MB)<input type="file" accept=".json,application/json" required></label><label>암호화 백업 비밀번호 (일반 JSON은 비워 두세요)<input type="password" name="backupPassword" maxlength="128" autocomplete="off"></label><button class="primary wide">파일 확인</button><p id="form-error" class="form-error" role="alert"></p></form>`); break;
      case 'refresh-server':
        await connectBackend();
        if (!backend.available) throw Error(backend.error || '공유 서버가 아직 설정되지 않았거나 연결할 수 없습니다. 기기 기록은 유지됩니다.');
        if (!active && !state.activeSession) switchUser(backend.user);
        await refreshServer(); connection(); toast('서버 정보를 확인했어요.'); break;
      case 'export-encrypted': {
        if(!encryptedBackupSupported())throw Error('이 환경에서는 암호화 백업을 사용할 수 없습니다. 최신 앱 또는 HTTPS·로컬 미리보기를 이용해 주세요.');
        showDialog('<span class="eyebrow">PRIVATE TRAIL BACKUP</span><h2>산행 기록 암호화 백업</h2><p>현재 영역의 저장된 기록만 백업합니다. 로그인 정보·일정·후기·사진과 진행 중인 기록은 포함하지 않습니다.</p><p>파일에는 비밀번호를 저장하지 않습니다. 비밀번호를 잊으면 복구할 수 없으며, 기존 기기 기록은 그대로 유지합니다.</p><form id="encrypted-export-form"><label>백업 비밀번호 (12~128자)<input name="backupPassword" type="password" minlength="12" maxlength="128" autocomplete="off" required></label><label>비밀번호 다시 입력<input name="backupRepeat" type="password" minlength="12" maxlength="128" autocomplete="off" required></label><p class="muted">다른 계정의 비밀번호를 재사용하지 말고 긴 문구를 사용하세요. 백업 파일과 비밀번호는 따로 보관하세요.</p><label class="checkbox"><input type="checkbox" name="understand" required> 비밀번호를 잊으면 복구할 수 없음을 확인했습니다.</label><button class="primary wide">암호화 파일 저장</button><p id="form-error" class="form-error" role="alert"></p></form>');break;
      }
      case 'export': {
        downloadJSON(makeRecordBackup(state.records), 'sangil-ttara-records.json'); break;
      }
      case 'import-plan': showDialog(`<h2>공유 일정 가져오기</h2><form id="import-form"><label>공유 링크 또는 기기 일정 코드<textarea name="code" rows="5" maxlength="6000" required></textarea></label><button class="primary wide">일정 열기</button><p id="form-error" class="form-error" role="alert"></p></form>`); break;
    }
  } catch (error) {
    if (error.status === 401 && !active) { backend.user = null; switchUser(null); }
    toast(error.message);
  }
}

async function handleChange(event) {
  if(current==='national'&&['national-facility-kind','national-facility-origin','national-facility-radius'].includes(event.target.id)){
    const fields={'national-facility-kind':'kind','national-facility-origin':'origin','national-facility-radius':'radius'};
    const field=fields[event.target.id],value=field==='radius'?Number(event.target.value):event.target.value;
    if(field==='kind'&&!['all','restaurant','cafe','parking','toilets'].includes(value)||field==='origin'&&!['start','end'].includes(value)||field==='radius'&&![.5,1,1.5].includes(value))return;
    const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,facility:{...(options.facility||{}),[field]:value,limit:6,open:true}};
    const top=window.scrollY;render();window.scrollTo(0,top);document.querySelector('#'+event.target.id)?.focus({preventScroll:true});return;
  }
  if(current==='my'&&['record-month','record-mode','record-sort'].includes(event.target.id)){const key={'record-month':'month','record-mode':'mode','record-sort':'sort'}[event.target.id],value=event.target.value;if(key==='mode'&&!['all','record-only','guided'].includes(value)||key==='sort'&&!['recent','oldest','distance'].includes(value)||key==='month'&&!/^(all|unknown|[0-9]{4}-[0-9]{2})$/.test(value))return;recordFilters={...recordFilters,[key]:value,limit:24};updateRecordLibrary();return;}
  if(event.target.id==='recording-mountain'){if(active||state.activeSession){event.target.value=selected.id;toast('기록 중에는 산을 바꿀 수 없습니다.');return;}const mountain=recordingMountain(event.target.value);if(mountain){selected=mountain;render();}return;}
  if(current==='national'&&['national-route-distance','national-route-scope'].includes(event.target.id)){const key=event.target.id==='national-route-distance'?'distance':'scope',value=event.target.value;if(key==='distance'&&!['all','under5','5to10','10plus'].includes(value)||key==='scope'&&!['all','favorites'].includes(value))return;nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),[key]:value,limit:12};updateNationalRouteBrowser();return;}
  if(event.target.id==='national-route-sort'&&current==='national'){const sort=event.target.value;if(!['source','short','long'].includes(sort))return;nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),sort};const top=window.scrollY;render();window.scrollTo(0,top);document.querySelector('#national-route-sort')?.focus({preventScroll:true});return;}
  if(event.target.id==='national-route-select'&&current==='national'){const m=nationalMountain(nationalId);if(!m||!nationalRoutesFor(m.name).some(r=>r.id===event.target.value))return;nationalRouteSelections[nationalId]=event.target.value;const top=window.scrollY;render();window.scrollTo(0,top);return;}
  if(event.target.id==='discovery-region'){discoveryRegion=event.target.value;discoveryLimit=24;renderCards();return;}
  if(event.target.name==='planCourse'){updatePlanChoice(event.target.closest('form'));return;}
  if(event.target.id==='course-facility-radius'){courseFacilityOptions.radius=Number(event.target.value);render();return;}
  const input = event.target;
  if(input.dataset.tripCheck){const m=nationalMountain(input.dataset.mountain);if(!m)return;const before=state.tripPreparation;state.tripPreparation=updateTripPreparation(state,m.id,input.dataset.tripCheck,input.checked);if(!save()){state.tripPreparation=before;input.checked=!input.checked;return;}const count=document.querySelector('#trip-preparation-count');if(count)count.textContent=tripPreparationFor(state,m.id).checks.length+'/'+tripPreparationItems.length;const status=document.querySelector('#trip-preparation-status');if(status)status.textContent='이 기기에 저장했어요.';return;}
  if (input.dataset.checklist) {
    const id = input.dataset.mountain;
    const items = new Set(state.checklists[id] || []);
    if (input.checked) items.add(input.dataset.checklist); else items.delete(input.dataset.checklist);
    state.checklists[id] = [...items]; save(); detail(mountains.find(m => m.id === id));
  }
  if(input.id==='facility-origin'||input.id==='facility-radius'){if(input.id==='facility-origin')facilityOptions.origin=input.value;else facilityOptions.radius=Number(input.value);detail(mountains.find(m=>m.id===detailId));return;}
  if(input.id==='course-sort'){courseSort=input.value;render();return;}
  if (input.id === 'map-course') {
    if (active) { toast('기록 중에는 코스를 바꿀 수 없어요.'); input.value = selected.id; return; }
    const candidate=courseMountains.find(m=>m.id===input.value);if(!candidate){input.value=selected.id;toast('코스가 준비된 산을 선택해 주세요.');return;}selected=candidate;render();
  }
  if(input.id==='photo-input') {
    if(input.disabled)return;
    const form=$('#review-form'),button=form.querySelector('button.primary'),generation=++photoGeneration;
    input.disabled=true;
    button.disabled=true;
    try{const photos=await prepareReviewPhotos([...input.files]);if(generation!==photoGeneration||!form.isConnected||!$('#dialog').open)return;if(reviewPhotos.length+photos.length>3)throw Error('기존 사진을 포함해 최대 3장입니다. 먼저 사진을 지워 주세요.');reviewPhotos.push(...photos);input.value='';updateReviewPhotos();}
    catch(error){if(generation===photoGeneration&&form.isConnected&&$('#dialog').open)toast(error.message);}
    finally{input.value='';input.disabled=false;if(button.isConnected)button.disabled=false;}
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const form = event.target, data = Object.fromEntries(new FormData(form));
  const submit = form.querySelector('button.primary');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  try {
    switch (form.id) {
      case 'national-route-backup-file-form': {
        const file=form.querySelector('input[type="file"]').files[0];if(!file||file.size>NATIONAL_BACKUP_MAX_BYTES)throw Error('256KB 이하의 JSON 파일을 선택해 주세요.');
        const generation=nationalBackupGeneration,owner=state.user?.id||'guest';
        const incoming=parseNationalRouteBackup(await file.text());
        if(generation!==nationalBackupGeneration||owner!==(state.user?.id||'guest')||!form.isConnected||!$('#dialog').open)throw Error('계정 또는 창이 바뀌었습니다. 파일을 다시 선택해 주세요.');
        const result=mergeNationalRouteBackup(nationalRouteMemoryFor(state),incoming);pendingNationalBackup={incoming,owner};
        showDialog('<h2 class="national-backup-title">즐겨찾기 복원 전 확인</h2><p>추가 '+result.added+'개 · 이미 저장됨 '+result.existing+'개 · 파일 내 중복 '+incoming.duplicates+'개 · 현재 버전에 없는 경로 '+incoming.unknown+'개</p><p>알 수 없는 경로는 건너뜁니다. 기존 목록은 유지하며, 이 기기의 현재 계정/비회원 목록에만 추가합니다.</p><form id="national-route-restore-form"><button class="primary wide" '+(result.added?'':'disabled')+'>확인한 즐겨찾기 추가</button><button type="button" class="outline wide" data-action="close">취소</button><p id="form-error" class="form-error" role="alert"></p></form>');break;
      }
      case 'national-route-restore-form': {
        if(!pendingNationalBackup||pendingNationalBackup.owner!==(state.user?.id||'guest'))throw Error('계정이 바뀌었습니다. 파일을 다시 선택해 주세요.');
        const merged=mergeNationalRouteBackup(nationalRouteMemoryFor(state),pendingNationalBackup.incoming);
        if(!saveNationalRouteMemory(merged.memory))throw Error('저장하지 못했습니다. 기존 즐겨찾기는 유지됩니다.');
        pendingNationalBackup=null;closeDialog();globalThis.location.hash='my';current='my';render();toast(merged.added+'개 전국 경로 즐겨찾기를 추가했어요.');break;
      }
      case 'encrypted-export-form': {
        const generation=backupGeneration,owner=state.user?.id||null;
        try{
          if(String(data.backupPassword||'').normalize('NFC')!==String(data.backupRepeat||'').normalize('NFC'))throw Error('백업 비밀번호 확인이 일치하지 않습니다.');
          if(data.understand!=='on')throw Error('비밀번호 분실 시 복구할 수 없음을 확인해 주세요.');
          const content=await encryptRecordBackup(JSON.stringify(makeRecordBackup(state.records)),data.backupPassword);
          if(generation!==backupGeneration||owner!==(state.user?.id||null)||form.isConnected===false||!$('#dialog').open)throw Error('계정 또는 창이 바뀌어 파일 저장을 취소했습니다.');
          downloadFile(content,'sangil-ttara-records-encrypted.json','application/json',ENCRYPTED_BACKUP_MAX_BYTES);closeDialog();
        }finally{data.backupPassword='';data.backupRepeat='';for(const input of form.querySelectorAll?.('input[type="password"]')||[])input.value='';}
        break;
      }
      case 'backup-file-form': {
        const generation=backupGeneration,owner=state.user?.id||null;
        try{
          if(active||state.activeSession)throw Error('진행 중인 산행을 저장해 주세요.');
          const file=form.querySelector('input[type="file"]').files[0];
          if(!file||file.size>ENCRYPTED_BACKUP_MAX_BYTES)throw Error('일반 JSON은 16MB, 암호화 백업은 23MB 이하로 준비해 주세요.');
          let text=await file.text();
          if(generation!==backupGeneration||owner!==(state.user?.id||null)||form.isConnected===false||!$('#dialog').open)throw Error('계정 또는 창이 바뀌었습니다. 파일을 다시 선택해 주세요.');
          if(isEncryptedRecordBackup(text))text=await decryptRecordBackup(text,data.backupPassword||'');
          const records=parseRecordBackup(text,mountains);
          if(generation!==backupGeneration||owner!==(state.user?.id||null)||form.isConnected===false||!$('#dialog').open)throw Error('계정 또는 창이 바뀌었습니다. 파일을 다시 선택해 주세요.');
          const preview=mergeRecordBackup(state.records,records,state.user?.id);
          showDialog('<h2>가져올 기록을 확인해 주세요</h2><p>파일의 기록 '+records.length+'개 중 <strong>'+preview.added+'개 추가</strong>, 같은 번호 '+preview.skipped+'개는 건너뜁니다.</p><p>현재 영역에만 추가합니다. 기존 기록과 완주 여부를 덮어쓰지 않습니다.</p><form id="restore-records-form"><button class="primary wide" '+(preview.added?'':'disabled')+'>확인한 기록 추가</button><p id="form-error" class="form-error" role="alert"></p></form>');
          pendingBackup={records,userId:owner,generation:backupGeneration};
        }finally{data.backupPassword='';for(const input of form.querySelectorAll?.('input[type="password"]')||[])input.value='';}
        break;
      }
      case 'restore-records-form': {
        if (active || state.activeSession) throw Error('진행 중인 산행을 저장해 주세요.');
        if (!pendingBackup || pendingBackup.generation!==backupGeneration || pendingBackup.userId !== (state.user?.id || null)) throw Error('계정이 바뀌었습니다. 파일을 다시 선택해 주세요.');
        const before = state.records;
        const merged = mergeRecordBackup(before, pendingBackup.records, state.user?.id);
        state.records = merged.records;
        if (!save()) { state.records = before; throw Error('저장 공간이 부족해 가져오기를 취소했습니다. 기존 기록은 유지됩니다.'); }
        pendingBackup = null; closeDialog(); globalThis.location.hash = 'my'; render(); toast(`${merged.added}개 기록을 추가했어요.`); break;
      }
      case 'password-form':
        if (data.newPassword !== data.repeat) throw Error('새 비밀번호 확인이 일치하지 않습니다.');
        await apiRequest('account/password', 'POST', { password: data.password, newPassword: data.newPassword });
        accountDialog(); toast('비밀번호를 변경했어요. 다른 로그인은 해제되었습니다.'); break;
      case 'delete-account-form': {
        if (active || state.activeSession) throw Error('진행 중인 산행을 저장해 주세요.');
        const oldId = state.user.id;
        await apiRequest('account', 'DELETE', { password: data.password, confirm: data.confirm });
        backend.user = null; switchUser(null);
        if (data.removeLocal === 'on') {delete state.journals[oldId];delete state.coursePersonal[oldId];delete state.nationalRoutePersonal[oldId];delete state.tripPreparation[oldId];}
        state.plans = state.plans.filter(p => p.ownerId !== oldId || p.storage !== 'server');
        state.reviews = state.reviews.filter(r => r.userId !== oldId || r.storage !== 'server');
        save(); closeDialog(); render(); toast('서버 계정과 자료를 삭제했어요.'); break;
      }
      case 'login-form': {
        const name = data.nickname.trim();
        if (!name) throw Error('별명을 입력해 주세요.');
        if (backend.available) {
          backend.user = (await apiRequest('auth/' + data.mode, 'POST', { nickname: name, password: data.password })).user;
          switchUser(backend.user);
          await refreshServer();
        } else switchUser({ id: 'example-user', name });
        closeDialog(); render(); const task = pending; pending = null; await task?.(); break;
      }
      case 'recommend-form':
        state.profile = { experience: Number(data.experience), fitness: Number(data.fitness), minutes: Number(data.minutes), transport: data.transport };
        save(); filter = 'personal'; closeDialog(); globalThis.location.hash = 'home'; render(); toast('입력한 조건과 내 이력으로 추천 순서를 바꿨어요.'); break;
      case 'plan-form': {
        if (!state.user || (backend.available && backend.user?.id !== state.user.id)) throw Error('로그인 상태가 바뀌었습니다. 계정을 다시 확인해 주세요.');
        if (!data.title.trim() || !data.place.trim()) throw Error('일정 이름과 장소를 입력해 주세요.');
        const choice=resolvePlanChoice(data.planCourse,courseMountains);
        const {planCourse,...fields}=data;const payload={...fields,...choice};
        if(!validSchedule(payload.date,payload.time))throw Error('날짜와 시간을 확인해 주세요.');
        const useServer=serverSupportsCoursePlan(backend,choice.courseId);
        const plan=useServer?(await apiRequest('plans','POST',{...payload,id:form.dataset.draftId||undefined})).plan
          :{id:uid(),...payload,title:data.title.trim(),place:data.place.trim(),responses:[{userId:state.user.id,name:state.user.name,status:'yes'}],storage:'device'};
        state.plans.unshift(plan);if(!save()){if(!useServer){state.plans.shift();throw Error('저장 공간이 부족하여 일정을 저장하지 못했습니다.');}toast('서버에는 저장됐지만 기기 목록을 보관하지 못했습니다.');}closeDialog();globalThis.location.hash='plans';render();break;
      }
      case 'review-form': {
        if (!state.user || (backend.available && backend.user?.id !== state.user.id)) throw Error('로그인 상태가 바뀌었습니다. 계정을 다시 확인해 주세요.');
        if (!data.text.trim()) throw Error('후기 내용을 입력해 주세요.');
        let review = { id: form.dataset.edit || uid(), mountainId: form.dataset.mountain, userId: state.user.id, author: state.user.name, text: data.text.trim(), rating: Number(data.rating), date: new Date().toLocaleDateString('ko-KR'), photos: reviewPhotos, storage: 'device' };
        const old = state.reviews.find(r => r.id === review.id);
        const storage=form.dataset.storage||reviewStorageFor(backend,review.mountainId,old);
        if(storage==='server'){
          if(!backend.user||!serverSupportsMountainReviews(backend,review.mountainId))throw Error('서버의 후기 지원 상태가 바뀌었습니다. 다시 연결한 뒤 작성해 주세요.');
          const payload={...review,id:old?.storage==='server'?old.id:(form.dataset.draftId||serverDraftId()),revision:form.dataset.revision||undefined};
          review = (await apiRequest('reviews', 'POST', payload)).review;
        }
        const previous = [...state.reviews];
        state.reviews = [review, ...state.reviews.filter(r => r.id !== review.id && r.id !== form.dataset.edit)];
        if (!save()) { state.reviews = previous; throw Error('사진 용량을 줄이거나 저장 공간을 정리해 주세요.'); }
        if(review.storage==='server')reviewPages.delete(review.mountainId);
        toast(review.storage === 'server' ? '후기를 서버에 저장했어요.' : '후기를 이 기기에 저장했어요.'); detailTab = 'reviews'; detail(mountains.find(m => m.id === review.mountainId)); break;
      }
      case 'route-import-form': {
        if (active || state.activeSession) throw Error('진행 중인 산행을 먼저 저장해 주세요.');
        const file = form.querySelector('input[type="file"]').files[0];
        if (!file || file.size > 3 * 1024 * 1024 || !data.routeName.trim()) throw Error('경로 이름과 3MB 이하 GPX 파일을 확인해 주세요.');
        if (!data.confirmed) throw Error('경로 출처와 이용 조건을 확인해 주세요.');
        const mountain = mountains.find(m => m.id === form.dataset.mountain);
        const userId = state.user?.id ?? null;
        const content = await file.text();
        if (!form.isConnected || !$('#dialog').open) break;
        if (userId !== (state.user?.id ?? null)) throw Error('계정이 바뀌었습니다. 파일을 다시 선택해 주세요.');
        const route = { ...parseGPX(content), name: data.routeName.trim(), importedAt: new Date().toISOString(), provenance: 'user-provided', courseId: mountain.courseId };
        previewImportedRoute(mountain, route);
        break;
      }
      case 'route-confirm-form': {
        if (active || state.activeSession) throw Error('진행 중인 산행을 먼저 저장해 주세요.');
        if (!pendingRoute || pendingRoute.userId !== (state.user?.id ?? null)) throw Error('경로 파일을 다시 선택해 주세요.');
        const { mountain, route } = pendingRoute;
        const old = state.routes[mountain.id];
        state.routes[mountain.id] = route;
        if (!save()) { if (old) state.routes[mountain.id] = old; else delete state.routes[mountain.id]; throw Error('경로를 저장할 공간이 부족합니다.'); }
        delete state.courseSelections[mountain.id];save();selected = mountain;
        closeDialog(); globalThis.location.hash = 'map'; render(); toast(`GPX ${route.count}개 좌표를 저장했어요. 여러 구간은 분리해서 표시합니다.`); break;
      }
      case 'finish-form': {
        if (!active) return;
        const record = completedRecord(active,Date.now(),data.complete==='on');
        const previousSession = state.activeSession;
        state.records.unshift(record); state.activeSession = null;
        if (!save()) { state.records.shift(); state.activeSession = previousSession; throw Error('기록을 저장할 공간이 부족합니다.'); }
        nativeCall('stop');
        if (watch !== null) navigator.geolocation.clearWatch(watch);
        watch = null; clearInterval(timer); active = null; fixStatus = '산행 기록을 저장했어요.';
        closeDialog(); globalThis.location.hash = 'my'; render(); break;
      }
      case 'import-form': {
        const sharedId = sharedPlanIdFromLink(data.code.trim(), serverOrigin || globalThis.location.origin);
        if (sharedId) {
          if (!backend.available) throw Error('공유 일정을 열려면 서버 연결이 필요합니다.');
          const plan = (await apiRequest('plans/' + sharedId)).plan;
          sharedPlanId = sharedId;
          state.plans = [...state.plans.filter(p => p.id !== sharedId), plan];
          save(); closeDialog(); globalThis.location.hash = 'plans'; render(); break;
        }
        const plan = decodePlan(data.code.trim(), courseMountains);
        if (!state.plans.some(p => p.id === plan.id)) state.plans.unshift(plan);
        save(); closeDialog(); globalThis.location.hash = 'plans'; render(); break;
      }
    }
  } catch (error) {
    if (error.status === 401 && !active && !state.activeSession) { backend.user = null; switchUser(null); }
    const message = form.querySelector('#form-error');
    if (message) message.textContent = error.message;
    toast(error.message);
  } finally { if (submit?.isConnected) submit.disabled = false; }
}

document.addEventListener('toggle',event=>{const panel=event.target;if(current==='national'&&panel.isConnected&&panel.id==='national-park-control'){nationalRouteOptions[nationalId]={...(nationalRouteOptions[nationalId]||{}),controlOpen:panel.open};}if(current==='national'&&panel.isConnected&&panel.matches?.('.national-facility-panel')){const options=nationalRouteOptions[nationalId]||{};nationalRouteOptions[nationalId]={...options,facility:{...(options.facility||{}),open:panel.open}};}},true);
document.addEventListener('pointerdown',startMapDrag);
document.addEventListener('pointermove',moveMapDrag);
document.addEventListener('pointerup',endMapDrag);
document.addEventListener('pointercancel',endMapDrag);
document.addEventListener('keydown',keyMapView);
document.addEventListener('click', handleAction);
document.addEventListener('change', handleChange);
document.addEventListener('submit', handleSubmit);

async function initialize() {
  route(); connection();
  nativeCall('ready');
  await connectBackend();
  if (backend.available) {
    // 진행 중인 기록은 계정이 맞는지 확인한 뒤 사용자가 명시적으로 복구합니다.
    switchUser(backend.user);
    try { await refreshServer(); } catch (error) { toast(error.message); }
    if(!['course','courses','compare','national'].includes(current))render(); connection();
  }
  setInterval(() => {
    if (current === 'plans' && document.visibilityState === 'visible' && !$('#dialog').open) refreshServer({includeReviews:false}).catch(error => toast(error.message));
  }, 10000);
  document.documentElement?.setAttribute('data-app-ready','true');
  if (state.activeSession) toast('저장되지 않은 산행이 있어요. 등산 지도에서 복구할 수 있습니다.');
}
initialize();
