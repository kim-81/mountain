import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {bukhansanCourses as courses,visibleCourses,toggleCompared,navigationRouteFor,selectedCourseFor} from '../web/js/course-options.js';
import {normalizeState} from '../web/js/store.js';
import {discoveryMountains} from '../web/js/discovery.js';
import {nationalRoutesFor} from '../web/js/national-routes.js';

test('북한산 네 코스는 공식 편도 수치를 사용하고 미검증 GPS 경로를 연결하지 않는다',()=>{
  assert.deepEqual(courses.map(c=>[c.km,c.minutes]),[[1.9,90],[3.4,160],[5.8,180],[2.4,80]]);
  const legacy={name:'기존 GPX',segments:[[{lat:37.6,lng:127}]]};
  for(const course of courses){
    assert.equal(new URL(course.source).hostname,'www.knps.or.kr');
    assert.equal(course.basis,'편도');
    assert.equal(navigationRouteFor('bukhansan',{bukhansan:course.id},legacy),null);
    assert.equal(navigationRouteFor('achasan',{bukhansan:course.id},legacy),legacy);
  }
  assert.equal(navigationRouteFor('bukhansan',{bukhansan:'unknown'},legacy),legacy);
  assert.equal(selectedCourseFor('achasan',{achasan:courses[0].id}),null);
});

test('코스 필터·정렬과 최대 세 개 비교는 원본 순서를 보존한다',()=>{
  const original=courses.map(c=>c.id);
  assert.equal(visibleCourses('summit').length,2);
  assert.equal(visibleCourses('fortress').length,2);
  assert.deepEqual(visibleCourses('all','duration').map(c=>c.minutes),[80,90,160,180]);
  assert.deepEqual(visibleCourses('all','distance').map(c=>c.km),[1.9,2.4,3.4,5.8]);
  assert.deepEqual(courses.map(c=>c.id),original);
  let ids=[];for(const c of courses.slice(0,3))ids=toggleCompared(ids,c.id);
  assert.throws(()=>toggleCompared(ids,courses[3].id),/최대 3개/);
  assert.deepEqual(toggleCompared(ids,courses[1].id),[courses[0].id,courses[2].id]);
  assert.throws(()=>toggleCompared(ids,'missing'),/찾지 못/);
});

test('선택한 코스 저장을 추가해도 이전 기록·즐겨찾기·GPX를 보존한다',()=>{
  const record={id:'r1',mountainId:'achasan',km:2,minutes:60,points:[]};
  const route={name:'내 GPX',km:2,segments:[]};
  const input={records:[record],favorites:['achasan'],routes:{bukhansan:route},courseSelections:{bukhansan:courses[0].id,bad:[],invalid:'<script>'}};
  const result=normalizeState(input);
  assert.deepEqual(result.records,[record]);assert.deepEqual(result.favorites,['achasan']);
  assert.deepEqual(result.routes.bukhansan,route);
  assert.deepEqual(result.courseSelections,{bukhansan:courses[0].id});
  assert.deepEqual(normalizeState({courseSelections:[]}).courseSelections,{});
});

test('실행 앱에서 코스 선택을 저장하고 강제 시작 요청도 GPS를 켜지 않는다',async()=>{
  const source=await fs.readFile(new URL('../android/app/src/main/assets/web/js/native-bundle.js',import.meta.url),'utf8');
  const nodes=new Map(),handlers=new Map(),calls=[];
  let scrollCalls=0,storageFails=false;
  let stored=JSON.stringify({user:{id:'test-user',name:'검증용'},favorites:['achasan']});
  const context={console,TextEncoder,TextDecoder,URL,btoa,atob,FormData:class{constructor(){return [];}},navigator:{onLine:false},location:{hash:'#home',protocol:'file:',href:'file:///web/index.html'},
    localStorage:{getItem:()=>stored,setItem:(key,value)=>{if(storageFails)throw Error('quota');stored=value;}},setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},
    AndroidTrail:{postMessage:message=>calls.push(JSON.parse(message))},
    document:{visibilityState:'visible',addEventListener:(event,handler)=>handlers.set(event,handler),querySelector:selector=>{
      if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',open:false,showModal(){this.open=true;},close(){this.open=false;},classList:{toggle(){},add(){},remove(){}},addEventListener(){}});
      return nodes.get(selector);
    }},addEventListener:(event,handler)=>handlers.set(event,handler),scrollTo(){scrollCalls++;}};
  context.window=context;vm.runInNewContext(source,context);await new Promise(resolve=>setImmediate(resolve));
  const {version}=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8'));assert.ok(nodes.get('#main').innerHTML.includes('산길따라 '+version));
  const click=(action,id)=>handlers.get('click')({target:{closest:()=>({disabled:false,dataset:{action,id}})}});
  await click('open-courses');assert.match(nodes.get('#main').innerHTML,/비교할 코스 4개/);
  await click('choose-course',courses[0].id);context.location.hash='#map';handlers.get('hashchange')();
  assert.equal(JSON.parse(stored).courseSelections.bukhansan,courses[0].id);
  assert.deepEqual(JSON.parse(stored).favorites,['achasan']);
  assert.match(nodes.get('#main').innerHTML,/GPS 안내 준비 중/);
  assert.match(nodes.get('#main').innerHTML,/data-action="start" disabled/);
  await click('start');assert.equal(calls.some(c=>c.action==='start'),false);
  await click('reset-course','bukhansan');
  assert.equal(JSON.parse(stored).courseSelections.bukhansan,undefined);
  assert.match(nodes.get('#main').innerHTML,/▶ GPS 산행 시작/);
  // 뒤늦은 서버 연결이 읽고 있는 코스 화면과 스크롤을 바꾸지 않아야 합니다.
  context.location.hash='#course/bukhan-baegundae';handlers.get('hashchange')();
  const beforeHTML=nodes.get('#main').innerHTML,beforeScroll=scrollCalls;
  const health=calls.find(call=>call.action==='api'&&call.path==='health');assert.ok(health);
  context.onTrailAPI({requestId:health.requestId,status:200,body:{mode:'https-server'}});
  await new Promise(resolve=>setImmediate(resolve));
  const session=calls.find(call=>call.action==='api'&&call.path==='auth/session');assert.ok(session);
  context.onTrailAPI({requestId:session.requestId,status:200,body:{user:null}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('#main').innerHTML,beforeHTML);
  assert.equal(scrollCalls,beforeScroll);
  const hallasan=discoveryMountains.find(m=>m.name==='한라산');
  context.location.hash='#home';handlers.get('hashchange')();
  handlers.get('input')({target:{id:'search',value:'한라산'}});
  assert.match(nodes.get('#mountain-grid').innerHTML,/한라산/);
  await click('detail',hallasan.id);context.location.hash='#mountain/'+hallasan.id;handlers.get('hashchange')();
  assert.match(nodes.get('#main').innerHTML,/참고 코스 4개/);assert.ok(nodes.get('#main').innerHTML.includes('national-facility-kind'));assert.ok(nodes.get('#main').innerHTML.includes('현재 영업'));
  const routeIds=nationalRoutesFor('한라산').map(r=>r.id);
  await click('national-gpx-favorite',routeIds[1]);const favoriteStored=stored;
  assert.ok(JSON.parse(stored).nationalRoutePersonal.guest.favorites.includes(routeIds[1]));
  storageFails=true;await click('national-gpx-favorite',routeIds[1]);storageFails=false;
  assert.equal(stored,favoriteStored);assert.match(nodes.get('#main').innerHTML,/★ 즐겨찾기에 저장됨|☆ 이 경로 즐겨찾기/);
  context.location.hash='#my';handlers.get('hashchange')();assert.match(nodes.get('#main').innerHTML,/저장한 전국 좌표 경로/);
  assert.ok(nodes.get('#main').innerHTML.includes('data-id="'+routeIds[1]+'"'));
  await click('open-national-route',routeIds[1]);assert.ok(nodes.get('#main').innerHTML.includes('value="'+routeIds[1]+'" selected'));
  const beforeRouteComparison=stored;
  await click('national-gpx-compare',routeIds[0]);await click('national-gpx-compare',routeIds[1]);
  assert.match(nodes.get('#main').innerHTML,/좌표 경로 2개 비교/);
  assert.equal(stored,beforeRouteComparison);
  await click('national-gpx-compare',nationalRoutesFor('설악산')[0].id);assert.match(nodes.get('#toast').textContent,/이 산의 경로/);
  await click('national-gpx-clear');assert.doesNotMatch(nodes.get('#main').innerHTML,/id="national-gpx-comparison"/);
  await click('national-route-export');const exported=calls.findLast(call=>call.action==='export');assert.ok(exported);assert.equal(JSON.parse(exported.content).format,'sangil-ttara-national-route-favorites');
  const backupText=JSON.stringify({format:'sangil-ttara-national-route-favorites',schemaVersion:1,favorites:[routeIds[2]]});
  const formFor=id=>{const submit={disabled:false,isConnected:true},error={textContent:''};return {id,isConnected:true,querySelector:selector=>selector==='button.primary'?submit:selector==='#form-error'?error:{files:[{size:backupText.length,text:async()=>backupText}]}};};
  const submitForm=form=>handlers.get('submit')({preventDefault(){},target:form});
  const beforeImport=stored;await click('national-route-import');await submitForm(formFor('national-route-backup-file-form'));
  assert.equal(stored,beforeImport);assert.match(nodes.get('#dialog-body').innerHTML,/추가 1개/);
  await click('close');await submitForm(formFor('national-route-restore-form'));assert.equal(stored,beforeImport);
  await click('national-route-import');await submitForm(formFor('national-route-backup-file-form'));
  storageFails=true;await submitForm(formFor('national-route-restore-form'));storageFails=false;assert.equal(stored,beforeImport);
  await submitForm(formFor('national-route-restore-form'));assert.ok(JSON.parse(stored).nationalRoutePersonal.guest.favorites.includes(routeIds[2]));
  await click('open-national-route',routeIds[2]);
  assert.doesNotMatch(nodes.get('#main').innerHTML,/data-action="start"/);
  await click('select',hallasan.id);assert.match(nodes.get('#toast').textContent,/공개자료 탐색 단계/);
  assert.equal(calls.some(call=>call.action==='start'),false);
});
