import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {recordingMountain,createLocationSession,enforceRecordingMode,completedRecord} from '../web/js/recording-mode.js';
import {discoveryMountains} from '../web/js/discovery.js';
import {normalizeState} from '../web/js/store.js';
import {makeRecordBackup,parseRecordBackup} from '../web/js/record-files.js';
const hallasan=discoveryMountains.find(m=>m.name==='한라산');
test('전국 106개 산의 위치 기록은 이탈 알림·GPX·완주와 분리하며 백업 후에도 모드를 보존한다',()=>{
 assert.ok(recordingMountain(hallasan.id));assert.throws(()=>createLocationSession('unknown','u','s'));
 const start=Date.now()-1000,session=createLocationSession(hallasan.id,'u','s',start);assert.equal(session.mode,'record-only');assert.equal(session.alertsEnabled,false);assert.deepEqual(session.routeSegments,[]);
 const forged={...session,alertsEnabled:true,routeSegments:[[{lat:37,lng:127}]],complete:true};const safe=enforceRecordingMode(forged);assert.equal(safe.complete,false);assert.equal(safe.alertsEnabled,false);assert.deepEqual(safe.routeSegments,[]);
 const record=completedRecord(forged,Date.now(),true);assert.equal(record.complete,false);assert.equal(record.mode,'record-only');assert.throws(()=>completedRecord(session,start-1));
 const restored=parseRecordBackup(JSON.stringify(makeRecordBackup([record])),discoveryMountains);assert.equal(restored[0].mode,'record-only');assert.equal(restored[0].complete,false);
 const state=normalizeState({activeSession:forged,records:[{...record,complete:true}]});assert.equal(state.activeSession.alertsEnabled,false);assert.equal(state.records[0].complete,false);
});

async function runningApp(initial){
 const source=await fs.readFile(new URL('../android/app/src/main/assets/web/js/native-bundle.js',import.meta.url),'utf8');
 const nodes=new Map(),handlers=new Map(),calls=[];let stored=JSON.stringify(initial),fail=false,formFields=[['complete','on']];
 const context={console,TextEncoder,TextDecoder,URL,btoa,atob,FormData:class{constructor(){return formFields;}},navigator:{onLine:false},location:{hash:'#home',protocol:'file:',href:'file:///web/index.html'},localStorage:{getItem:key=>key==='seoul-trail-v1'?stored:null,setItem:(key,value)=>{if(fail)throw Error('quota');if(key==='seoul-trail-v1')stored=value;}},setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},AndroidTrail:{postMessage:message=>calls.push(JSON.parse(message))},document:{visibilityState:'visible',addEventListener:(name,handler)=>handlers.set(name,handler),querySelector:selector=>{if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',open:false,showModal(){this.open=true;},close(){this.open=false;},classList:{toggle(){},add(){},remove(){}},addEventListener(){}});return nodes.get(selector);}},addEventListener:(name,handler)=>handlers.set(name,handler),scrollTo(){}};
 context.window=context;vm.runInNewContext(source,context);await new Promise(resolve=>setImmediate(resolve));
 return {context,nodes,calls,stored:()=>JSON.parse(stored),fail:value=>{fail=value;},click:(action,id)=>handlers.get('click')({target:{closest:()=>({disabled:false,dataset:{action,id}})}}),submit:()=>handlers.get('submit')({preventDefault(){},target:{id:'finish-form',querySelector:()=>null}}),submitReview:(text,edit='')=>{formFields=[['text',text],['rating','5']];return handlers.get('submit')({preventDefault(){},target:{id:'review-form',dataset:{storage:'device',mountain:hallasan.id,edit},querySelector:()=>null}});}};
}
test('실행 앱은 전국 위치를 수집·저장하되 경로를 넘기지 않고 위조 완주 요청도 거부한다',async()=>{
 const app=await runningApp({user:{id:'tester',name:'예시'},courseSelections:{bukhansan:'bukhan-baegundae'}});
 await app.click('record-only',hallasan.id);assert.ok(app.nodes.get('#main').innerHTML.includes('전국 위치 기록'));assert.equal((app.nodes.get('#main').innerHTML.match(/<option value=/g)||[]).length,106);
 app.fail(true);await app.click('start-record-only');app.fail(false);assert.equal(app.calls.some(c=>c.action==='start'),false);
 await app.click('start-record-only');const start=app.calls.find(c=>c.action==='start');assert.ok(start);assert.equal(start.alertsEnabled,false);assert.equal(start.routeSegments.length,0);
 const session=app.stored().activeSession;const time=session.startedAt;
 app.context.onTrailLocations([{lat:33.36,lng:126.53,accuracy:5,time},{lat:33.3601,lng:126.53,accuracy:5,time:time+3000}]);
 assert.equal(app.stored().activeSession.points.length,2);assert.ok(app.stored().activeSession.km>0);
 await app.click('start');assert.equal(app.calls.filter(c=>c.action==='start').length,1);await app.click('guided-map');assert.ok(app.stored().activeSession);
 await app.click('finish');assert.ok(!app.nodes.get('#dialog-body').innerHTML.includes('name="complete"'));
 app.fail(true);await app.submit();app.fail(false);assert.ok(app.stored().activeSession);assert.equal(app.calls.some(c=>c.action==='stop'),false);
 await app.submit();const record=app.stored().records[0];assert.equal(record.mountainId,hallasan.id);assert.equal(record.complete,false);assert.equal(record.mode,'record-only');assert.equal(record.points.length,2);assert.ok(app.calls.some(c=>c.action==='stop'));assert.equal(app.stored().courseSelections.bukhansan,'bukhan-baegundae');
 const beforeDetail=JSON.stringify(app.stored());await app.click('record-detail',record.id);assert.ok(app.nodes.get('#dialog-body').innerHTML.includes('한라산 · 걸어온 길'));assert.ok(app.nodes.get('#dialog-body').innerHTML.includes('class="record-path"'));assert.equal(JSON.stringify(app.stored()),beforeDetail);
});
test('위치 기록 복구도 이탈 알림을 끄고 기존 북한산 코스 선택을 유지한다',async()=>{
 const activeSession={...createLocationSession(hallasan.id,'tester','recovery',Date.now()-5000),alertsEnabled:true,routeSegments:[[{lat:33,lng:126}]]};
 const app=await runningApp({user:{id:'tester',name:'예시'},activeSession,courseSelections:{bukhansan:'bukhan-baegundae'}});
 app.context.location.hash='#map';app.context.document;await app.click('resume-session');const start=app.calls.find(c=>c.action==='start');assert.ok(start.resume);assert.equal(start.alertsEnabled,false);assert.equal(start.routeSegments.length,0);assert.equal(app.stored().courseSelections.bukhansan,'bukhan-baegundae');
});
test('전국 산의 후기 작성은 기기 보관을 안내하고 저장 실패 시 이전 후기를 보존한다',async()=>{
 const app=await runningApp({user:{id:'tester',name:'예시'}});await app.click('review',hallasan.id);assert.ok(app.nodes.get('#dialog-body').innerHTML.includes('data-storage="device"'));assert.ok(app.nodes.get('#dialog-body').innerHTML.includes('다른 휴대폰에는 공유되지 않습니다'));
 app.fail(true);await app.submitReview('저장 실패 예시');app.fail(false);assert.equal((app.stored().reviews||[]).length,0);
 await app.submitReview('한라산 후기');assert.equal(app.stored().reviews[0].text,'한라산 후기');assert.equal(app.stored().reviews[0].storage,'device');const id=app.stored().reviews[0].id;
 app.fail(true);await app.submitReview('실패한 수정',id);app.fail(false);assert.equal(app.stored().reviews[0].text,'한라산 후기');await app.submitReview('수정한 후기',id);assert.equal(app.stored().reviews.length,1);assert.equal(app.stored().reviews[0].text,'수정한 후기');
});
