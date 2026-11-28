import {catalogMountains} from './catalog.js';
import {nationalDataset} from './national-data.js';
// 후기 서버는 산 식별자만 필요합니다. 큰 GPS 경로 파일을 불러오지 않습니다.
export const reviewMountainIds=[...new Set([...catalogMountains.map(m=>m.id),...nationalDataset.mountains.map(m=>catalogMountains.find(old=>old.name===m.name)?.id||m.id)])];
export function reviewMountainKnown(id){return reviewMountainIds.includes(id);}
