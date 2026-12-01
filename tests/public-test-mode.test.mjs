import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {once} from 'node:events';import {openDatabase} from '../server/database.mjs';import {createAPI} from '../server/api.mjs';import {productionEnvironment} from '../scripts/serve-production.mjs';
test('공개 테스트 모드는 기본으로 개인정보 API를 막고 기존 DB를 보존한다',async()=>{
 assert.equal(productionEnvironment({SANGIL_PUBLIC_ORIGIN:'https://example.test',SANGIL_DATA_DIR:'./private-test'}).SANGIL_PUBLIC_TEST_MODE,'1');
 const db=openDatabase(':memory:');db.prepare('INSERT INTO users VALUES(?,?,?,?)').run('existing','example','salt','hash');
 const server=http.createServer(createAPI(db,{publicTestMode:true}));server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 try{
  const health=await(await fetch(base+'/api/health')).json();assert.equal(health.features.publicTestMode,1);assert.equal(health.features.nationalReviews,0);
  assert.deepEqual(await(await fetch(base+'/api/auth/session')).json(),{user:null});
  for(const route of ['/api/plans','/api/reviews','/api/account/export','/api/photos/example'])assert.equal((await fetch(base+route)).status,503);
  assert.equal((await fetch(base+'/api/auth/register',{method:'POST',headers:{'content-type':'application/json',origin:base,'x-sangil-request':'1'},body:JSON.stringify({nickname:'new',password:'example-password'})})).status,503);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));db.close();}
});
