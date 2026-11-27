import {normalizeNationalRouteMemory,nationalRouteById} from './national-route-memory.js';
export const NATIONAL_BACKUP_MAX_BYTES=256*1024;
export function makeNationalRouteBackup(memory){
 return {format:'sangil-ttara-national-route-favorites',schemaVersion:1,exportedAt:new Date().toISOString(),favorites:normalizeNationalRouteMemory(memory).favorites};
}
export function parseNationalRouteBackup(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NATIONAL_BACKUP_MAX_BYTES)throw Error('256KB 이하의 전국 경로 즐겨찾기 JSON 파일을 선택해 주세요.');
 let data;try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('JSON 파일을 읽을 수 없습니다.');}
 if(!data||data.format!=='sangil-ttara-national-route-favorites'||data.schemaVersion!==1||!Array.isArray(data.favorites)||data.favorites.length>2000)throw Error('산길따라 전국 경로 즐겨찾기 백업 파일이 아닙니다.');
 if(data.favorites.some(id=>typeof id!=='string'||!/^gpx-[a-f0-9]{14}$/.test(id)))throw Error('파일의 경로 번호 형식이 올바르지 않습니다.');
 const unique=[...new Set(data.favorites)],known=unique.filter(id=>nationalRouteById(id));
 return {favorites:known,unknown:unique.length-known.length,duplicates:data.favorites.length-unique.length,total:data.favorites.length};
}
export function mergeNationalRouteBackup(memory,incoming){
 const before=normalizeNationalRouteMemory(memory),additions=normalizeNationalRouteMemory(incoming).favorites.filter(id=>!before.favorites.includes(id));
 return {memory:{favorites:[...before.favorites,...additions]},added:additions.length,existing:incoming.favorites.length-additions.length};
}
