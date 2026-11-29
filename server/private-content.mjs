import {createHash} from 'node:crypto';
// 발견한 비밀 값 자체는 로그나 검사 보고서에 넣지 않습니다.
export function privateContentReason(name,bytes){
 if(bytes.subarray(0,16).toString('latin1')==='SQLite format 3\0')return 'DB 내용';
 if(bytes.subarray(0,8192).includes(0))return null;
 const text=bytes.toString('utf8');
 const fixtureHashes={'tests/fixtures/기능검사용-가상기록.json':'8274fce6d1123dd79becf91550d0408be367082b1732eaf225c4a8ed78563e17','tests/fixtures/기능검사용-가상경로.gpx':'c6696a221be62283185dd5848dde057f1083c020d6099e130f6795669188b1e9'};
 if(fixtureHashes[name])return createHash('sha256').update(text.replaceAll('\r\n','\n')).digest('hex')===fixtureHashes[name]?null:'검증된 가상 검사 자료와 다른 내용';
 if(/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/.test(text))return '개인 서명 키';
 if(/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35})\b/.test(text))return '접근 토큰·API 키';
 if(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s/:]+:[^\s@]+@/i.test(text))return '비밀번호가 포함된 DB 주소';
 for(const m of text.matchAll(/\b(?:KMA_SERVICE_KEY|RAILWAY_TOKEN|GITHUB_TOKEN|DATABASE_PASSWORD|CLIENT_SECRET|(?:[A-Z][A-Z0-9_]*_)?API_KEY|apiKey|serviceKey)["']?\s*[:=]\s*["'`]?([A-Za-z0-9+/%=_-]{16,})/g))if(!/example|not-real|placeholder|sample|replace|your[_-]/i.test(m[1]))return '설정에 입력된 인증정보';
 if(name==='.env.example'&&text.split(/\r?\n/).some(line=>/^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*\S/.test(line)))return '예시 파일에 입력된 실제 설정값';
 if(name.toLowerCase().endsWith('.json')||/^[\s\uFEFF]*[\[{]/.test(text)){
  let data;try{data=JSON.parse(text);}catch{return null;}
  if(data?.format==='sangil-ttara-encrypted-records')return '암호화된 개인 기록 백업';
  const locationPoint=p=>p&&typeof p==='object'&&Number.isFinite(p.lat??p.latitude)&&Number.isFinite(p.lng??p.lon??p.longitude)&&('time' in p||'timestamp' in p||'accuracy' in p);
  if(Array.isArray(data)&&data.some(locationPoint))return '시각·정확도가 포함된 위치 기록';
  if(Array.isArray(data?.records)&&data.records.some(record=>Array.isArray(record?.points)&&record.points.length||Number.isFinite(record?.startedAt)))return '개인 산행 기록 내보내기';
  if(data&&typeof data==='object'&&!Array.isArray(data)&&((data.format==='sangil-ttara-records'&&data.records?.length)||data.activeSession||data.journals||data.user&&typeof data.user==='object'||Array.isArray(data.reviews)&&data.reviews.length||Array.isArray(data.plans)&&data.plans.length))return '개인 계정·산행·후기 내보내기';
 }
 return null;
}
