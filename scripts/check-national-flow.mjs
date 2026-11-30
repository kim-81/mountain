// 설치된 Edge와 임시 폴더만 사용합니다. 실제 사용자 계정과 기록은 읽지 않습니다.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {staticFiles} from '../server/static-files.mjs';
import {knpsOffices,parseOfficialNotices} from '../web/js/official-notices-data.js';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'sangil-layout-'));
let server;let flow={};
try {
 const web=path.join(root,'web');await fs.cp(fileURLToPath(new URL('../web/',import.meta.url)),web,{recursive:true});
 await fs.appendFile(path.join(web,'index.html'),'<script src="layout-probe.js"></script>');
 await fs.writeFile(path.join(web,'layout-probe.js'),`const timer=setInterval(()=>{if(!document.querySelector('.mountain-card'))return;clearInterval(timer);const hub=document.querySelector('.discovery-hub'),featured=document.querySelector('.national-featured');document.documentElement.setAttribute('data-layout-overflow',String(document.documentElement.scrollWidth>innerWidth));document.documentElement.setAttribute('data-search-first',String(!!(hub.compareDocumentPosition(featured)&Node.DOCUMENT_POSITION_FOLLOWING)));document.documentElement.setAttribute('data-search-font',getComputedStyle(document.querySelector('#search')).fontSize);},100);`);
 const fixtureControls=parseOfficialNotices('knps',Object.entries(knpsOffices).map(([id,[park,office]])=>'<tr data-href="/x?rstId='+id+'"><td>'+park+'</td><td>'+office+'</td><td>부분통제</td><td>2026-11-30 09:00</td></tr>').join(''));
 const serve=staticFiles(web);server=http.createServer(async(req,res)=>{if(req.url==='/api/notices/knps'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({notices:fixtureControls}));return;}if(req.url.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');return;}await serve(req,res);});server.listen(0,'127.0.0.1');await once(server,'listening');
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

   if(width===390){
    const evaluate=async expression=>{const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw Error(response.exceptionDetails.text+': '+response.exceptionDetails.exception?.description);return response.result.value;};
    const wait=async expression=>{for(let i=0;i<80;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100));}throw Error('화면 대기 실패: '+expression);};
    const must=async(key,expression)=>{flow[key]=!!await evaluate(expression);if(!flow[key])throw Error('동선 검사 실패: '+key);};
    await evaluate(`document.querySelector('#search').value='한라산';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-action="detail"]').click();`);
    await wait(`!!document.querySelector('#national-route-browser')`);
    await must('mountainSummaryAndQuickNavigation',`document.querySelector('.mountain-overview-stats').textContent.includes('GPX')&&document.querySelectorAll('.mountain-quick-nav button').length===6`);
    await must('officialSourceReviewAndConflictShown',`document.querySelectorAll('.official-review-card').length===4&&document.querySelectorAll('.official-review-card details').length===2&&document.querySelector('#official-course-review').textContent.includes('현재 개방 여부는 미확인')`);
    await must('officialReviewDoesNotEnableGuidance',`!document.querySelector('[data-action="start"]')&&document.querySelectorAll('#national-route-select option').length===5`);
    await evaluate('document.querySelector("#official-course-review").scrollIntoView({block:"start"})');await new Promise(r=>setTimeout(r,300));
    await fs.writeFile(path.join(output,'official-review-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));

    await evaluate(`const check=document.querySelector('[data-trip-check="water"]');check.checked=true;check.dispatchEvent(new Event('change',{bubbles:true}));`);
    await must('preparationChecklistSaved',`document.querySelector('#trip-preparation-count').textContent==='1/6'&&JSON.stringify(JSON.parse(localStorage.getItem('seoul-trail-v1')).tripPreparation).includes('water')`);
    await evaluate(`(()=>{const original=Storage.prototype.setItem;try{Storage.prototype.setItem=()=>{throw Error('test quota')};const check=document.querySelector('[data-trip-check="clothing"]');check.checked=true;check.dispatchEvent(new Event('change',{bubbles:true}));}finally{Storage.prototype.setItem=original;}})()`);
    await must('preparationStorageFailureRollsBack',`!document.querySelector('[data-trip-check="clothing"]').checked&&document.querySelector('#trip-preparation-count').textContent==='1/6'`);
    await evaluate(`const search=document.querySelector('#national-route-search');search.focus();search.value='없는경유지검사';search.dispatchEvent(new Event('input',{bubbles:true}));`);
    await must('routeSearchKeepsFocusAndShowsEmpty',`document.querySelector('#national-route-browser').textContent.includes('조건에 맞는 경로가 없어요')&&document.querySelector('#national-route-search').value==='없는경유지검사'&&document.activeElement.id==='national-route-search'`);
    await evaluate(`document.querySelector('[data-action="national-gpx-reset"]').click();document.querySelectorAll('[data-action="national-gpx-select"]')[1].click();`);
    await must('routeCardChangesPreview',`document.querySelector('#national-route-preview h3').textContent.startsWith('경로 2')`);
    await evaluate(`document.querySelector('.national-route-favorite').click();const scope=document.querySelector('#national-route-scope');scope.value='favorites';scope.dispatchEvent(new Event('change',{bubbles:true}));`);
    await must('favoriteFilterSelectsSavedRoute',`document.querySelectorAll('.national-route-card').length===1&&document.querySelector('.national-route-card .tag').textContent==='경로 2'`);
    await evaluate(`document.querySelector('#national-route-scope').value='all';document.querySelector('#national-route-scope').dispatchEvent(new Event('change',{bubbles:true}));document.querySelectorAll('.national-route-card [data-action="national-gpx-compare"]')[0].click();document.querySelectorAll('.national-route-card [data-action="national-gpx-compare"]')[1].click();`);
    await must('twoRoutesCompareAndSelectionSurvives',`!!document.querySelector('#national-gpx-comparison table')&&document.querySelector('#national-route-preview h3').textContent.startsWith('경로 2')`);
    await evaluate(`document.querySelector('[data-section="national-facilities-section"]').click();const kind=document.querySelector('#national-facility-kind');kind.value='parking';kind.dispatchEvent(new Event('change',{bubbles:true}));`);
    await must('facilitiesOpenAndFilterSurvives',`document.querySelector('.national-facility-panel').open&&document.querySelector('#national-facility-kind').value==='parking'`);
    await evaluate(`document.querySelector('[data-section="national-facilities-section"]').click()`);await new Promise(r=>setTimeout(r,500));
    await fs.writeFile(path.join(output,'national-facilities-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate(`document.querySelector('.mountain-detail-favorite').click();document.querySelector('[data-section="national-gpx-section"]').click();`);
    await must('nationalDetailNoHorizontalOverflow',`document.documentElement.scrollWidth<=innerWidth`);
    await evaluate('window.scrollTo(0,document.querySelector("#national-gpx-section").getBoundingClientRect().top+window.scrollY-70)');await new Promise(r=>setTimeout(r,350));
    await fs.writeFile(path.join(output,'national-routes-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate(`document.querySelector('[data-action="record-only"]').click();`);await wait(`!!document.querySelector('#recording-mountain')`);
    await must('recordPreparationUsesChosenMountainWithoutStarting',`document.querySelector('#recording-mountain option:checked').textContent.includes('한라산')&&!!document.querySelector('[data-action="start-record-only"]')&&!JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession`);
    await must('recordControlsBeforeMap',`document.querySelector('.record-only-layout .recording').getBoundingClientRect().top<document.querySelector('.record-only-layout .map-panel').getBoundingClientRect().top`);
    await evaluate('window.scrollTo(0,0)');await new Promise(r=>setTimeout(r,300));
    await fs.writeFile(path.join(output,'record-preparation-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate(`location.hash='mountain/'+JSON.parse(localStorage.getItem('seoul-trail-v1')).favorites[0]`);await wait(`!!document.querySelector('[data-trip-check="water"]')`);
    await must('preparationPersistsAcrossNavigation',`document.querySelector('[data-trip-check="water"]').checked&&document.querySelector('#trip-preparation-count').textContent==='1/6'`);
    await evaluate(`location.hash='home'`);await wait(`!!document.querySelector('#search')`);await evaluate(`document.querySelector('[data-filter="favorites"]').click()`);
    await must('homeFavoriteFilterFindsChosenMountain',`document.querySelectorAll('.mountain-card').length===1&&document.querySelector('.mountain-card h3').textContent.includes('한라산')`);
    await evaluate(`document.querySelector('[data-action="discovery-reset"]').click();document.querySelector('[data-filter="preview"]').click()`);
    await must('multiRouteFilterAndResetWork',`document.querySelector('#results-count').textContent.startsWith('71개의 산')&&document.querySelector('[data-filter="preview"]').getAttribute('aria-pressed')==='true'`);

    await evaluate(`document.querySelector('[data-action="discovery-reset"]').click();document.querySelector('[data-filter="official"]').click()`);
    await must('officialSourceHomeFilterShowsCoveredMountains',`document.querySelectorAll('.mountain-card').length===7&&document.querySelector('#results-count').textContent.startsWith('7개의 산')`);
    await evaluate(`document.querySelector('[data-action="official-detail"]').click()`);await wait(`!!document.querySelector('#official-course-review')`);
    await must('officialCardShortcutOpensSourceReview',`!!document.querySelector('#official-course-review')`);await evaluate(`location.hash='home'`);await wait(`!!document.querySelector('#search')`);
    for(const [name,count] of [['지리산',4],['덕유산',3],['소백산',4],['적상산',1]]){
     await evaluate(`document.querySelector('[data-action="discovery-reset"]').click();document.querySelector('#search').value=`+JSON.stringify(name)+`;document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));Array.from(document.querySelectorAll('.mountain-card')).find(card=>card.querySelector('h3').textContent.trim().replace('↗','')===`+JSON.stringify(name)+`).querySelector('[data-action="detail"]').click()`);
     await wait(`!!document.querySelector('#official-course-review')`);
     await must('officialExpansion'+name,`document.querySelectorAll('.official-review-card').length===`+count+`&&document.documentElement.scrollWidth<=innerWidth`);
     if(name==='지리산'){
      await evaluate(`document.querySelector('#national-park-control').open=true;document.querySelector('#national-control-panel [data-action="notices-refresh"]').click()`);await wait(`document.querySelectorAll('#national-control-panel .notice-list li').length===3`);
      await must('parkControlUIFiltersOfficeRows',`document.querySelector('#national-control-panel').textContent.includes('지리산경남')&&!document.querySelector('#national-control-panel').textContent.includes('북한산')&&document.querySelector('#national-control-panel').textContent.includes('정상 표시도 선택한 코스')`);

      await evaluate(`document.querySelectorAll('[data-action="national-official-compare"]')[0].click();document.querySelectorAll('[data-action="national-official-compare"]')[1].click()`);
      await must('mixedBasisComparisonPreservesReturnTrip',`document.querySelector('#official-course-comparison').textContent.includes('거리·시간의 기준이 서로 다릅니다')&&document.querySelector('#official-course-comparison').textContent.includes('10.8 km')&&document.querySelector('#official-course-comparison').textContent.includes('왕복')`);
      await evaluate('document.querySelector("#official-course-comparison").scrollIntoView({block:"start"})');await new Promise(r=>setTimeout(r,400));await fs.writeFile(path.join(output,'official-comparison-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
     }
     if(name==='소백산')await must('archiveSourcesRemainReferenceOnly',`Array.from(document.querySelectorAll('.official-review-card .data-badge')).every(el=>el.textContent.includes('아카이브 참고'))`);
     await evaluate(`location.hash='home'`);await wait(`!!document.querySelector('#search')`);
    }
    await evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('seoul-trail-v1'));const mountainId=s.favorites[0],time=Date.parse('2026-11-30T01:00:00Z');s.records=[{id:'library-example-1',mountainId,date:'2026. 11. 30.',startedAt:time,mode:'record-only',complete:false,km:2,minutes:60,points:[{lat:33.36,lng:126.53,time,accuracy:5},{lat:33.3601,lng:126.5301,time:time+10000,accuracy:5}]},{id:'library-example-2',mountainId:'bukhansan',date:'2026. 12. 1.',startedAt:Date.parse('2026-11-30T15:00:00Z'),km:8,minutes:180,complete:true,points:[]},{id:'library-example-3',mountainId,date:'이전 예시 기록',mode:'record-only',km:1,minutes:30,complete:false,points:[]}];localStorage.setItem('seoul-trail-v1',JSON.stringify(s));location.hash='my';location.reload()})()`);
    await wait(`!!document.querySelector('#record-search')`);
    await must('recordLibraryShowsAllWithoutChangingSource',`document.querySelectorAll('.record').length===3&&document.querySelector('.record h3').textContent==='북한산'`);
    await evaluate(`const input=document.querySelector('#record-search');input.value='한라산';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#record-month').value='2026-11';document.querySelector('#record-month').dispatchEvent(new Event('change',{bubbles:true}));`);
    await must('recordSearchMonthCombined',`document.querySelectorAll('.record').length===1&&document.querySelector('.record [data-action="record-detail"]').dataset.id==='library-example-1'`);
    await evaluate(`document.querySelector('#record-search').value='없는예시';document.querySelector('#record-search').dispatchEvent(new Event('input',{bubbles:true}));`);
    await must('recordNoResultsPreservesStoredRecords',`document.querySelector('#record-library-results').textContent.includes('조건에 맞는 기록이 없어요')&&JSON.parse(localStorage.getItem('seoul-trail-v1')).records.length===3`);
    await evaluate(`document.querySelector('[data-action="record-filter-reset"]').click();document.querySelector('#record-mode').value='record-only';document.querySelector('#record-mode').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#record-sort').value='distance';document.querySelector('#record-sort').dispatchEvent(new Event('change',{bubbles:true}));`);
    await must('recordModeSortAndMobileLayout',`document.querySelectorAll('.record').length===2&&document.querySelector('.record [data-action="record-detail"]').dataset.id==='library-example-1'&&document.documentElement.scrollWidth<=innerWidth`);
    await evaluate('document.querySelector("#record-library-results").scrollIntoView({block:"start"})');await new Promise(r=>setTimeout(r,350));
    await fs.writeFile(path.join(output,'record-library-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate(`document.querySelector('.record [data-action="record-detail"]').click()`);await wait(`!!document.querySelector('.record-path')`);
    await must('filteredRecordOpensOriginalGPSPath',`document.querySelector('.record-path polyline')!==null&&JSON.parse(localStorage.getItem('seoul-trail-v1')).records[0].points.length===2`);

   }
  }finally{socket?.close();child.kill();await new Promise(r=>setTimeout(r,300));}
  const result={width,ready:stdout.includes('data-app-ready="true"'),noHorizontalOverflow:stdout.includes('data-layout-overflow="false"'),searchBeforeFeatured:stdout.includes('data-search-first="true"'),searchFont16:stdout.includes('data-search-font="16px"'),screenshot};results.push(result);
 }
 const report={results,flow,publicControlFixtureUsed:true,passed:Object.values(flow).every(Boolean)&&Object.keys(flow).length===30&&results.every(r=>r.ready&&r.noHorizontalOverflow&&r.searchBeforeFeatured&&r.searchFont16)};await fs.writeFile(path.join(output,'national-flow-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
} finally {if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await fs.rm(root,{recursive:true,force:true,maxRetries:3});}
