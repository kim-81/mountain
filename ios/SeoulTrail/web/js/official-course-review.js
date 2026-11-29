import {escapeHTML as e,formatTime} from './core.js';
const knps=(park,id)=>`https://www.knps.or.kr/front/portal/visit/visitCourseGuide.do?parkId=${park}&vcursId=${park}V${id}`;
const halla=id=>`https://www.jeju.go.kr/hallasan/info/info/realtime/course${id}.htm`;
const checkedAt='2026-11-30';
// 운영기관의 거리·시간·구간 설명만 대조했습니다. GPX 일치·현장·실시간 개방 확인은 아닙니다.
export const officialCourseReviews=[
 {id:'official-bukhan-baegundae',mountain:'북한산',name:'백운대',start:'백운대탐방지원센터',end:'백운대',km:1.9,minutes:90,source:knps('121500','008'),note:'하루재·백운봉암문을 지나는 편도 구간.'},
 {id:'official-bukhan-daenammun',mountain:'북한산',name:'대남문',start:'북한산성탐방지원센터',end:'대남문',km:5.8,minutes:180,source:knps('121500','002'),note:'대서문·중성문을 지나는 성곽 코스. 백운대 등정과 다릅니다.'},
 {id:'official-seorak-biseondae',mountain:'설악산',name:'비선대 구간',start:'소공원',end:'비선대',km:3,minutes:80,source:knps('120400','006'),note:'금강굴 코스의 하부 구간입니다. 금강굴까지의 전체 거리와 구분합니다.'},
 {id:'official-seorak-geumganggul',mountain:'설악산',name:'금강굴',start:'소공원',end:'금강굴',km:3.6,minutes:120,source:knps('120400','006'),note:'비선대 이후 계단 구간 포함. 편도 안내이며 왕복 시간은 단순 두 배로 계산하지 않습니다.'},
 {id:'official-seorak-yangpok',mountain:'설악산',name:'양폭',start:'신흥사',end:'양폭대피소',km:6.5,minutes:190,source:knps('120400','007'),note:'비선대·귀면암 경유. 계절 통제 여부는 출발 전 별도 확인합니다.'},
 {id:'official-seorak-towang',mountain:'설악산',name:'비룡폭포·토왕성폭포 전망대',start:'소공원',end:'토왕성폭포 전망대',km:2.8,minutes:90,source:knps('120400','005'),note:'비룡폭포까지만 가는 2.4km 구간과 구분합니다. 마지막 전망대 구간은 계단입니다.'},
 {id:'official-halla-eorimok',mountain:'한라산',name:'어리목',start:'어리목탐방로 입구',end:'남벽분기점',km:6.8,minutes:180,source:halla('01'),note:'윗세오름을 거칩니다. 백록담 정상 등정 코스가 아닙니다.'},
 {id:'official-halla-yeongsil',mountain:'한라산',name:'영실',start:'영실휴게소',end:'남벽분기점',km:5.8,minutes:null,source:halla('02'),note:'관리사무소와 휴게소는 출발점이 다릅니다. 공식 표제·본문의 시간 안내가 달라 재확인이 필요합니다.',conflict:'표제의 남벽분기점 3시간 30분과 본문의 휴게소 출발 2시간 30분·관리사무소 출발 3시간 15분이 다릅니다.'},
 {id:'official-halla-seongpanak',mountain:'한라산',name:'성판악',start:'성판악탐방로 입구',end:'백록담 정상',km:9.6,minutes:null,source:halla('07'),otherSources:['https://visithalla.jeju.go.kr/contents/contents.do?id=61'],reservation:'https://visithalla.jeju.go.kr/main/main.do',note:'정상 탐방 예약 필수. 동일 운영기관의 안내 시간이 달라 하나의 예상 시간으로 확정하지 않았습니다.',conflict:'관리소 안내는 편도 5시간, 예약시스템 안내는 편도 4시간 30분입니다.'},
 {id:'official-halla-gwaneumsa',mountain:'한라산',name:'관음사',start:'관음사지구야영장',end:'백록담 정상',km:8.7,minutes:300,source:halla('06'),reservation:'https://visithalla.jeju.go.kr/main/main.do',note:'삼각봉대피소를 거치는 정상 코스이며 탐방 예약이 필요합니다.'}
].map(item=>({...item,checkedAt,basis:'편도',geometryMatched:false,fieldVerified:false,openingStatus:'unknown'}));
export function officialReviewsFor(name){return officialCourseReviews.filter(item=>item.mountain===name);}
export function officialCourseReviewPanel(name){
 const routes=officialReviewsFor(name);if(!routes.length)return '';
 return `<section class="panel official-course-review" id="official-course-review" tabindex="-1"><span class="eyebrow">OFFICIAL SOURCE REVIEW</span><h2>공식 안내 대조 ${routes.length}개</h2><p>확인일 ${checkedAt} · 구간·거리·시간 안내를 대조했습니다. 아래 GPX와 자동 연결하지 않으며 현재 개방 여부는 미확인입니다.</p><button class="outline" data-action="national-section" data-section="national-gpx-section">GPX 참고 미리보기로 이동 ↓</button><div class="official-review-grid">${routes.map(route=>`<article class="official-review-card"><span class="data-badge ${route.conflict?'sample':'verified'}">${route.conflict?'시간 안내 충돌 · 재확인 필요':'공식 안내 수치 대조'}</span><h3>${e(route.name)}</h3><p>${e(route.start)} → ${e(route.end)}</p><div class="route-stats"><b>${route.km} km · ${route.basis}</b><span>${route.minutes===null?'소요 시간 재확인 필요':formatTime(route.minutes)}</span></div><p>${e(route.note)}</p>${route.conflict?'<details><summary>자료 차이 확인</summary><p>'+e(route.conflict)+'</p></details>':''}<div class="button-row"><a class="small-link" href="${e(route.source)}" target="_blank" rel="noopener">운영기관 코스 안내 ↗</a>${(route.otherSources||[]).map(url=>'<a class="small-link" href="'+e(url)+'" target="_blank" rel="noopener">추가 공식 안내 ↗</a>').join('')}${route.reservation?'<a class="small-link" href="'+e(route.reservation)+'" target="_blank" rel="noopener">공식 예약 확인 ↗</a>':''}</div></article>`).join('')}</div></section>`;
}
