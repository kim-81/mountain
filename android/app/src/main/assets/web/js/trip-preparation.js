// 전국 산의 출발 준비만 저장합니다. GPS·위치·연락처는 포함하지 않습니다.
export const tripPreparationItems=[
 ['access','탐방 통제·예약 여부 확인'],
 ['weather','최신 날씨와 특보 확인'],
 ['return','하산 시각·귀가 교통편 확인'],
 ['water','물·행동식 준비'],
 ['clothing','등산화·보온 의류 준비'],
 ['battery','휴대폰 충전·비상 연락 방법 확인']
];
const validKey=value=>typeof value==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(value);
const allowed=new Set(tripPreparationItems.map(([key])=>key));
export function normalizeTripPreparation(input){
 const result={};if(!input||typeof input!=='object'||Array.isArray(input))return result;
 for(const [owner,mountains] of Object.entries(input).slice(0,80)){
  if(!validKey(owner)||!mountains||typeof mountains!=='object'||Array.isArray(mountains))continue;
  const entries={};for(const [id,value] of Object.entries(mountains).slice(0,106)){
   if(!validKey(id)||!value||!Array.isArray(value.checks))continue;
   entries[id]={checks:[...new Set(value.checks.filter(key=>allowed.has(key)))],updatedAt:Number.isFinite(value.updatedAt)&&value.updatedAt>=0?value.updatedAt:0};
  }result[owner]=entries;
 }return result;
}
export function tripPreparationFor(state,mountainId){
 const owner=state.user?.id||'guest';
 const entries=Object.hasOwn(state.tripPreparation||{},owner)?state.tripPreparation[owner]:{};
 const value=entries&&Object.hasOwn(entries,mountainId)?entries[mountainId]:null;
 return {checks:[...new Set((Array.isArray(value?.checks)?value.checks:[]).filter(key=>allowed.has(key)))],updatedAt:Number.isFinite(value?.updatedAt)?value.updatedAt:0};
}
export function updateTripPreparation(state,mountainId,key,checked,now=Date.now()){
 const owner=state.user?.id||'guest';
 if(!validKey(owner)||!validKey(mountainId)||!allowed.has(key)||!Number.isFinite(now)||now<0)throw Error('출발 준비 항목을 확인해 주세요.');
 const current=tripPreparationFor(state,mountainId),checks=new Set(current.checks);
 checked?checks.add(key):checks.delete(key);
 const all=normalizeTripPreparation(state.tripPreparation);
 all[owner]={...(all[owner]||{}),[mountainId]:{checks:[...checks],updatedAt:now}};
 return all;
}
