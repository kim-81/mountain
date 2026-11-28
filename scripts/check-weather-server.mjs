// 읽기 전용 운영 점검: 계정·일정·후기를 만들거나 인증키를 입력받지 않습니다.
import {validateServerOrigin} from './configure-server.mjs';
try {
 const origin=validateServerOrigin(process.argv[2]);
 if(!origin)throw Error('검사할 HTTPS 서버 주소를 입력해 주세요.');
 async function get(path){const response=await fetch(origin+'/api/'+path,{signal:AbortSignal.timeout(15000),credentials:'omit'});if(!response.ok)throw Error('서버 응답 실패. 배포 상태와 기상청 키·승인 상태를 확인해 주세요.');return response.json();}
 const health=await get('health');
 if(health.features?.kmaWeather!==1)throw Error('현재 서버는 기상청 연결을 지원하지 않습니다. 새 서버 버전 배포가 필요합니다.');
 const {weather}=await get('weather/achasan');
 if(weather?.provider!=='kma'||weather.mountainId!=='achasan'||!Number.isFinite(weather.temperature)||!Number.isFinite(weather.validAt)||!Number.isFinite(weather.fetchedAt)||Math.abs(weather.validAt-Date.now())>3*3600000||Date.now()-weather.fetchedAt>6*3600000||weather.fetchedAt>Date.now()+60000)throw Error('기상청 제공처·산 식별자·예보 시각을 확인하지 못했습니다.');
 console.log(JSON.stringify({serverVersion:health.version,provider:weather.provider,mountainId:weather.mountainId,temperature:weather.temperature,validAt:new Date(weather.validAt).toISOString(),fetchedAt:new Date(weather.fetchedAt).toISOString(),stale:Boolean(weather.stale),nationalReviewsSupported:health.features?.nationalReviews===1,physicalDeviceTested:false},null,2));
}catch{console.error('기상청 서버 연결 확인 미완료: 최신 서버 배포, KMA_SERVICE_KEY 등록, 승인 상태와 인터넷 연결을 확인해 주세요.');process.exitCode=1;}
