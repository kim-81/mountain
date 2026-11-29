// 설치된 Edge와 임시 폴더만 사용합니다. 실제 사용자 계정과 기록은 읽지 않습니다.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {staticFiles} from '../server/static-files.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'sangil-layout-'));
let server;
try {
 const web=path.join(root,'web');await fs.cp(fileURLToPath(new URL('../web/',import.meta.url)),web,{recursive:true});
 await fs.appendFile(path.join(web,'index.html'),'<script src="layout-probe.js"></script>');
 await fs.writeFile(path.join(web,'layout-probe.js'),`const timer=setInterval(()=>{if(!document.querySelector('.mountain-card'))return;clearInterval(timer);const hub=document.querySelector('.discovery-hub'),featured=document.querySelector('.national-featured');document.documentElement.setAttribute('data-layout-overflow',String(document.documentElement.scrollWidth>innerWidth));document.documentElement.setAttribute('data-search-first',String(!!(hub.compareDocumentPosition(featured)&Node.DOCUMENT_POSITION_FOLLOWING)));document.documentElement.setAttribute('data-search-font',getComputedStyle(document.querySelector('#search')).fontSize);},100);`);
 const serve=staticFiles(web);server=http.createServer(async(req,res)=>{if(req.url.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');return;}await serve(req,res);});server.listen(0,'127.0.0.1');await once(server,'listening');
 const output=fileURLToPath(new URL('../outputs/',import.meta.url));await fs.mkdir(output,{recursive:true});const results=[];
 for(const width of [360,390,1280]){
  const screenshot=path.join(output,'home-layout-'+width+'.png');
  const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+path.join(root,'profile-'+width)],{windowsHide:true,stdio:'ignore'});
  let socket;let stdout='';
  try{
   let port;for(let i=0;i<100;i++){try{port=Number((await fs.readFile(path.join(root,'profile-'+width,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await new Promise(r=>setTimeout(r,100));}}
   const targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await once(socket,'open');let id=0;const pending=new Map();socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(pending.has(msg.id)){const [resolve,reject]=pending.get(msg.id);pending.delete(msg.id);msg.error?reject(Error(msg.error.message)):resolve(msg.result);}});const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,[resolve,reject]);socket.send(JSON.stringify({id:key,method,params}));});
   await send('Emulation.setDeviceMetricsOverride',{width,height:1100,deviceScaleFactor:1,mobile:width<700});await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
   for(let i=0;i<100;i++){const state=await send('Runtime.evaluate',{expression:'document.documentElement.outerHTML',returnByValue:true});stdout=state.result.value||'';if(stdout.includes('data-search-font='))break;await new Promise(r=>setTimeout(r,100));}
   await fs.writeFile(screenshot,Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  }finally{socket?.close();child.kill();await new Promise(r=>setTimeout(r,300));}
  const result={width,ready:stdout.includes('data-app-ready="true"'),noHorizontalOverflow:stdout.includes('data-layout-overflow="false"'),searchBeforeFeatured:stdout.includes('data-search-first="true"'),searchFont16:stdout.includes('data-search-font="16px"'),screenshot};results.push(result);
 }
 const report={results,passed:results.every(r=>r.ready&&r.noHorizontalOverflow&&r.searchBeforeFeatured&&r.searchFont16)};await fs.writeFile(path.join(output,'home-layout-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
} finally {if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await fs.rm(root,{recursive:true,force:true,maxRetries:3});}
