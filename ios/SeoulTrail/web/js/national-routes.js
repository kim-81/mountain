import {nationalRouteDataset} from './national-routes-data.js';
import {escapeHTML as e} from './core.js';

export function nationalRoutesFor(name){return nationalRouteDataset.routes.filter(r=>r.mountainName===name);}
export function sortedNationalRoutes(name,sort='source'){
 const routes=nationalRoutesFor(name);
 if(sort==='short')return [...routes].sort((a,b)=>a.km-b.km||a.id.localeCompare(b.id));
 if(sort==='long')return [...routes].sort((a,b)=>b.km-a.km||a.id.localeCompare(b.id));
 return routes;
}
export function toggleNationalRouteComparison(name,ids,id){
 const allowed=new Set(nationalRoutesFor(name).map(r=>r.id));
 if(!allowed.has(id))throw Error('이 산의 경로를 선택해 주세요.');
 const current=[...new Set(ids)].filter(value=>allowed.has(value)).slice(0,3);
 if(current.includes(id))return current.filter(value=>value!==id);
 if(current.length>=3)throw Error('좌표 경로는 최대 3개를 비교할 수 있어요.');
 return [...current,id];
}
export function routePointMapURL(point){
 if(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||point.lat<32||point.lat>40||point.lng<124||point.lng>132)return '';
 const lat=point.lat.toFixed(6),lng=point.lng.toFixed(6);
 return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}
const comparisonColors=['#b7460c','#2365a1','#8045a3'];
// 비교 선은 모두 같은 투영·축척을 사용합니다. 떨어진 구간 사이에는 선을 만들지 않습니다.
export function nationalRoutePreview(route,comparison=[]){
 const routes=comparison.length?comparison.slice(0,3):[route];
 const points=routes.flatMap(r=>r.segments.flat());
 if(!points.length)return '';
 const lat=points.reduce((sum,p)=>sum+p[0],0)/points.length;
 const cos=Math.cos(lat*Math.PI/180);const xs=points.map(p=>p[1]*cos),ys=points.map(p=>p[0]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const scale=Math.min(440/Math.max(maxX-minX,0.00001),250/Math.max(maxY-minY,0.00001));
 const xy=p=>[250+(p[1]*cos-(minX+maxX)/2)*scale,155-(p[0]-(minY+maxY)/2)*scale];
 const at=p=>xy(p).map(v=>v.toFixed(1)).join(',');
 const lines=routes.map((r,index)=>{
  const start=xy(r.segments[0][0]),end=xy(r.segments.at(-1).at(-1));const color=comparison.length?comparisonColors[index]:'#dc681f';
  return r.segments.map(segment=>`<polyline points="${segment.map(at).join(' ')}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')+`<circle cx="${start[0]}" cy="${start[1]}" r="8" fill="${color}" stroke="white" stroke-width="3"/><circle cx="${end[0]}" cy="${end[1]}" r="5" fill="${color}" stroke="white" stroke-width="2"/>`;
 }).join('');
 return `<svg class="national-route-preview" viewBox="0 0 500 310" role="img" aria-label="${e(route.mountainName)} 공개 GPX ${comparison.length?'동일 축척 비교 ':''}경로 개략도. 북쪽이 위이며 배경 지도와 현 위치는 표시하지 않습니다."><rect width="500" height="310" rx="18" fill="#edf1e6"/><path d="M0 77H500M0 155H500M0 233H500M125 0V310M250 0V310M375 0V310" stroke="#d9dfd1" fill="none"/>${lines}<text x="465" y="25" fill="#214b3b" font-size="14">N ↑</text><text x="14" y="295" fill="#415947" font-size="12">개략도 · 배경 지도 없음 · 현장 안내용 아님</text></svg>`;
}
function endpointLinks(route){return `<div class="button-row"><a class="outline" href="${routePointMapURL(route.start)}" target="_blank" rel="noopener">원본 시작점 지도 ↗</a><a class="outline" href="${routePointMapURL(route.end)}" target="_blank" rel="noopener">원본 끝점 지도 ↗</a></div>`;}
export function nationalRoutesPanel(name,selectedId='',options={}){
 const routes=nationalRoutesFor(name);if(!routes.length)return '<section class="panel"><h2>공개 GPX 경로 검토 중</h2><p>이 산은 자동 좌표 검사를 통과한 경로가 없어 미리보기를 제공하지 않습니다.</p></section>';
 const ordered=sortedNationalRoutes(name,options.sort);
 const selected=routes.find(r=>r.id===selectedId)||routes[0];
 const compared=[...new Set(options.compared||[])].map(id=>routes.find(r=>r.id===id)).filter(Boolean).slice(0,3);
 const label=r=>'경로 '+(routes.indexOf(r)+1);
 const comparison=compared.length>=2?`<section id="national-gpx-comparison"><h3>좌표 경로 ${compared.length}개 비교</h3><p>같은 축척에 겹쳐 보며 동선과 길이를 비교하세요.</p>${nationalRoutePreview(compared[0],compared)}<ul class="route-color-key">${compared.map((r,i)=>`<li><span style="background:${comparisonColors[i]}" aria-hidden="true"></span>${label(r)} · ${r.km.toFixed(2)}km</li>`).join('')}</ul><div class="course-table-scroll"><table class="course-comparison"><caption>원본 좌표 기준 비교 · 현행 탐방로 미대조</caption><thead><tr><th>항목</th>${compared.map(r=>`<th>${label(r)}</th>`).join('')}</tr></thead><tbody><tr><th>좌표 계산 거리</th>${compared.map(r=>`<td>${r.km.toFixed(2)}km</td>`).join('')}</tr><tr><th>시작·끝 주변 원문 지점</th>${compared.map(r=>`<td>${e([...new Set(r.landmarks)].join(' / ')||'미제공')}</td>`).join('')}</tr><tr><th>시작·끝 위치</th>${compared.map(r=>`<td>${endpointLinks(r)}</td>`).join('')}</tr><tr><th>예상 시간·난이도·편도/왕복</th>${compared.map(()=>'<td>현행 기준 미대조</td>').join('')}</tr></tbody></table></div></section>`:'';
 const source=nationalRouteDataset.source;
 return `<section class="panel national-gpx-panel"><span class="eyebrow">PUBLIC GPX PREVIEW</span><h2>좌표 경로 ${routes.length}개 둘러보기</h2><p>${e(source.notice)}</p><label for="national-route-sort">정렬<select id="national-route-sort" aria-label="좌표 경로 정렬">${[['source','원본 순서'],['short','거리 짧은 순'],['long','거리 긴 순']].map(([value,title])=>`<option value="${value}" ${(options.sort||'source')===value?'selected':''}>${title}</option>`).join('')}</select></label><label for="national-route-select">미리 볼 경로<select id="national-route-select">${ordered.map(r=>`<option value="${r.id}" ${r.id===selected.id?'selected':''}>${label(r)} · ${r.km.toFixed(2)}km · ${e(r.landmarks[0]||r.name)}</option>`).join('')}</select></label><button class="outline national-route-favorite" data-action="national-gpx-favorite" data-id="${selected.id}" aria-pressed="${(options.favorites||[]).includes(selected.id)}">${(options.favorites||[]).includes(selected.id)?'★ 즐겨찾기에 저장됨':'☆ 이 경로 즐겨찾기'}</button><div class="national-route-compare-controls"><button class="outline" data-action="national-gpx-compare" data-id="${selected.id}" aria-pressed="${compared.some(r=>r.id===selected.id)}">${compared.some(r=>r.id===selected.id)?'✓ 좌표 비교에서 빼기':'+ 좌표 비교에 담기'}</button><p aria-live="polite">${compared.length}/3개 선택 · 2개부터 비교 표시</p>${compared.length?'<button class="small-link" data-action="national-gpx-clear">비교 비우기</button>':''}</div><div id="national-route-preview">${nationalRoutePreview(selected)}<h3>${label(selected)} · 원본 좌표 계산 ${selected.km.toFixed(2)}km</h3><p>${e([...new Set(selected.landmarks)].join(' / ')||'시작·끝 주변 지점 이름 미제공')}</p>${endpointLinks(selected)}<p class="muted">원본의 시작·끝 좌표이며 공식 들머리·주차장·현재 개방 여부는 미확인입니다. 외부 지도는 인터넷 연결이 필요합니다.</p><p class="muted">편도·왕복 여부와 예상 시간은 미대조입니다. 아래 참고 코스와 자동 대응하지 않습니다. 미리보기 선은 화면 표시를 위해 단순화했습니다.</p><details><summary>출처·좌표 검토 정보</summary><p>원본 ${selected.pointCount}개 좌표 · 가장 긴 좌표 간격 ${selected.maxStepMeters}m. 좌표 범위·연속성 자동 검사 통과는 탐방 안전 확인을 뜻하지 않습니다.</p><p>파일 기준 ${source.fileDate} / 포털 수정 ${source.portalModifiedAt}</p><p>원본 파일 ${e(selected.sourceFile)}</p><a href="${source.url}" target="_blank" rel="noopener">${e(source.title)} · ${e(source.license)} ↗</a></details></div>${options.facilityHTML||''}${comparison}</section>`;
}
