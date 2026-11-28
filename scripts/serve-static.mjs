import {staticFiles} from '../server/static-files.mjs';
// 외부 패키지가 필요 없는 로컬 미리보기 서버. 내 PC(127.0.0.1)에서만 접속됩니다.
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
const root=fileURLToPath(new URL('../web/',import.meta.url));
http.createServer(staticFiles(root)).listen(4173,'127.0.0.1',()=>{
  console.log('산길따라 미리보기: http://127.0.0.1:4173');
  if(process.argv.includes('--open')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:4173'],()=>{});
});
