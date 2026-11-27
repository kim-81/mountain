import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

test('이전 서버에 연결된 앱은 코스 일정을 기기에 저장하며 저장 실패 시 목록을 되돌린다',async()=>{
 const source=await fs.readFile(new URL('../android/app/src/main/assets/web/js/native-bundle.js',import.meta.url),'utf8');
 for(const failStorage of [false,true]){
  const user={id:'schedule-test-user',name:'검사용'};
  let stored=JSON.stringify({user,coursePersonal:{'schedule-test-user':{favorites:['bukhan-baegundae']},guest:{favorites:['bukhan-bogungmun']}}}),fail=false;const nodes=new Map(),handlers=new Map(),calls=[];
  const context={crypto:webcrypto,console,TextEncoder,TextDecoder,URL,btoa,atob,FormData:class{constructor(form){this.values=form.values;}*[Symbol.iterator](){yield* Object.entries(this.values);}},
   navigator:{onLine:true},location:{hash:'#home',protocol:'file:',href:'file:///web/index.html'},
   localStorage:{getItem:()=>stored,setItem:(key,value)=>{if(fail)throw Error('QuotaExceededError');stored=value;}},setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},
   AndroidTrail:{postMessage(message){const m=JSON.parse(message);calls.push(m);if(m.action==='api')queueMicrotask(()=>context.onTrailAPI({requestId:m.requestId,status:200,body:m.path==='health'?{mode:'https-server'}:m.path==='auth/session'?{user}:m.path==='plans'?{plans:[]}:{reviews:[]}}));}},
   document:{visibilityState:'visible',addEventListener:(name,handler)=>handlers.set(name,handler),querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',open:false,showModal(){this.open=true;},close(){this.open=false;},classList:{toggle(){},add(){},remove(){}},addEventListener(){}});return nodes.get(selector);}},addEventListener:(name,handler)=>handlers.set(name,handler),scrollTo(){}};
  context.window=context;vm.runInNewContext(source,context);await new Promise(resolve=>setImmediate(resolve));
  const click=(action,id,courseId)=>handlers.get('click')({target:{closest:()=>({disabled:false,dataset:{action,id,courseId}})}});
  await click('plan','bukhansan','bukhan-baegundae');
  assert.match(nodes.get('#dialog-body').innerHTML,/현재 서버는 새 코스 일정 저장을 지원하지 않아/);
  assert.match(nodes.get('#dialog-body').innerHTML,/value="백운대탐방지원센터"/);
  const button={disabled:false,isConnected:true},error={textContent:''};
  const form={id:'plan-form',dataset:{},values:{planCourse:'bukhan-baegundae',title:'검사용 모임',date:'2026-12-20',time:'09:00',place:'백운대탐방지원센터'},querySelector:s=>s==='button.primary'?button:error};
  fail=failStorage;await handlers.get('submit')({preventDefault(){},target:form});
  assert.equal(calls.some(c=>c.action==='api'&&c.path==='plans'&&c.method==='POST'),false);
  if(failStorage){assert.match(error.textContent,/저장 공간/);assert.equal(JSON.parse(stored).plans?.length||0,0);await click('course-favorite','bukhan-baegundae');fail=false;await click('course-favorite','bukhan-fortress');assert.deepEqual(JSON.parse(stored).coursePersonal['schedule-test-user'].favorites,['bukhan-baegundae','bukhan-fortress']);}
  else{const plans=JSON.parse(stored).plans;assert.equal(plans.length,1);assert.equal(plans[0].storage,'device');assert.equal(plans[0].courseId,'bukhan-baegundae');assert.equal(plans[0].courseSnapshot.km,1.9);await click('share',plans[0].id);assert.match(nodes.get('#dialog-body').innerHTML,/코스 일정 코드 공유/);assert.doesNotMatch(nodes.get('#dialog-body').innerHTML,/공유 링크<textarea/);
   const deletion={id:'delete-account-form',dataset:{},values:{password:'mock-only',confirm:'탈퇴',removeLocal:'on'},querySelector:s=>s==='button.primary'?button:error};
   await handlers.get('submit')({preventDefault(){},target:deletion});
   assert.equal(JSON.parse(stored).coursePersonal['schedule-test-user'],undefined);
   assert.deepEqual(JSON.parse(stored).coursePersonal.guest.favorites,['bukhan-bogungmun']);}
 }
});
