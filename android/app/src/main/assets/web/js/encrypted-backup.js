// Web Crypto 표준만 사용합니다. 비밀번호·평문·키를 저장하거나 서버로 보내지 않습니다.
export const ENCRYPTED_BACKUP_FORMAT='sangil-ttara-encrypted-records';
export const ENCRYPTED_BACKUP_MAX_BYTES=23*1024*1024;
const MAX_PLAIN=16*1024*1024,ITERATIONS=600000;
const encoder=new TextEncoder();
const aad=()=>encoder.encode(ENCRYPTED_BACKUP_FORMAT+'|1|PBKDF2-SHA-256|UTF-8-NFC|600000|AES-256-GCM|128');
export function encryptedBackupSupported(){return Boolean(globalThis.crypto?.subtle&&globalThis.crypto?.getRandomValues);}
function requireCrypto(){if(!encryptedBackupSupported())throw Error('이 환경에서는 안전한 암호화 기능을 사용할 수 없습니다. 최신 앱 또는 HTTPS·로컬 미리보기에서 다시 시도해 주세요.');}
function passwordBytes(password){
 if(typeof password==='string')password=password.normalize('NFC');
 if(typeof password!=='string'||password.length<12||password.length>128||password!==password.trim())throw Error('앞뒤 공백 없이 12~128자의 긴 백업 비밀번호를 입력해 주세요.');
 return encoder.encode(password);
}
function toBase64(bytes){let value='';for(let i=0;i<bytes.length;i+=32768)value+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(value);}
function fromBase64(value,maximum){
 if(typeof value!=='string'||value.length>Math.ceil(maximum/3)*4||value.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw Error('암호화 백업의 형식을 확인해 주세요.');
 let raw;try{raw=atob(value);}catch{throw Error('암호화 백업의 형식을 확인해 주세요.');}
 if(raw.length>maximum||btoa(raw)!==value)throw Error('암호화 백업의 형식을 확인해 주세요.');
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function derive(password,salt,usage){
 const bytes=passwordBytes(password);
 try{const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},material,{name:'AES-GCM',length:256},false,[usage]);}
 finally{bytes.fill(0);}
}
export function isEncryptedRecordBackup(text){try{return JSON.parse(text)?.format===ENCRYPTED_BACKUP_FORMAT;}catch{return false;}}
export async function encryptRecordBackup(text,password){
 requireCrypto();if(typeof text!=='string')throw Error('백업 내용을 확인해 주세요.');const plain=encoder.encode(text);
 try{
  if(plain.length>MAX_PLAIN)throw Error('암호화 전 기록은 16MB 이하여야 합니다.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await derive(password,salt,'encrypt');
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},key,plain);
  return JSON.stringify({format:ENCRYPTED_BACKUP_FORMAT,schemaVersion:1,kdf:{name:'PBKDF2',hash:'SHA-256',passwordEncoding:'UTF-8-NFC',iterations:ITERATIONS,salt:toBase64(salt)},cipher:{name:'AES-GCM',keyBits:256,tagBits:128,iv:toBase64(iv)},data:toBase64(new Uint8Array(cipher))});
 }finally{plain.fill(0);}
}
export async function decryptRecordBackup(text,password){
 requireCrypto();if(typeof text!=='string'||encoder.encode(text).length>ENCRYPTED_BACKUP_MAX_BYTES)throw Error('암호화 백업은 23MB 이하여야 합니다.');
 let input;try{input=JSON.parse(text);}catch{throw Error('암호화 백업 JSON을 확인해 주세요.');}
 if(!input||input.format!==ENCRYPTED_BACKUP_FORMAT||input.schemaVersion!==1||input.kdf?.name!=='PBKDF2'||input.kdf.hash!=='SHA-256'||input.kdf.passwordEncoding!=='UTF-8-NFC'||input.kdf.iterations!==ITERATIONS||input.cipher?.name!=='AES-GCM'||input.cipher.keyBits!==256||input.cipher.tagBits!==128)throw Error('지원하지 않는 암호화 백업 형식입니다.');
 const salt=fromBase64(input.kdf.salt,16),iv=fromBase64(input.cipher.iv,12),data=fromBase64(input.data,MAX_PLAIN+16);
 if(salt.length!==16||iv.length!==12||data.length<16)throw Error('암호화 백업의 길이를 확인해 주세요.');
 const key=await derive(password,salt,'decrypt');let plain;
 try{plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},key,data));return new TextDecoder('utf-8',{fatal:true}).decode(plain);}
 catch{throw Error('비밀번호가 일치하지 않거나 파일이 손상되었습니다. 기존 기록은 변경하지 않았습니다.');}
 finally{plain?.fill(0);data.fill(0);}
}
