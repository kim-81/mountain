import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('커밋 직전 검사는 숨긴 비밀 값·기록·강제 추가한 DB를 차단하고 값 자체는 출력하지 않는다',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'sangil-git-security-'));const git=args=>execFileSync('git',args,{cwd:root,windowsHide:true,stdio:'pipe'});
 const run=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/check-repository-security.mjs',import.meta.url)),'--staged'],{cwd:root,windowsHide:true,encoding:'utf8'});
 try{
  git(['init']);await fs.writeFile(path.join(root,'app.js'),'export const appName="산길따라";');git(['add','app.js']);assert.equal(run().status,0);
  const secret='gh'+'p_'+'x'.repeat(40);await fs.writeFile(path.join(root,'config.js'),'export const token="'+secret+'";');git(['add','config.js']);const result=run();assert.equal(result.status,1);assert.ok(result.stdout.includes('config.js'));assert.ok(!result.stdout.includes(secret));assert.ok(!result.stderr.includes(secret));
  await fs.writeFile(path.join(root,'config.js'),'export const token="";');git(['add','config.js']);await fs.writeFile(path.join(root,'customer.sqlite'),'SQLite format 3\0private-example');git(['add','customer.sqlite']);assert.equal(run().status,1);
 }finally{const resolved=path.resolve(root);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('sangil-git-security-'))throw Error('검사 폴더 범위 오류');await fs.rm(resolved,{recursive:true,force:true});}
});
