import {weatherMountains} from '../web/js/weather-points.js';
import {fetchKmaForecast} from '../server/kma-weather.mjs';
// 인증키는 환경변수로만 받습니다. URL·키·원본 오류를 출력하지 않습니다.
try {
 const mountain=weatherMountains.find(m=>m.id===(process.argv[2]||'achasan'));
 if(!mountain)throw Error('지원하는 산 식별자를 입력해 주세요.');
 const data=await fetchKmaForecast(mountain);
 console.log(JSON.stringify({mountain:mountain.name,provider:data.provider,temperature:data.temperature,wind:data.wind,days:data.days.length,grid:data.grid,modelTime:new Date(data.modelTime).toISOString(),validAt:new Date(data.validAt).toISOString(),fetchedAt:new Date(data.fetchedAt).toISOString(),source:data.source.name},null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
