import {discoveryMountains} from './discovery.js';
export function recordingMountain(id){return discoveryMountains.find(m=>m.id===id)||null;}
export function createLocationSession(mountainId,userId,id,startedAt=Date.now()){
 if(!recordingMountain(mountainId)||!userId||!id||!Number.isFinite(startedAt))throw Error('위치 기록의 산·계정·시작 정보를 확인해 주세요.');
 return {id,userId,mountainId,mode:'record-only',startedAt,points:[],km:0,alertsEnabled:false,routeSegments:[],deviation:null};
}
export function enforceRecordingMode(session){
 return session?.mode==='record-only'?{...session,alertsEnabled:false,routeSegments:[],deviation:null,complete:false}:session;
}
export function completedRecord(session,finishedAt,complete=false){
 if(!session||!Number.isFinite(finishedAt)||finishedAt<session.startedAt)throw Error('기록 종료 시각을 확인해 주세요.');
 return {...enforceRecordingMode(session),routeSegments:undefined,date:new Date(session.startedAt).toLocaleDateString('ko-KR'),minutes:(finishedAt-session.startedAt)/60000,complete:session.mode==='record-only'?false:complete};
}
