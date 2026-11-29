import test from 'node:test';
import assert from 'node:assert/strict';
import {recordMonth,recordMonths,filteredRecords,recordLibraryResults} from '../web/js/record-library.js';
const mountains=[{id:'example-a',name:'예시 가산'},{id:'example-b',name:'예시 나산'}];
const records=[
 {id:'example-1',mountainId:'example-a',date:'2026. 11. 30.',startedAt:Date.parse('2026-11-30T01:00:00Z'),km:2,minutes:60,points:[],mode:'record-only'},
 {id:'example-2',mountainId:'example-b',date:'2026. 12. 1.',startedAt:Date.parse('2026-11-30T15:00:00Z'),km:5,minutes:120,points:[],complete:true},
 {id:'example-3',mountainId:'example-a',date:'이전 예시 기록',km:1,minutes:30,points:[]}
];
test('기록 월은 한국시간 월 경계를 적용하고 이전 기록의 날짜 미확인을 보존한다',()=>{
 assert.equal(recordMonth(records[0]),'2026-11');assert.equal(recordMonth(records[1]),'2026-12');
 assert.equal(recordMonth(records[2]),'unknown');assert.equal(recordMonth({startedAt:Infinity}),'unknown');
 assert.equal(recordMonth({startedAt:1e30}),'unknown');
 assert.equal(recordMonths(records).length,3);
});
test('기록 검색·월·방식·정렬은 함께 적용되며 원본 배열과 GPS를 변경하지 않는다',()=>{
 const before=JSON.stringify(records);
 assert.deepEqual(filteredRecords(records,mountains,{query:' 예시 가산 ',mode:'record-only',month:'2026-11'}).map(r=>r.id),['example-1']);
 assert.deepEqual(filteredRecords(records,mountains,{sort:'recent'}).map(r=>r.id),['example-2','example-1','example-3']);
 assert.deepEqual(filteredRecords(records,mountains,{sort:'oldest'}).map(r=>r.id),['example-3','example-1','example-2']);
 assert.deepEqual(filteredRecords(records,mountains,{sort:'distance'}).map(r=>r.km),[5,2,1]);
 assert.deepEqual(filteredRecords(records,mountains,{mode:'guided',month:'unknown'}).map(r=>r.id),['example-3']);
 assert.equal(JSON.stringify(records),before);
});
test('기록 목록은 결과 없음과 기록 없음을 구분하고 표시 문자열을 이스케이프한다',()=>{
 assert.ok(recordLibraryResults([],mountains).includes('아직 기록된 걸음이 없어요'));
 assert.ok(recordLibraryResults(records,mountains,{query:'없는예시산'}).includes('기존 기록은 그대로'));
 const html=recordLibraryResults([{...records[0],id:'bad"onclick="x',date:'<script>test</script>'}],mountains);
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));
 assert.ok(!html.includes('id="bad"onclick'));assert.ok(html.includes('data-action="record-detail"'));
 const many=Array.from({length:30},(_,i)=>({...records[0],id:'example-'+i}));
 assert.equal((recordLibraryResults(many,mountains).match(/class="panel record"/g)||[]).length,24);
 assert.equal((recordLibraryResults(many,mountains,{limit:48}).match(/class="panel record"/g)||[]).length,30);
});
