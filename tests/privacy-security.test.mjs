import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {once} from 'node:events';
import {privateFilePath} from '../server/private-files.mjs';
import {privateContentReason} from '../server/private-content.mjs';
import {staticFiles} from '../server/static-files.mjs';
import {serverConfig} from '../server/config.mjs';
import {publicReview} from '../server/review-photos.mjs';
test('인증키·DB·실제 고객 내보내기와 이름이 바뀐 DB도 검사하며 비밀 값 자체를 반환하지 않는다',()=>{
 for(const name of ['elsewhere/customer.sqlite-wal','elsewhere/signing.jks','web/.env','nested/gps-points.jsonl','backups/customer.json'])assert.equal(privateFilePath(name,{repository:true}),true);
 for(const name of ['web/js/app.js','.env.example','.githooks/pre-push'])assert.equal(privateFilePath(name,{repository:true}),false);
 const secret='gh'+'p_'+'a'.repeat(40),reason=privateContentReason('web/config.js',Buffer.from('const key="'+secret+'";'));assert.ok(reason);assert.ok(!reason.includes(secret));
 assert.ok(privateContentReason('harmless.json',Buffer.from('SQLite format 3\0secret')));
 assert.ok(privateContentReason('copy.json',Buffer.from(JSON.stringify({format:'sangil-ttara-records',records:[{id:'example'}]}))));
 assert.ok(privateContentReason('renamed.json',Buffer.from(JSON.stringify({schemaVersion:1,records:[{startedAt:1000,points:[]}]}))));
 assert.ok(privateContentReason('renamed.json',Buffer.from('[{"lat":37,"lng":127,"time":1000}]')));
 assert.equal(privateFilePath('elsewhere/customer.sqlite.backup',{repository:true}),true);
 assert.equal(privateFilePath('outputs/new-release.apk',{repository:true}),true);
 assert.ok(privateContentReason('.env.example',Buffer.from('KMA_SERVICE_KEY='+('a'.repeat(40)))));
 assert.ok(privateContentReason('settings.json',Buffer.from(JSON.stringify({serviceKey:'a'.repeat(40)}))));
 assert.ok(privateContentReason('renamed.txt',Buffer.from('{"format":"sangil-ttara-encrypted-records"}')));
 assert.equal(privateContentReason('public-mountains.json',Buffer.from('{"mountains":[{"name":"한라산","lat":33}]}')),null);
 assert.ok(privateContentReason('tests/fixtures/기능검사용-가상기록.json',Buffer.from('{"records":["changed"]}')));
});
test('공개 웹 폴더 안의 DB 저장 설정은 시작 전에 차단한다',()=>{
 const web=path.resolve('web');for(const candidate of [web,path.join(web,'private')])assert.throws(()=>serverConfig({SANGIL_DATA_DIR:candidate}),/공개 웹 폴더 밖/);
 assert.ok(serverConfig({SANGIL_DATA_DIR:path.resolve('private-data')}).dataDirectory);
});
test('공개 후기는 허용된 필드만 반환하고 본인 외에는 내부 회원 ID를 숨긴다',()=>{
 const row={id:'a'.repeat(32),owner_id:'private-user-id',nickname:'공개별명',mountain_id:'achasan',content:JSON.stringify({text:'공개 후기',rating:5,date:'2026-11-29',photos:[],userId:'private-user-id',internalNote:'private-note'})};
 const publicData=publicReview(row);assert.equal(publicData.userId,undefined);assert.equal(publicData.internalNote,undefined);assert.ok(!JSON.stringify(publicData).includes('private-user-id'));assert.equal(publicReview(row,'private-user-id').userId,'private-user-id');
});
test('서버는 잘못 들어온 비공개 파일·이중 인코딩 경로·외부 링크를 제공하지 않고 공개 파일만 제공한다',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'sangil-security-')),web=path.join(root,'web');await fs.mkdir(web);
 for(const [name,text] of Object.entries({'index.html':'<html>public</html>','.env':'not-real-key','customer.sqlite':'not-real-db','app.key':'not-real-private','gps-points.jsonl':'not-real-gps','harmless.txt':'not-public-extension','app.js':'console.log(1)'}))await fs.writeFile(path.join(web,name),text);
 await fs.mkdir(path.join(web,'.private'));await fs.writeFile(path.join(web,'.private','data.json'),'private');
 await fs.writeFile(path.join(root,'private.json'),'outside-private');
 // Windows의 일반 사용자 권한에서도 디렉터리 junction으로 외부 링크 차단을 검증합니다.
 await fs.mkdir(path.join(root,'outside'));await fs.writeFile(path.join(root,'outside','data.json'),'outside-private');
 await fs.symlink(path.join(root,'outside'),path.join(web,'linked'),process.platform==='win32'?'junction':'dir');
 const server=http.createServer(staticFiles(web));server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 try{
  for(const url of ['/.env','/customer.sqlite','/app.key','/gps-points.jsonl','/.private/data.json','/linked/data.json','/harmless.txt','/%252eenv','/..%2fprivate.json','/%5c..%5cprivate.json']){const response=await fetch(origin+url);assert.notEqual(response.status,200,url);assert.ok(!(await response.text()).includes('private'));}
  const publicPage=await fetch(origin+'/');assert.equal(publicPage.status,200);assert.ok(publicPage.headers.get('content-security-policy').includes("script-src 'self'"));assert.equal(publicPage.headers.get('referrer-policy'),'no-referrer');
  assert.equal((await fetch(origin+'/app.js',{method:'HEAD'})).status,200);assert.equal((await fetch(origin+'/index.html',{method:'POST'})).status,405);
 }finally{server.closeAllConnections?.();await new Promise(r=>server.close(r));const resolved=path.resolve(root);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('sangil-security-'))throw Error('검사 폴더 범위 오류');await fs.rm(resolved,{recursive:true,force:true});}
});
