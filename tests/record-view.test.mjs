import test from 'node:test';
import assert from 'node:assert/strict';
import {recordPathModel,recordDetailPanel} from '../web/js/record-view.js';
const point=(lat,lng,time)=>({lat,lng,time,accuracy:5});
test('저장 경로는 수신 공백·역순·잘못된 지점을 연결하지 않고 원본을 유지한다',()=>{
 const points=[point(33,126,1000),point(33.001,126,2000),point(33.002,126,123001),point(33.003,126,123000),null,point(33.004,126,124000)];
 const original=JSON.stringify(points),m=recordPathModel(points);
 assert.equal(m.count,5);assert.equal(m.gaps,3);assert.equal(m.invalid,1);assert.equal(m.segments.length,4);assert.equal(m.first,points[0]);assert.equal(m.last,points.at(-1));assert.equal(JSON.stringify(points),original);
 assert.ok(m.segments[0][0].y>m.segments[0][1].y,'북쪽 좌표가 위쪽에 표시되어야 한다');
 const single=recordPathModel([point(33,126,0)]);assert.deepEqual(single.start,{x:300,y:160});assert.deepEqual(single.end,single.start);assert.equal(recordPathModel([]).count,0);
});
test('15만 지점·수많은 공백도 화면 지점 수를 제한하고 시작·끝과 원본을 보존한다',()=>{
 const points=Array.from({length:150000},(_,i)=>point(33+i/10000000,126,i*1000));
 const m=recordPathModel(points);assert.equal(m.count,150000);assert.ok(m.drawCount<=1200);assert.equal(m.reduced,true);assert.deepEqual(m.segments[0][0],m.start);assert.deepEqual(m.segments.at(-1).at(-1),m.end);assert.equal(points.length,150000);
 const separated=recordPathModel(points.map((p,i)=>({...p,time:i*121000})));assert.ok(separated.segments.length<=200);assert.ok(separated.drawCount<=1200);assert.deepEqual(separated.segments.at(-1)[0],separated.end);
 const dateline=recordPathModel([point(33,179.999,0),point(33,-179.999,1000)]);assert.ok(dateline.segments.flat().every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
});
test('기록 상세는 개인 경로의 성격·수신 시각·간추림을 표시하고 외부 전송 없이 문자열을 이스케이프한다',()=>{
 const record={id:'<img>',date:'<script>',mode:'record-only',complete:true,km:1.2,minutes:30,startedAt:1000,points:[point(33,126,1000),point(33.001,126,2000)]};
 const html=recordDetailPanel(record,'<산>');assert.ok(html.includes('&lt;산&gt;'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('완주 판정 없음'));assert.ok(html.includes('원본 경로 GPX 저장'));assert.ok(html.includes('마지막 GPS 수신'));assert.ok(!html.includes('https://'));assert.ok(!html.includes('<img>'));
 const empty=recordDetailPanel({...record,points:[]});assert.ok(empty.includes('수신한 GPS 지점이 없어'));assert.ok(empty.includes('disabled'));assert.ok(!empty.includes('<svg'));
});
