import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {planCourseFields,resolvePlanChoice,serverSupportsCoursePlan} from '../web/js/plan-course.js';
import {bukhansanCourses} from '../web/js/course-data.js';
import {catalogMountains} from '../web/js/catalog.js';
import {encodePlan,decodePlan} from '../web/js/core.js';
import {openDatabase} from '../server/database.mjs';
import {createAPI} from '../server/api.mjs';

test('코스 일정은 산과 코스 ID를 함께 검증하며 외부 표시값을 그대로 신뢰하지 않는다',()=>{
  for(const course of bukhansanCourses){
    const fields=resolvePlanChoice(course.id,catalogMountains);
    assert.equal(fields.courseSnapshot.name,course.name);
    assert.equal(fields.courseSnapshot.start,course.start);
    assert.equal(fields.courseSnapshot.km,course.km);
    assert.equal(planCourseFields({...fields,courseSnapshot:{name:'가짜 이름'}}).courseSnapshot.name,course.name);
    assert.throws(()=>planCourseFields({...fields,mountainId:'achasan'}));
  }
  assert.deepEqual(resolvePlanChoice('legacy:achasan',catalogMountains),{mountainId:'achasan'});
  assert.throws(()=>resolvePlanChoice('missing',catalogMountains));
});

test('공유 코드는 코스 정보를 보존하고 이전 형식과 호환되며 이전 서버는 기기 저장으로 구분한다',()=>{
  const base={id:'example',mountainId:'bukhansan',title:'공개 장소 모임',date:'2026-12-20',time:'09:00',place:'백운대탐방지원센터'};
  const result=decodePlan(encodePlan({...base,courseId:'bukhan-baegundae'}),catalogMountains);
  assert.equal(result.courseId,'bukhan-baegundae');assert.equal(result.courseSnapshot.km,1.9);
  assert.equal(decodePlan(encodePlan(base),catalogMountains).courseId,undefined);
  const old={available:true,user:{id:'example'}};
  assert.equal(serverSupportsCoursePlan(old,'bukhan-baegundae'),false);
  assert.equal(serverSupportsCoursePlan(old,null),true);
  assert.equal(serverSupportsCoursePlan({...old,features:{coursePlans:1}},'bukhan-baegundae'),true);
});

test('서버는 코스 일정을 두 계정에 같은 정보로 공유하고 잘못 연결된 코스는 거부한다',async()=>{
  const db=openDatabase(':memory:');const api=createAPI(db);
  const server=http.createServer((req,res)=>api(req,res));server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin=`http://127.0.0.1:${server.address().port}`;
  const call=async(path,method='GET',body,cookie='')=>{const r=await fetch(origin+'/api/'+path,{method,headers:{'Content-Type':'application/json',Origin:origin,'X-Sangil-Request':'1',Cookie:cookie},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
  try{
    assert.equal((await call('health')).data.features.coursePlans,1);
    const a=await call('auth/register','POST',{nickname:'코스일정검사A',password:'example-password-a'});
    const b=await call('auth/register','POST',{nickname:'코스일정검사B',password:'example-password-b'});
    for(const course of bukhansanCourses){
      const input={mountainId:'bukhansan',courseId:course.id,courseSnapshot:{name:'클라이언트 변조'},title:course.name+' 모임',date:'2026-12-20',time:'09:00',place:course.start};
      const created=await call('plans','POST',input,a.cookie);assert.equal(created.status,201);
      assert.equal(created.data.plan.courseSnapshot.name,course.name);
      const received=await call('plans/'+created.data.plan.id,'GET',undefined,b.cookie);
      assert.equal(received.data.plan.courseId,course.id);
      assert.deepEqual(received.data.plan.courseSnapshot,created.data.plan.courseSnapshot);
    }
    const invalid=await call('plans','POST',{mountainId:'achasan',courseId:'bukhan-baegundae',title:'오류 검사',date:'2026-12-20',time:'09:00',place:'공개 장소'},a.cookie);
    assert.equal(invalid.status,400);
    const legacy=await call('plans','POST',{mountainId:'achasan',title:'기존 모임',date:'2026-12-20',time:'09:00',place:'공개 장소'},a.cookie);
    assert.equal(legacy.status,201);assert.equal(legacy.data.plan.courseId,undefined);
  }finally{server.close();server.closeAllConnections();await once(server,'close');db.close();}
});
