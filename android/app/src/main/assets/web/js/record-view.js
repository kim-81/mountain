import {escapeHTML,formatTime} from './core.js';

// 그림만 줄여 그립니다. 원본 GPS 지점과 GPX 내보내기에는 손대지 않습니다.
const MAX_DRAW_POINTS=1200, MAX_DRAW_SEGMENTS=200;
const validPoint=p=>p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180&&Number.isFinite(p.time)&&p.time>=0&&p.time<=8640000000000000;
export function recordPathModel(points=[]){
 const segments=[];let previous=null,gaps=0,invalid=0,count=0;
 for(const p of points){
  if(!validPoint(p)){invalid++;previous=null;continue;}
  if(!previous||p.time<=previous.time||p.time-previous.time>120000){if(count)gaps++;segments.push([]);}
  segments.at(-1).push(p);previous=p;count++;
 }
 if(!count)return {segments:[],count:0,gaps,invalid,drawCount:0,reduced:false,first:null,last:null};
 const first=segments[0][0],last=segments.at(-1).at(-1);
 let chosen=segments;
 if(chosen.length>MAX_DRAW_SEGMENTS)chosen=Array.from({length:MAX_DRAW_SEGMENTS},(_,i)=>segments[Math.round(i*(segments.length-1)/(MAX_DRAW_SEGMENTS-1))]);
 const chosenCount=chosen.reduce((n,s)=>n+s.length,0),extraBudget=MAX_DRAW_POINTS-2*chosen.length;
 const draw=chosen.map(s=>{
  const limit=Math.min(s.length,Math.max(2,2+Math.floor(extraBudget*s.length/chosenCount)));
  return s.length<=limit?s:Array.from({length:limit},(_,i)=>s[Math.round(i*(s.length-1)/(limit-1))]);
 });
 // 경도 180도 부근에서도 가까운 두 좌표를 지구 반대편으로 벌리지 않습니다.
 const cos=Math.max(.01,Math.cos(first.lat*Math.PI/180));
 const xy=p=>({x:(((p.lng-first.lng+540)%360)-180)*cos,y:-p.lat});
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const s of segments)for(const p of s){const q=xy(p);minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x);minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y);}
 const scale=Math.min(544/Math.max(maxX-minX,.00001),264/Math.max(maxY-minY,.00001));
 const project=p=>{const q=xy(p);return {x:+(300+(q.x-(minX+maxX)/2)*scale).toFixed(2),y:+(160+(q.y-(minY+maxY)/2)*scale).toFixed(2)};};
 const projected=draw.map(s=>s.map(project)),drawCount=draw.reduce((n,s)=>n+s.length,0);
 return {segments:projected,count,gaps,invalid,drawCount,reduced:drawCount<count,first,last,start:project(first),end:project(last)};
}
function localTime(time){return Number.isFinite(time)&&time>=0&&time<=8640000000000000?new Date(time).toLocaleString('ko-KR'):'시각 미확인';}
function coordinate(point){return point?point.lat.toFixed(5)+', '+point.lng.toFixed(5):'수신된 위치 없음';}
export function recordDetailPanel(record,mountainName='산행'){
 const model=recordPathModel(Array.isArray(record.points)?record.points:[]),safe=escapeHTML;
 const svg=model.count?'<svg class="record-path" viewBox="0 0 600 320" role="img" aria-label="저장한 GPS 이동 경로. 위쪽은 북쪽입니다."><rect width="600" height="320" rx="18" fill="#eef2e9"/><path d="M0 80H600M0 160H600M0 240H600M150 0V320M300 0V320M450 0V320" stroke="#dce4d5" fill="none"/>'+model.segments.map(s=>s.length>1?'<polyline points="'+s.map(p=>p.x+','+p.y).join(' ')+'" fill="none" stroke="#426540" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>':'<circle cx="'+s[0].x+'" cy="'+s[0].y+'" r="3" fill="#426540"/>').join('')+'<circle cx="'+model.start.x+'" cy="'+model.start.y+'" r="8" fill="#426540" stroke="white" stroke-width="3"/><circle cx="'+model.end.x+'" cy="'+model.end.y+'" r="5" fill="#d56735" stroke="white" stroke-width="2"/><text x="564" y="26" fill="#354b35" font-size="14">N ↑</text></svg>':'<div class="empty">수신한 GPS 지점이 없어 경로 그림을 표시할 수 없습니다.</div>';
 return '<section class="record-detail"><span class="eyebrow">MY RECORDED TRAIL</span><h2>'+safe(mountainName)+' · 걸어온 길</h2><p>'+safe(record.date||'날짜 미확인')+' · '+(record.mode==='record-only'?'전국 위치 기록 · 완주 판정 없음':record.complete?'직접 확인한 완주 기록':'산행 기록')+'</p><div class="record-detail-stats"><b>'+safe(Number.isFinite(record.km)?record.km.toFixed(2):'—')+'<small> km</small></b><b>'+safe(Number.isFinite(record.minutes)?formatTime(record.minutes):'시간 미확인')+'</b><b>'+model.count.toLocaleString('ko-KR')+'<small> GPS 지점</small></b></div>'+svg+'<p class="record-path-legend"><span>● 시작</span><span>● 마지막 수신</span></p><p class="muted">이동 경로의 모양을 보여 주는 그림입니다. 배경지도·길 안내가 아니며 위쪽이 북쪽입니다. 2분을 넘는 수신 공백은 연결하지 않습니다.</p>'+(model.gaps?'<p class="record-path-notice">연결하지 않은 구간 '+model.gaps.toLocaleString('ko-KR')+'곳 · 수신 공백이나 시각 순서가 바뀐 구간입니다.</p>':'')+(model.invalid?'<p class="record-path-notice">표시할 수 없는 GPS 지점 '+model.invalid+'개를 그림에서 제외했습니다. 원본 기록은 유지됩니다.</p>':'')+(model.reduced?'<p class="muted">화면에는 경로 일부 지점만 간추려 표시했습니다. GPX 저장에는 원본 지점을 사용합니다.</p>':'')+'<dl class="record-endpoints"><div><dt>기록 시작</dt><dd>'+safe(localTime(record.startedAt))+'</dd></div><div><dt>첫 GPS 수신</dt><dd>'+safe(localTime(model.first?.time))+'<br>'+safe(coordinate(model.first))+'</dd></div><div><dt>마지막 GPS 수신</dt><dd>'+safe(localTime(model.last?.time))+'<br>'+safe(coordinate(model.last))+'</dd></div></dl><p class="muted">정확한 이동 위치가 포함된 개인 기록입니다. GPX 파일을 공유하기 전에 위치 노출 범위를 확인하세요.</p><button class="outline wide" data-action="export-gpx" data-id="'+safe(record.id)+'" '+(model.count<2?'disabled':'')+'>원본 경로 GPX 저장</button></section>';
}
