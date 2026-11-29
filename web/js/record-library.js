import {escapeHTML as e,formatTime} from './core.js';

const normalize=value=>String(value||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
export function recordMonth(record){
 const time=record?.startedAt;
 if(!Number.isFinite(time)||!Number.isFinite(new Date(time).getTime()))return 'unknown';
 const parts=new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).formatToParts(new Date(time));
 return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
}
export function recordMonths(records){return [...new Set(records.map(recordMonth))].sort((a,b)=>b.localeCompare(a));}
export function filteredRecords(records,mountains,options={}){
 const names=new Map(mountains.map(m=>[m.id,m.name]));const query=normalize(options.query);
 const list=records.filter(record=>{
  if(query&&!normalize((names.get(record.mountainId)||'산행')+' '+(record.date||'')).includes(query))return false;
  if(options.month&&options.month!=='all'&&recordMonth(record)!==options.month)return false;
  if(options.mode==='record-only'&&record.mode!=='record-only')return false;
  if(options.mode==='guided'&&record.mode==='record-only')return false;
  return true;
 });
 const time=r=>Number.isFinite(r.startedAt)?r.startedAt:0;
 return list.sort((a,b)=>options.sort==='oldest'?time(a)-time(b):options.sort==='distance'?b.km-a.km||time(b)-time(a):time(b)-time(a));
}
export function recordLibraryControls(records,options={}){
 return `<div class="record-library-controls"><label>산 이름·기록 날짜 검색<input id="record-search" type="search" maxlength="100" value="${e(options.query||'')}" placeholder="예: 한라산, 2026"></label><label>기록 월<select id="record-month"><option value="all">전체 기간</option>${recordMonths(records).map(month=>'<option value="'+month+'" '+(options.month===month?'selected':'')+'>'+(month==='unknown'?'날짜 미확인':month.replace('-','년 ')+'월')+'</option>').join('')}</select></label><label>기록 방식<select id="record-mode">${[['all','모든 기록'],['record-only','전국 위치 기록'],['guided','기존 코스 기록']].map(([value,label])=>'<option value="'+value+'" '+((options.mode||'all')===value?'selected':'')+'>'+label+'</option>').join('')}</select></label><label>정렬<select id="record-sort">${[['recent','최신순'],['oldest','오래된 순'],['distance','이동 거리순']].map(([value,label])=>'<option value="'+value+'" '+((options.sort||'recent')===value?'selected':'')+'>'+label+'</option>').join('')}</select></label></div>`;
}
export function recordLibraryResults(records,mountains,options={}){
 const list=filteredRecords(records,mountains,options),names=new Map(mountains.map(m=>[m.id,m.name]));
 const limit=Math.max(24,Number.isInteger(options.limit)?options.limit:24);
 const summary=`<div class="record-library-summary" role="status" aria-live="polite"><b>${list.length}개 기록 · ${list.reduce((sum,r)=>sum+r.km,0).toFixed(2)} km</b><button class="small-link" data-action="record-filter-reset">조건 초기화</button></div>`;
 if(!records.length)return summary+'<div class="empty panel"><h3>아직 기록된 걸음이 없어요.</h3><p>등산 지도에서 GPS 산행을 시작해 보세요.</p><a class="small-link" href="#map">산행 준비하기 →</a></div>';
 if(!list.length)return summary+'<div class="empty panel"><h3>조건에 맞는 기록이 없어요.</h3><p>검색어나 기록 월·방식을 바꿔 보세요. 기존 기록은 그대로 보관되어 있습니다.</p><button class="outline" data-action="record-filter-reset">전체 기록 보기</button></div>';
 return summary+list.slice(0,limit).map(record=>`<article class="panel record"><div><span class="eyebrow">${e(record.date||'날짜 미확인')} · ${record.mode==='record-only'?'전국 위치 기록':record.complete?'완주 확인':'산행 기록'}</span><h3>${e(names.get(record.mountainId)||'산행')}</h3><p>${record.km.toFixed(2)} km · ${formatTime(record.minutes)} · GPS ${record.points.length}개 지점</p><button class="primary" data-action="record-detail" data-id="${e(record.id)}">걸어온 경로 보기 →</button></div><div class="record-row-tools"><button class="small-link" data-action="export-gpx" data-id="${e(record.id)}">GPX 저장</button><button class="small-link" data-action="review" data-id="${e(record.mountainId)}">후기 작성</button><button class="small-link" data-action="delete-record" data-id="${e(record.id)}">삭제</button></div></article>`).join('')+(list.length>limit?'<button class="outline discovery-more" data-action="record-more">기록 더 보기 ('+Math.min(limit,list.length)+'/'+list.length+')</button>':'');
}
