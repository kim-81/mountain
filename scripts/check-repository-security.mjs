import {execFileSync} from 'node:child_process';
import {privateFilePath} from '../server/private-files.mjs';
import {privateContentReason} from '../server/private-content.mjs';
const git=args=>execFileSync('git',args,{maxBuffer:128*1024*1024,windowsHide:true});
try{
 const mode=process.argv[2]||'--staged',findings=[],cache=new Map();let files=0;
 const check=(name,blob)=>{
  files++;
  if(privateFilePath(name,{repository:true})){findings.push({path:name,reason:'비공개 파일 경로'});return;}
  // 과거에 공개 승인된 APK는 바이너리 원문 검사 대상이 아닙니다.
  if(/\.apk$/i.test(name))return;
  const kind=name==='.env.example'||name.startsWith('tests/fixtures/기능검사용-')?name:name.toLowerCase().endsWith('.json')?'json':'text',key=kind+'\0'+blob;
  if(!cache.has(key))cache.set(key,privateContentReason(name,git(['cat-file','blob',blob])));
  const reason=cache.get(key);if(reason)findings.push({path:name,reason});
 };
 if(mode==='--staged'){
  const names=git(['diff','--cached','--name-only','--diff-filter=ACMR','-z']).toString('utf8').split('\0').filter(Boolean);
  for(const name of names){if(/\.apk$/i.test(name)){findings.push({path:name,reason:'새 APK 공개는 별도 검증·승인 필요'});continue;}const entry=git(['ls-files','--stage','-z','--',name]).toString('utf8');if(entry.startsWith('120000 ')){findings.push({path:name,reason:'검토되지 않은 연결 파일'});continue;}check(name,git(['rev-parse',':'+name]).toString().trim());}
 }else if(mode==='--history'||mode==='--commit'){
  const revisions=mode==='--history'?git(['rev-list','--all']).toString().trim().split('\n').filter(Boolean):[process.argv[3]||'HEAD'];
  for(const rev of revisions){
   for(const entry of git(['ls-tree','-r','-z',rev]).toString('utf8').split('\0').filter(Boolean)){
    const split=entry.indexOf('\t'),meta=entry.slice(0,split),name=entry.slice(split+1),[permission,type,blob]=meta.split(' ');
    if(type!=='blob')continue;if(permission==='120000'){findings.push({path:name,reason:'검토되지 않은 연결 파일'});continue;}
    check(name,blob);
   }
  }
 }else throw Error('사용법: --staged | --commit HEAD | --history');
 const unique=[...new Map(findings.map(f=>[f.path+'|'+f.reason,f])).values()];
 console.log(JSON.stringify({mode,checkedFileVersions:files,findings:unique,passed:unique.length===0,apkBinaryContentInspected:false},null,2));
 if(unique.length)process.exitCode=1;
}catch{console.error('저장소 보안 검사를 완료하지 못했습니다. Git 저장소와 Node.js 실행 환경을 확인해 주세요.');process.exitCode=1;}
