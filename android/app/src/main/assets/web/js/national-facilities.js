import {nationalFacilityDataset} from './national-facilities-data.js';
import {nationalRoutesFor,routePointMapURL} from './national-routes.js';
import {distanceKm,escapeHTML as e} from './core.js';
const facilitiesById=new Map(nationalFacilityDataset.features.map(f=>[f.id,f]));
export const nationalFacilityKinds={all:'전체',restaurant:'식당',cafe:'카페',parking:'주차장',toilets:'화장실'};
export function nationalNearbyFacilities(name,routeId,options={}){
 const routes=nationalRoutesFor(name),route=routes.find(r=>r.id===routeId)||routes[0];
 const index=nationalFacilityDataset.mountainIndex[name];
 if(!route)return {route:null,items:[],count:0,queried:false};
 const kind=Object.hasOwn(nationalFacilityKinds,options.kind)?options.kind:'all';
 const origin=options.origin==='end'?'end':'start',reference=route[origin];
 const radius=[0.5,1,1.5].includes(Number(options.radius))?Number(options.radius):1;
 const matches=(index?.ids||[]).map(id=>facilitiesById.get(id)).filter(Boolean).filter(item=>kind==='all'||item.kind===kind).map(item=>({...item,distanceKm:distanceKm(reference,item)})).filter(item=>item.distanceKm<=radius).sort((a,b)=>a.distanceKm-b.distanceKm||a.id.localeCompare(b.id));
 const limit=Math.max(6,Math.min(30,Number.isInteger(options.limit)?options.limit:6));
 return {route,items:matches.slice(0,limit),count:matches.length,queried:index?.routeIds.includes(route.id)===true,kind,origin,reference,radius,limit};
}
export function nationalFacilitiesPanel(name,routeId,options={}){
 const result=nationalNearbyFacilities(name,routeId,options);if(!result.route)return '';
 const source=nationalFacilityDataset.source;
 const dateFrom=new Date(source.baseFrom).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}),dateTo=new Date(source.baseTo).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});
 const dateRange=dateFrom===dateTo?dateFrom:dateFrom+'~'+dateTo;
 return `<details class="national-facility-panel" ${options.open?'open':''}><summary>원본 시작·끝 주변 식당과 시설 · 조건에 맞는 ${result.count}곳</summary><p>${e(source.notice)}</p><p>${result.queried?'이 경로는 주변 자료 수집 대상에 포함되었습니다.':'이 경로는 별도 시설 수집 대상이 아닙니다. 같은 산 주변에서 확보한 자료만 조회합니다.'} 원본 좌표 주변에서 선별한 목록으로 모든 시설을 포함하지 않습니다.</p><div class="form-grid"><label>기준 위치<select id="national-facility-origin"><option value="start" ${result.origin==='start'?'selected':''}>원본 GPX 시작점</option><option value="end" ${result.origin==='end'?'selected':''}>원본 GPX 끝점</option></select></label><label>직선거리 반경<select id="national-facility-radius">${[0.5,1,1.5].map(radius=>`<option value="${radius}" ${result.radius===radius?'selected':''}>${radius}km</option>`).join('')}</select></label><label>시설 분류<select id="national-facility-kind">${Object.entries(nationalFacilityKinds).map(([key,value])=>`<option value="${key}" ${result.kind===key?'selected':''}>${value}</option>`).join('')}</select></label></div><div class="facility-list">${result.items.map(item=>`<article class="facility-item"><span class="tag">${e(nationalFacilityKinds[item.kind])}</span><h4>${e(item.name||nationalFacilityKinds[item.kind]+' · 이름 미등록')}</h4><p>직선 약 ${item.distanceKm<1?Math.round(item.distanceKm*1000)+'m':item.distanceKm.toFixed(1)+'km'}${item.approximate?' · 영역의 대표 좌표':''}</p>${item.address?'<p>'+e(item.address)+'</p>':''}${item.openingHours?'<p>등록 운영 시간: '+e(item.openingHours)+' · 현재 영업 미확인</p>':''}${item.fee?'<p>등록 요금 조건: '+e(({yes:'유료 표시',no:'무료 표시'})[item.fee]||item.fee)+'</p>':''}${item.access?'<p>등록 이용 조건: '+e(({yes:'허용 표시',customers:'고객용',permissive:'허용 표시',public:'일반 공개',destination:'목적지 이용자용',permit:'허가 필요',visitors:'방문객용'})[item.access]||item.access)+'</p>':''}<div class="button-row"><a class="small-link" href="${routePointMapURL(item)}" target="_blank" rel="noopener">등록 좌표 지도 ↗</a><a class="small-link" href="${item.sourceUrl}" target="_blank" rel="noopener">등록 원문 ↗</a></div></article>`).join('')||'<p>수집한 자료에서 이 조건에 맞는 시설을 찾지 못했습니다. 실제 시설이 없다는 뜻은 아닙니다.</p>'}</div>${result.items.length<Math.min(result.count,30)?'<button class="outline" data-action="national-facility-more">주변 시설 더 보기</button>':''}<p class="muted">가까운 순으로 최대 30곳까지 표시합니다. 실제 걷는 길·예약·접근성·주차 가능 여부는 별도 확인이 필요합니다.</p><p class="source-note"><a href="${source.url}" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="${source.licenseUrl}" target="_blank" rel="noopener">${e(source.license)}</a> · 지도 자료 기준 ${e(dateRange)} (한국시간). 수집일이 개별 시설의 현장 확인일은 아닙니다.</p></details>`;
}
