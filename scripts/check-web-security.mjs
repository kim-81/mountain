// 설치된 Edge로 격리된 임시 웹 화면을 검사합니다. 사용자 브라우저 프로필을 사용하지 않습니다.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {staticFiles} from '../server/static-files.mjs';
import {createAPI} from '../server/api.mjs';
import {openDatabase} from '../server/database.mjs';
import {decodeReviewPhoto} from '../server/review-photos.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'sangil-browser-security-')),web=path.join(root,'web');
let server,db,photosChecked=0;
try{
 await fs.cp(fileURLToPath(new URL('../web/',import.meta.url)),web,{recursive:true});
 const index=path.join(web,'index.html');await fs.appendFile(index,'<script>document.documentElement.setAttribute("data-unsafe-inline-executed","true")</script><script src="security-photo-probe.js"></script>');
 await fs.writeFile(path.join(web,'security-photo-probe.js'),`(async()=>{try{for(const mime of ['image/jpeg','image/png','image/webp']){const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;canvas.getContext('2d').fillRect(0,0,2,2);const data=canvas.toDataURL(mime);if(!data.startsWith('data:'+mime+';'))throw Error();const response=await fetch('/security-photo-probe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mime,data})});if(!response.ok)throw Error();const original=await createImageBitmap(new Blob([Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))],{type:mime})),clean=await createImageBitmap(await response.blob());if(clean.width!==original.width||clean.height!==original.height)throw Error();const pixels=image=>{const c=document.createElement('canvas');c.width=2;c.height=2;const x=c.getContext('2d');x.drawImage(image,0,0);return Array.from(x.getImageData(0,0,2,2).data).join(',')};if(pixels(original)!==pixels(clean))throw Error();original.close();clean.close();}document.documentElement.setAttribute('data-photo-security-checked','true');}catch{document.documentElement.setAttribute('data-photo-security-checked','failed');}})();`);
 const serve=staticFiles(web);db=openDatabase(':memory:');const api=createAPI(db);
 server=http.createServer(async(req,res)=>{
  // 임시 검사 서버만의 진입점. 실제 고객 사진·계정은 사용하지 않습니다.
  if(req.url==='/security-photo-probe'&&req.method==='POST'){
   try{
    const chunks=[];let size=0;for await(const part of req){size+=part.length;if(size>30000)throw Error();chunks.push(part);}const {mime,data}=JSON.parse(Buffer.concat(chunks));const original=Buffer.from(data.split(',')[1],'base64'),secret=Buffer.from('security-test-location-only');let injected;
    if(mime==='image/jpeg'){const segment=Buffer.alloc(secret.length+4);segment[0]=255;segment[1]=225;segment.writeUInt16BE(secret.length+2,2);secret.copy(segment,4);injected=Buffer.concat([original.subarray(0,2),segment,original.subarray(2)]);}
    else if(mime==='image/png'){const chunk=Buffer.alloc(secret.length+12);chunk.writeUInt32BE(secret.length);chunk.write('eXIf',4);secret.copy(chunk,8);injected=Buffer.concat([original.subarray(0,-12),chunk,original.subarray(-12)]);}
    else if(mime==='image/webp'){const chunk=Buffer.alloc(8+secret.length+(secret.length%2));chunk.write('EXIF');chunk.writeUInt32LE(secret.length,4);secret.copy(chunk,8);injected=Buffer.concat([original,chunk]);injected.writeUInt32LE(injected.length-8,4);}
    else throw Error();
    const clean=decodeReviewPhoto('data:'+mime+';base64,'+injected.toString('base64'));if(clean.bytes.includes(secret))throw Error();photosChecked++;res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(clean.bytes);
   }catch{res.writeHead(400);res.end();}return;
  }
  if(!await api(req,res))await serve(req,res);
 });server.listen(0,'127.0.0.1');await once(server,'listening');
 const browser=process.env.SANGIL_BROWSER_PATH||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
 const {stdout}=await promisify(execFile)(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(root,'browser-profile'),'--dump-dom','--virtual-time-budget=8000','http://127.0.0.1:'+server.address().port],{windowsHide:true,timeout:30000,maxBuffer:4*1024*1024});
 const ready=stdout.includes('data-app-ready="true"'),search=stdout.includes('106개의 산'),inlineBlocked=!stdout.includes('<html lang="ko" data-unsafe-inline-executed="true"')&&!/<html[^>]*data-unsafe-inline-executed="true"/.test(stdout);
 const photoPixelsPreserved=stdout.includes('data-photo-security-checked="true"')&&photosChecked===3;
 if(!ready||!search||!inlineBlocked||!photoPixelsPreserved)throw Error('브라우저의 앱 실행·보안·사진 처리를 확인하지 못했습니다.');
 const report={checkedAt:new Date().toISOString(),browser:'installed Edge (isolated profile)',appReady:ready,nationwideSearchRendered:search,injectedInlineScriptBlocked:inlineBlocked,photoMetadataRemovedAndDecodedPixelsPreserved:photoPixelsPreserved,photoFormats:['image/jpeg','image/png','image/webp'],externalLibrariesInstalled:false,realCustomerDataUsed:false};
 await fs.mkdir(new URL('../outputs/',import.meta.url),{recursive:true});await fs.writeFile(new URL('../outputs/web-security-check.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch{console.error('격리된 브라우저 보안 검사를 완료하지 못했습니다. 설치된 Edge와 로컬 포트 사용 권한을 확인해 주세요.');process.exitCode=1;}
finally{
 if(server){server.closeAllConnections?.();await new Promise(r=>server.close(r));}db?.close();
 const resolved=path.resolve(root);if(path.dirname(resolved)===path.resolve(os.tmpdir())&&path.basename(resolved).startsWith('sangil-browser-security-'))await fs.rm(resolved,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}
