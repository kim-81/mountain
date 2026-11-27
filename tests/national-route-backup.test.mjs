import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNationalRouteBackup,parseNationalRouteBackup,mergeNationalRouteBackup} from '../web/js/national-route-backup.js';
import {nationalRouteDataset} from '../web/js/national-routes-data.js';
const [a,b]=nationalRouteDataset.routes;
test('전국 즐겨찾기 백업은 경로 번호만 포함하고 중복·미지원 경로를 구분한다',()=>{
 const output=makeNationalRouteBackup({favorites:[a.id,b.id],user:{password:'never-export'},records:[{lat:37}]});
 assert.deepEqual(Object.keys(output),['format','schemaVersion','exportedAt','favorites']);assert.ok(!JSON.stringify(output).includes('password'));assert.ok(!JSON.stringify(output).includes('lat'));
 const parsed=parseNationalRouteBackup('\uFEFF'+JSON.stringify({...output,favorites:[a.id,a.id,b.id,'gpx-00000000000000']}));
 assert.deepEqual(parsed,{favorites:[a.id,b.id],unknown:1,duplicates:1,total:4});
 const current={favorites:[a.id]};const merged=mergeNationalRouteBackup(current,parsed);assert.deepEqual(merged.memory.favorites,[a.id,b.id]);assert.equal(merged.added,1);assert.equal(merged.existing,1);assert.deepEqual(current,{favorites:[a.id]});
 assert.equal(mergeNationalRouteBackup(merged.memory,parsed).added,0);
});
test('잘못된 형식·버전·과도한 크기의 즐겨찾기 파일은 목록 변경 전에 거부한다',()=>{
 const valid=makeNationalRouteBackup({favorites:[a.id]});
 for(const text of ['{',JSON.stringify({...valid,schemaVersion:2}),JSON.stringify({...valid,format:'sangil-ttara-records'}),JSON.stringify({...valid,favorites:['<script>']}),JSON.stringify({...valid,favorites:Array(2001).fill(a.id)}),' '.repeat(256*1024+1)])assert.throws(()=>parseNationalRouteBackup(text));
 assert.equal(parseNationalRouteBackup(JSON.stringify(makeNationalRouteBackup({favorites:[]}))).favorites.length,0);
});
