// Node.js 24 내장 HTTP·SQLite만 사용합니다. 외부 웹 프레임워크는 없습니다.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { openDatabase } from '../server/database.mjs';
import { createAPI } from '../server/api.mjs';
import { serverConfig } from '../server/config.mjs';
import { requestHostAllowed } from '../server/request-host.mjs';
import {staticFiles} from '../server/static-files.mjs';
import {insideDirectory} from '../server/private-files.mjs';

const root = fileURLToPath(new URL('../web/', import.meta.url));
const config = serverConfig();
const storage = config.dataDirectory;
await fs.mkdir(storage, { recursive: true });
if(insideDirectory(await fs.realpath(root),await fs.realpath(storage)))throw Error('개인정보 저장 폴더를 공개 웹 폴더 밖에 지정해 주세요.');
const database = openDatabase(path.join(storage, 'sangil.sqlite'));
const handleAPI = createAPI(database, config);
const serveStatic=staticFiles(root);

const server = http.createServer(async (request, response) => {
  if (!requestHostAllowed(request, config)) { response.writeHead(403); response.end('Host not allowed'); return; }
  if (await handleAPI(request, response)) return;
  await serveStatic(request,response);
});
server.listen(config.port, config.host, () => {
  console.log(`산길따라: ${config.publicOrigin || `http://127.0.0.1:${config.port}`}`);
  console.log('계정·일정·후기는 지정된 데이터 폴더의 sangil.sqlite에 저장됩니다.');
  if (process.argv.includes('--open') && process.platform === 'win32') execFile('rundll32.exe', ['url.dll,FileProtocolHandler', config.publicOrigin || `http://127.0.0.1:${config.port}`], () => {});
});
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `${config.port} 포트가 사용 중입니다. 이전 실행을 종료해 주세요.` : error.message); database.close(); process.exitCode = 1; });
process.on('SIGINT', () => server.close(() => { database.close(); process.exit(0); }));
process.on('SIGTERM', () => server.close(() => { database.close(); process.exit(0); }));
