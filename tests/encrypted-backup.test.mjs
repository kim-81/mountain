import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptRecordBackup,decryptRecordBackup,isEncryptedRecordBackup} from '../web/js/encrypted-backup.js';
import {makeRecordBackup,parseRecordBackup} from '../web/js/record-files.js';
const password='example-backup-phrase-long';
const record={id:'encrypted-example',userId:'private-owner-example',mountainId:'achasan',mode:'record-only',complete:false,startedAt:1700000000000,date:'예시',km:1,minutes:30,points:[{lat:37.5,lng:127,time:1700000000000,accuracy:5}]};
const text=()=>JSON.stringify(makeRecordBackup([record]));
test('암호화 파일은 비밀번호·좌표·회원 정보를 평문으로 포함하지 않고 기존 기록으로 복원한다',async()=>{
 const input=text(),encrypted=await encryptRecordBackup(input,password);assert.ok(isEncryptedRecordBackup(encrypted));
 for(const value of [password,'37.5','private-owner-example','encrypted-example'])assert.ok(!encrypted.includes(value));
 const restored=parseRecordBackup(await decryptRecordBackup(encrypted,password),[{id:'achasan'}]);assert.equal(restored[0].points[0].lat,37.5);assert.equal(restored[0].complete,false);assert.equal(restored[0].mode,'record-only');assert.equal(restored[0].userId,undefined);
});
test('같은 비밀번호·기록도 무작위 salt·IV를 사용하며 틀린 비밀번호와 데이터 변조를 거부한다',async()=>{
 const a=JSON.parse(await encryptRecordBackup(text(),password)),b=JSON.parse(await encryptRecordBackup(text(),password));assert.notEqual(a.kdf.salt,b.kdf.salt);assert.notEqual(a.cipher.iv,b.cipher.iv);assert.notEqual(a.data,b.data);
 await assert.rejects(decryptRecordBackup(JSON.stringify(a),'wrong-backup-phrase-long'),/일치하지 않거나/);
 a.data=(a.data[0]==='A'?'B':'A')+a.data.slice(1);await assert.rejects(decryptRecordBackup(JSON.stringify(a),password),/손상/);
});
test('파일이 제시하는 과도한 연산·잘못된 IV와 형식·짧은 비밀번호는 차단한다',async()=>{
 const a=JSON.parse(await encryptRecordBackup(text(),password));a.kdf.iterations=999999999;await assert.rejects(decryptRecordBackup(JSON.stringify(a),password),/지원하지/);a.kdf.iterations=600000;a.cipher.iv='AAAA';await assert.rejects(decryptRecordBackup(JSON.stringify(a),password),/길이/);
 await assert.rejects(encryptRecordBackup(text(),'short'),/12~128/);await assert.rejects(encryptRecordBackup(text(),'  spaced-backup-phrase '),/공백/);assert.equal(isEncryptedRecordBackup(text()),false);
});
test('서로 다른 기기의 한글 조합 표현도 NFC 정규화로 같은 백업 비밀번호가 된다',async()=>{
 const korean='한글백업을위한긴비밀번호예시',plain=text();const encrypted=await encryptRecordBackup(plain,korean.normalize('NFD'));assert.equal(await decryptRecordBackup(encrypted,korean),plain);
});
