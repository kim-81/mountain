import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {encryptRecordBackup} from '../web/js/encrypted-backup.js';
import {makeRecordBackup} from '../web/js/record-files.js';
const password='example-backup-phrase-long';
const record={id:'backup-app-example',userId:'previous-owner',mountainId:'achasan',mode:'record-only',complete:false,startedAt:1700000000000,date:'가상 검사',km:0,minutes:1,points:[]};
async function app(records=[]){
 const source=await fs.readFile(new URL('../android/app/src/main/assets/web/js/native-bundle.js',import.meta.url),'utf8');const nodes=new Map(),handlers=new Map(),calls=[];let stored=JSON.stringify({user:{id:'current-owner',name:'가상 검사'},records}),fail=false;
 const context={console,crypto:webcrypto,TextEncoder,TextDecoder,URL,btoa,atob,FormData:class{constructor(form){return form.fields||[];}},navigator:{onLine:false},location:{hash:'#my',protocol:'file:',href:'file:///web/index.html#my'},localStorage:{getItem:()=>stored,setItem:(k,value)=>{if(fail)throw Error('quota');stored=value;}},setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},AndroidTrail:{postMessage:message=>calls.push(JSON.parse(message))},document:{visibilityState:'visible',addEventListener:(n,f)=>handlers.set(n,f),querySelector:s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',open:false,showModal(){this.open=true;},close(){this.open=false;},classList:{add(){},remove(){},toggle(){}},addEventListener(){}});return nodes.get(s);}},addEventListener(){},scrollTo(){}};context.window=context;vm.runInNewContext(source,context);await new Promise(r=>setImmediate(r));
 return {nodes,calls,stored:()=>stored,fail:v=>{fail=v;},click:action=>handlers.get('click')({target:{closest:()=>({disabled:false,dataset:{action}})}}),submit:(id,fields=[],file)=>{const inputs=[{value:password},{value:password}];const form={id,fields,isConnected:true,querySelector:s=>s==='input[type="file"]'?{files:[file]}:null,querySelectorAll:()=>inputs};return {inputs,done:handlers.get('submit')({preventDefault(){},target:form})};}};
}
const exportFields=[['backupPassword',password],['backupRepeat',password],['understand','on']];
test('실행 앱은 암호문만 네이티브 저장에 넘기고 비밀번호 필드를 지우며 기존 자료를 바꾸지 않는다',async()=>{
 const a=await app([record]),before=a.stored();await a.click('account');assert.ok(a.nodes.get('#dialog-body').innerHTML.includes('data-action="export-encrypted"'));assert.ok(!a.nodes.get('#dialog-body').innerHTML.includes('data-action="export"'));await a.click('export-encrypted');const operation=a.submit('encrypted-export-form',exportFields);await operation.done;const output=a.calls.find(c=>c.action==='export');assert.ok(output);assert.equal(JSON.parse(output.content).format,'sangil-ttara-encrypted-records');assert.ok(!output.content.includes(password));assert.ok(!output.content.includes('previous-owner'));assert.equal(a.stored(),before);assert.ok(operation.inputs.every(i=>i.value===''));
});
test('암호화 중 창을 닫으면 늦게 끝난 작업이 파일을 내보내지 않는다',async()=>{
 const a=await app([record]);await a.click('export-encrypted');const operation=a.submit('encrypted-export-form',exportFields);await a.click('close');await operation.done;assert.equal(a.calls.some(c=>c.action==='export'),false);assert.ok(operation.inputs.every(i=>i.value===''));
});
test('잘못된 비밀번호는 자료를 보존하고 복호화 후에도 확인·중복·저장 실패 복구를 거쳐야 추가한다',async()=>{
 const cipher=await encryptRecordBackup(JSON.stringify(makeRecordBackup([record])),password),file={size:cipher.length,text:async()=>cipher},a=await app();
 await a.click('import-records');await a.submit('backup-file-form',[['backupPassword','wrong-backup-phrase-long']],file).done;assert.equal(JSON.parse(a.stored()).records.length,0);
 await a.click('import-records');await a.submit('backup-file-form',[['backupPassword',password]],file).done;assert.ok(a.nodes.get('#dialog-body').innerHTML.includes('1개 추가'));assert.equal(JSON.parse(a.stored()).records.length,0);
 a.fail(true);await a.submit('restore-records-form').done;a.fail(false);assert.equal(JSON.parse(a.stored()).records.length,0);await a.submit('restore-records-form').done;const records=JSON.parse(a.stored()).records;assert.equal(records.length,1);assert.equal(records[0].userId,'current-owner');assert.equal(records[0].complete,false);
});
test('파일을 읽는 동안 창을 바꾸면 이전 일반 JSON 작업도 새 복원 화면을 덮어쓰지 않는다',async()=>{
 const a=await app();await a.click('national-route-import');assert.ok(!a.nodes.get('#dialog-body').innerHTML.includes('name="backupPassword"'));let release;const file={size:200,text:()=>new Promise(r=>{release=r;})};await a.click('import-records');assert.ok(a.nodes.get('#dialog-body').innerHTML.includes('name="backupPassword"'));const operation=a.submit('backup-file-form',[],file);await a.click('close');await a.click('import-records');release(JSON.stringify(makeRecordBackup([record])));await operation.done;assert.ok(a.nodes.get('#dialog-body').innerHTML.includes('backup-file-form'));assert.equal(JSON.parse(a.stored()).records.length,0);
});
