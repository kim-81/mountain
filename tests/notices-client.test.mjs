import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNotices,noticeState,noticesPanel} from '../web/js/official-notices.js';
import {knpsOffices} from '../web/js/official-notices-data.js';
test('공원 조회는 동시 요청을 합치고 각 산에 해당하는 사무소만 표시하며 만료 자료를 숨긴다',async()=>{
 const html=Object.entries(knpsOffices).map(([id,[park,office]])=>'<tr data-href="/x?rstId='+id+'"><td>'+park+'</td><td>'+office+'</td><td>부분통제</td><td>2026-11-30 09:00</td></tr>').join('');
 let calls=0;globalThis.AndroidTrail={postMessage:raw=>{calls++;const request=JSON.parse(raw);assert.equal(request.path,'public-notices/knps');setTimeout(()=>globalThis.onTrailAPI({requestId:request.requestId,status:200,body:{html,fetchedAt:Date.now()}}),10);}};
 const a={id:'national-jiri-example',name:'지리산'},b={id:'national-sobaek-example',name:'소백산'};
 try{
  const first=loadNotices(a),second=loadNotices(b);assert.equal(first,second);await first;assert.equal(calls,1);
  const jiri=noticesPanel(a),sobaek=noticesPanel(b);assert.equal((jiri.match(/<li>/g)||[]).length,3);assert.equal((sobaek.match(/<li>/g)||[]).length,2);
  assert.ok(!jiri.includes('북한산'));assert.ok(!sobaek.includes('지리산경남'));assert.ok(jiri.includes('정상 표시도 선택한 코스'));
  noticeState(a).data.fetchedAt=Date.now()-31*60000;const expired=noticesPanel(a);assert.ok(!expired.includes('<li>'));assert.ok(expired.includes('유효한 공지 자료가 없습니다'));
 }finally{delete globalThis.AndroidTrail;}
});
