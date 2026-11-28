import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {openDatabase} from '../server/database.mjs';
import {createAPI} from '../server/api.mjs';
import {reviewMountainIds} from '../web/js/review-mountains.js';
import {discoveryMountains} from '../web/js/discovery.js';
import {serverSupportsMountainReviews,reviewStorageFor} from '../web/js/review-client.js';
const mountain=discoveryMountains.find(m=>m.name==='한라산').id;
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0z8AAAAASUVORK5CYII=';
test('전국 후기 식별자는 검색 산 106곳과 같고 이전 서버에서는 기기 저장을 선택한다',()=>{
 assert.equal(reviewMountainIds.length,106);assert.deepEqual([...reviewMountainIds].sort(),discoveryMountains.map(m=>m.id).sort());
 const old={available:true,features:{}},updated={available:true,features:{nationalReviews:1}};
 assert.equal(serverSupportsMountainReviews(old,'achasan'),true);assert.equal(serverSupportsMountainReviews(old,mountain),false);assert.equal(serverSupportsMountainReviews(updated,mountain),true);assert.equal(serverSupportsMountainReviews(updated,'national-unknown'),false);
 assert.equal(reviewStorageFor(old,mountain),'device');assert.equal(reviewStorageFor(updated,mountain),'server');assert.equal(reviewStorageFor(updated,mountain,{storage:'device'}),'device');assert.equal(reviewStorageFor(old,mountain,{storage:'server'}),'server');
});
test('전국 산 후기·사진을 두 계정으로 저장·조회·수정·삭제하고 알 수 없는 산과 타인 변경을 거부한다',async()=>{
 const db=openDatabase(':memory:'),server=http.createServer(createAPI(db));server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 async function call(path,method='GET',body,cookie=''){const response=await fetch(origin+'/api/'+path,{method,headers:{Origin:origin,'X-Sangil-Request':'1','Content-Type':'application/json',Cookie:cookie},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
 try{
  assert.equal((await call('health')).data.features.nationalReviews,1);
  const a=await call('auth/register','POST',{nickname:'전국후기A',password:'sample-review-a'}),b=await call('auth/register','POST',{nickname:'전국후기B',password:'sample-review-b'});
  const input={id:'c'.repeat(32),mountainId:mountain,text:'한라산 예시 후기',rating:5,photos:[png]};
  assert.equal((await call('reviews','POST',input)).status,401);
  const created=await call('reviews','POST',input,a.cookie);assert.equal(created.status,200);assert.equal(created.data.review.mountainId,mountain);
  const photo=await fetch(origin+created.data.review.photos[0]);assert.equal(photo.status,200);assert.equal(photo.headers.get('content-type'),'image/png');
  const page=await call('reviews/page/'+mountain+'/0','GET',undefined,b.cookie);assert.equal(page.status,200);assert.equal(page.data.total,1);assert.equal(page.data.reviews[0].text,input.text);
  assert.equal(page.data.reviews[0].userId,undefined);assert.equal((await call('reviews/page/'+mountain+'/0')).data.reviews[0].userId,undefined);assert.equal((await call('reviews/page/'+mountain+'/0','GET',undefined,a.cookie)).data.reviews[0].userId,a.data.user.id);
  assert.equal((await call('reviews/page/achasan/0')).data.total,0);
  assert.equal((await call('reviews/page/national-unknown/0')).status,400);
  assert.equal((await call('reviews','POST',{...input,id:'d'.repeat(32),mountainId:'national-unknown'},a.cookie)).status,400);
  assert.equal((await call('reviews','POST',{...input,text:'타인 수정'},b.cookie)).status,403);
  const updated=await call('reviews','POST',{...input,text:'수정한 전국 후기',photos:created.data.review.photos,revision:created.data.review.revision},a.cookie);assert.equal(updated.status,200);
  assert.equal((await call('reviews/'+input.id,'DELETE',{},b.cookie)).status,403);
  assert.equal((await call('reviews/'+input.id,'DELETE',{},a.cookie)).status,200);assert.equal((await call('reviews/page/'+mountain+'/0')).data.total,0);
 }finally{server.closeAllConnections?.();await new Promise(r=>server.close(r));db.close();}
});
