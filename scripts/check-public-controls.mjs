// 읽기 전용 공개 통제 목록 확인. 로그인·인증키·사용자 GPS를 사용하지 않습니다.
import fs from 'node:fs/promises';
import {createNoticeService} from '../server/notices.mjs';
import {selectNotices} from '../web/js/official-notices-data.js';
try{
 const data=await createNoticeService()('knps');
 const mountains=['북한산','지리산','소백산','덕유산','설악산'].map(name=>({name,items:selectNotices(data,{name}).map(({title,status,date,url})=>({office:title,status,sourceDate:date,url}))}));
 if(mountains.some(m=>!m.items.length))throw Error('필수 공원의 통제 정보가 없습니다.');
 const report={fetchedAt:new Date(data.fetchedAt).toISOString(),source:data.url,officeCount:data.items.length,parkCount:new Set(data.items.map(r=>r.park)).size,mountains,individualRouteOpeningVerified:false,userLocationUsed:false};
 await fs.mkdir(new URL('../outputs/',import.meta.url),{recursive:true});await fs.writeFile(new URL('../outputs/public-control-live.json',import.meta.url),JSON.stringify(report,null,2));
 console.log(JSON.stringify({fetchedAt:report.fetchedAt,officeCount:report.officeCount,parkCount:report.parkCount,mountains:mountains.map(m=>({name:m.name,offices:m.items.length})),individualRouteOpeningVerified:false,userLocationUsed:false},null,2));
}catch{console.error('공식 공원 통제 목록 확인 미완료: 연결 상태와 원문의 표시 형식을 확인하세요.');process.exitCode=1;}
