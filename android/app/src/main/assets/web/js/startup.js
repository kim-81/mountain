// HTML을 직접 연 경우에도 실행 방법을 안내합니다. 인라인 스크립트를 사용하지 않습니다.
if(location.protocol==='file:'&&!window.AndroidTrail&&!window.webkit?.messageHandlers?.trail){
 document.getElementById('startup-message').textContent='파일을 직접 여셨습니다. 아래 실행 안내를 확인해 주세요.';
 document.getElementById('file-open-guide').hidden=false;
 document.getElementById('connection').textContent='실행 안내';
}
