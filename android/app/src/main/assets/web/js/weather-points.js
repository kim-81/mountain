import {catalogMountains} from './catalog.js';
import {nationalDataset} from './national-data.js';
// 날씨 지점만 확장합니다. GPS·일정의 허용 목록과 독립적입니다.
export const weatherMountains=[...catalogMountains,...nationalDataset.mountains.filter(m=>!catalogMountains.some(old=>old.name===m.name))].map(({id,name,lat,lng})=>({id,name,lat,lng}));
export function weatherPoint(id){return weatherMountains.find(m=>m.id===id)||null;}
