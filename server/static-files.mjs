import fs from 'node:fs/promises';
import path from 'node:path';
import {insideDirectory,privateFilePath} from './private-files.mjs';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.json':'application/json; charset=utf-8','.md':'text/markdown; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
export const staticSecurityHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'geolocation=(self), camera=(), microphone=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
export function staticFiles(root){
 const absolute=path.resolve(root);
 return async function(request,response){
  const end=(status,text='')=>{response.writeHead(status,{'Cache-Control':'no-store',...staticSecurityHeaders});response.end(request.method==='HEAD'?undefined:text);};
  try{
   if(!['GET','HEAD'].includes(request.method)){end(405);return;}
   const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
   if(pathname.includes('\\')||pathname.includes('\0')){end(403);return;}
   const relative=(pathname.endsWith('/')?pathname+'index.html':pathname).replace(/^\/+/,''),target=path.resolve(absolute,relative);
   if(!insideDirectory(absolute,target)||privateFilePath(relative)||!types[path.extname(target).toLowerCase()]){end(403);return;}
   // 공개 폴더에서 외부의 비밀 파일을 가리키는 링크도 거부합니다.
   let component=absolute;
   for(const part of path.relative(absolute,target).split(path.sep)){component=path.join(component,part);if((await fs.lstat(component)).isSymbolicLink()){end(403);return;}}
   if(!insideDirectory(await fs.realpath(absolute),await fs.realpath(target))){end(403);return;}
   const body=await fs.readFile(target);
   response.writeHead(200,{'Content-Type':types[path.extname(target).toLowerCase()],'Cache-Control':'no-cache',...staticSecurityHeaders});response.end(request.method==='HEAD'?undefined:body);
  }catch{end(404,'Not found');}
 };
}
