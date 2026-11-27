import {nationalRouteDataset} from './national-routes-data.js';
import {catalogMountains} from './catalog.js';
import {escapeHTML as e} from './core.js';

const routesById=new Map(nationalRouteDataset.routes.map(route=>[route.id,route]));
export function nationalRouteById(id){return routesById.get(id)||null;}
export function routeMountainId(route){return catalogMountains.find(m=>m.name===route.mountainName)?.id||route.mountainId;}
export function normalizeNationalRouteMemory(input){
 const ids=Array.isArray(input?.favorites)?input.favorites:[];
 return {favorites:[...new Set(ids.filter(id=>typeof id==='string'&&routesById.has(id)))].slice(0,routesById.size)};
}
export function nationalRouteMemoryFor(state){return normalizeNationalRouteMemory(state.nationalRoutePersonal?.[state.user?.id||'guest']);}
export function toggleNationalRouteFavorite(memory,id){
 if(!routesById.has(id))throw Error('전국 좌표 경로를 찾지 못했어요.');
 const next=normalizeNationalRouteMemory(memory);
 next.favorites=next.favorites.includes(id)?next.favorites.filter(value=>value!==id):[id,...next.favorites];
 return next;
}
export function savedNationalRoutesPanel(memory,limit=12){
 const ids=normalizeNationalRouteMemory(memory).favorites;
 const count=Math.max(1,Math.min(597,Number.isInteger(limit)?limit:12));
 return `<section class="panel national-saved-panel"><span class="eyebrow">MY SAVED ROUTES</span><h2>저장한 전국 좌표 경로 <small>${ids.length}개</small></h2><div class="button-row"><button class="small-link" data-action="national-route-export">즐겨찾기 백업 ↓</button><button class="small-link" data-action="national-route-import">백업 가져오기 ↑</button></div><p>이 기기의 ${memory?.accountLabel==='member'?'현재 계정':'비회원'} 즐겨찾기입니다. 산행 기록·GPS 안내 경로·다운로드 완료 목록과는 다릅니다. 다른 기기로 동기화되지 않습니다.</p>${ids.length?`<div class="national-saved-grid">${ids.slice(0,count).map(id=>{const r=routesById.get(id);const index=nationalRouteDataset.routes.filter(route=>route.mountainName===r.mountainName).findIndex(route=>route.id===id)+1;return `<article class="saved-route-item"><span class="tag">공개 GPX · 현행 경로 미대조</span><h3>${e(r.mountainName)} · 경로 ${index}</h3><p>${r.km.toFixed(2)}km · ${e(r.landmarks[0]||'원문 지점 이름 미제공')}</p><div class="button-row"><button class="outline" data-action="open-national-route" data-id="${id}">저장한 경로 보기</button><button class="small-link" data-action="national-gpx-favorite" data-id="${id}" aria-label="${e(r.mountainName)} 경로 ${index} 즐겨찾기 해제">해제</button></div></article>`;}).join('')}</div>${ids.length>count?'<button class="outline" data-action="national-saved-more">저장한 경로 더 보기</button>':''}`:'<p class="muted">산 상세에서 좌표 경로를 고른 뒤 즐겨찾기에 추가해 보세요.</p>'}</section>`;
}
