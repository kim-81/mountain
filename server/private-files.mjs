import path from 'node:path';
export function insideDirectory(root,target){const relative=path.relative(path.resolve(root),path.resolve(target));return !relative||(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep));}
export function privateFilePath(relative,{repository=false}={}){
 const name=relative.replaceAll('\\','/'),parts=name.toLowerCase().split('/'),base=parts.at(-1);
 if(repository&&name==='tests/fixtures/기능검사용-가상경로.gpx')return false;
 if(repository&&name==='.env.example')return false;
 if(repository&&['.gitignore','.gitattributes','.githooks/pre-commit','.githooks/pre-push'].includes(name))return false;
 if(repository&&['outputs/sangil-ttara-0.8.6-debug.apk','outputs/sangil-ttara-0.8.7-debug.apk'].includes(name))return false;
 if(parts.some(p=>p.startsWith('.')||['backups','private-data'].includes(p)))return true;
 return /\.(?:(?:sqlite(?:3)?|db)(?:[.-].*)?|jks|keystore|p12|pfx|pem|key|mobileprovision|log|gpx|jsonl|bak|backup|dump|apk)$/i.test(base)||/^sangil-ttara-(?:records|account|review-|national-route-favorites).*\.json$/i.test(base);
}
