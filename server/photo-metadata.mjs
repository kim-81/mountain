// 픽셀은 다시 압축하지 않고 EXIF·XMP·설명·숨은 미리보기 등 부가 블록을 제거합니다.
const invalid=()=>{throw Error('사진 부가정보를 안전하게 처리하지 못했습니다. 앱에서 사진을 다시 선택해 주세요.');};
function png(bytes){
 if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))invalid();
 const keep=new Set(['IHDR','PLTE','IDAT','IEND','tRNS','gAMA','cHRM','sRGB','iCCP','sBIT','bKGD','pHYs','acTL','fcTL','fdAT','cICP','mDCV','cLLI']);
 const chunks=[bytes.subarray(0,8)];let offset=8,image=false;
 while(offset+12<=bytes.length){
  const size=bytes.readUInt32BE(offset),end=offset+12+size,type=bytes.toString('ascii',offset+4,offset+8);if(end>bytes.length)invalid();
  if(offset===8&&(type!=='IHDR'||size!==13))invalid();
  if(!keep.has(type)&&type[0]===type[0]?.toUpperCase())invalid();
  if(type==='IDAT')image=true;if(keep.has(type))chunks.push(bytes.subarray(offset,end));
  if(type==='IEND'){if(size||!image)invalid();return Buffer.concat(chunks);}
  offset=end;
 }
 invalid();
}
function jpeg(bytes){
 const parts=[bytes.subarray(0,2)];let offset=2,image=false;
 while(offset<bytes.length){
  const start=offset;if(bytes[offset++]!==255)invalid();while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(marker===217){if(!image)invalid();parts.push(Buffer.from([255,217]));return Buffer.concat(parts);}
  if(marker===1||marker>=208&&marker<=215){parts.push(bytes.subarray(start,offset));continue;}
  if(offset+2>bytes.length)invalid();const size=bytes.readUInt16BE(offset),end=offset+size;if(size<2||end>bytes.length)invalid();
  const app=marker>=224&&marker<=239;
  if(marker===224&&bytes.toString('ascii',offset+2,offset+7)==='JFIF\0'&&size>=16){
   // JFIF의 원본 썸네일은 편집 후 사진과 다를 수 있어 제거합니다.
   const header=Buffer.alloc(18);header[0]=255;header[1]=224;header.writeUInt16BE(16,2);bytes.copy(header,4,offset+2,offset+16);header[16]=0;header[17]=0;parts.push(header);
  }else if(!app&&marker!==254||marker===226&&bytes.toString('ascii',offset+2,offset+14)==='ICC_PROFILE\0'||marker===238&&bytes.toString('ascii',offset+2,offset+7)==='Adobe')parts.push(bytes.subarray(start,end));
  offset=end;
  if(marker===218){
   image=true;const scan=offset;
   while(offset<bytes.length){if(bytes[offset]!==255){offset++;continue;}let next=offset+1;while(bytes[next]===255)next++;const code=bytes[next];if(code===0||code>=208&&code<=215){offset=next+1;continue;}break;}
   parts.push(bytes.subarray(scan,offset));
  }
 }
 invalid();
}
function webpChunks(bytes,start,end,frame=false){
 const parts=[];let offset=start,image=false;
 const keep=new Set(frame?['ALPH','VP8 ','VP8L']:['VP8X','ICCP','ANIM','ANMF','ALPH','VP8 ','VP8L']);
 while(offset+8<=end){
  const size=bytes.readUInt32LE(offset+4),next=offset+8+size+(size%2),type=bytes.toString('ascii',offset,offset+4);if(next>end)invalid();
  if(['VP8 ','VP8L'].includes(type))image=true;
  if(keep.has(type)){
   let chunk=Buffer.from(bytes.subarray(offset,next));
   if(type==='VP8X'){if(size!==10)invalid();chunk[8]&=~12;}
   if(type==='ANMF'){if(size<16)invalid();const child=webpChunks(bytes,offset+24,offset+8+size,true);if(!child.image)invalid();image=true;const payload=Buffer.concat([bytes.subarray(offset+8,offset+24),child.bytes]);chunk=Buffer.alloc(8+payload.length+(payload.length%2));chunk.write('ANMF');chunk.writeUInt32LE(payload.length,4);payload.copy(chunk,8);}
   parts.push(chunk);
  }
  offset=next;
 }
 if(offset!==end)invalid();return {bytes:Buffer.concat(parts),image};
}
export function stripPhotoMetadata(bytes,mime){
 if(mime==='image/png')return png(bytes);
 if(mime==='image/jpeg')return jpeg(bytes);
 if(mime==='image/webp'){
  if(bytes.length<12)invalid();const end=bytes.readUInt32LE(4)+8;if(end>bytes.length||end<12)invalid();const result=webpChunks(bytes,12,end);if(!result.image)invalid();const header=Buffer.from(bytes.subarray(0,12));header.writeUInt32LE(result.bytes.length+4,4);return Buffer.concat([header,result.bytes]);
 }
 invalid();
}
