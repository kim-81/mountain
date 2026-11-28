import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {stripPhotoMetadata} from '../server/photo-metadata.mjs';
import {decodeReviewPhoto,resolveReviewPhotos} from '../server/review-photos.mjs';
import {photoDimensions} from '../web/js/photo-files.js';
const base=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0z8AAAAASUVORK5CYII=','base64');
function pngChunk(type,text){const data=Buffer.from(text),chunk=Buffer.alloc(data.length+12);chunk.writeUInt32BE(data.length);chunk.write(type,4);data.copy(chunk,8);return chunk;}
test('PNG 사진의 EXIF·설명·후행 데이터는 저장 및 공개 응답에서 제거하고 이미지 지점을 보존한다',()=>{
 const metadata=Buffer.concat([base.subarray(0,-12),pngChunk('eXIf','example-location'),pngChunk('tEXt','Author\0example-person'),base.subarray(-12),Buffer.from('trailing-private')]);
 const clean=stripPhotoMetadata(metadata,'image/png');assert.deepEqual(clean,base);
 const input='data:image/png;base64,'+metadata.toString('base64'),decoded=decodeReviewPhoto(input);assert.deepEqual(decoded.bytes,base);
 const stored=resolveReviewPhotos([input],'a'.repeat(32));assert.equal(stored[0],'data:image/png;base64,'+base.toString('base64'));
 assert.throws(()=>stripPhotoMetadata(Buffer.from('invalid'),'image/png'));const broken=Buffer.from(base);broken.writeUInt32BE(99999999,8);assert.throws(()=>stripPhotoMetadata(broken,'image/png'));
});
test('JPEG의 EXIF·설명과 원본 썸네일을 제거하며 압축 이미지와 크기는 유지한다',async()=>{
 const jpeg=await fs.readFile(new URL('fixtures/security-sample.jpg',import.meta.url));
 const segment=(marker,text)=>{const data=Buffer.from(text),out=Buffer.alloc(data.length+4);out[0]=255;out[1]=marker;out.writeUInt16BE(data.length+2,2);data.copy(out,4);return out;};
 const input=Buffer.concat([jpeg.subarray(0,2),segment(225,'Exif\0\0example-location'),segment(254,'example-person'),jpeg.subarray(2),Buffer.from('trailing-private')]);
 const clean=stripPhotoMetadata(input,'image/jpeg');assert.deepEqual(photoDimensions(clean),photoDimensions(jpeg));assert.ok(!clean.includes(Buffer.from('example-location')));assert.ok(!clean.includes(Buffer.from('example-person')));assert.ok(!clean.includes(Buffer.from('trailing-private')));assert.deepEqual(clean,stripPhotoMetadata(jpeg,'image/jpeg'));
 assert.throws(()=>stripPhotoMetadata(jpeg.subarray(0,-2),'image/jpeg'));
});
function riffChunk(type,data){const b=Buffer.alloc(8+data.length+(data.length%2));b.write(type);b.writeUInt32LE(data.length,4);data.copy(b,8);return b;}
test('WebP 부가정보 청크와 플래그를 제거하고 이미지 청크 및 RIFF 길이는 일치시킨다',()=>{
 // 컨테이너 처리용 가상 비트스트림입니다. 실제 사진 디코딩 검사가 아닙니다.
 const flags=Buffer.alloc(10);flags[0]=12;const image=riffChunk('VP8L',Buffer.from([47,0,0,0,0]));
 const chunks=Buffer.concat([riffChunk('VP8X',flags),image,riffChunk('EXIF',Buffer.from('example-location')),riffChunk('XMP ',Buffer.from('example-person'))]);
 const header=Buffer.alloc(12);header.write('RIFF');header.writeUInt32LE(chunks.length+4,4);header.write('WEBP',8);
 const clean=stripPhotoMetadata(Buffer.concat([header,chunks,Buffer.from('trailing-private')]),'image/webp');assert.equal(clean.length,12+18+image.length);assert.equal(clean.readUInt32LE(4),clean.length-8);assert.equal(clean[20]&12,0);assert.ok(clean.includes(image));assert.ok(!clean.includes(Buffer.from('example-location')));assert.ok(!clean.includes(Buffer.from('example-person')));
 const bad=Buffer.from(clean);bad.writeUInt32LE(99999999,4);assert.throws(()=>stripPhotoMetadata(bad,'image/webp'));
});
