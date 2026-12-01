// 브라우저 설치 제안은 사용자가 버튼을 누를 때만 표시합니다.
let pendingInstall;
const installButton=document.getElementById('install');
const native=!!(window.AndroidTrail||window.webkit?.messageHandlers?.trail);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
document.getElementById('environment').textContent=native?'현재 APK·네이티브 앱에서 안내를 보고 있습니다.':standalone?'현재 홈 화면에 추가된 웹앱으로 실행 중입니다.':!isSecureContext?'현재 연결에서는 설치·위치 기능이 제한될 수 있습니다. 배포된 HTTPS 주소를 사용하세요.':'현재 브라우저에서 실행 중입니다. 아래 기기별 안내를 따라 주세요.';
window.addEventListener('beforeinstallprompt',event=>{if(native||standalone)return;event.preventDefault();pendingInstall=event;installButton.hidden=false;});
installButton.addEventListener('click',async()=>{if(!pendingInstall)return;const prompt=pendingInstall;pendingInstall=null;installButton.hidden=true;try{await prompt.prompt();await prompt.userChoice;}catch{document.getElementById('environment').textContent='브라우저 메뉴에서 설치를 진행해 주세요.';}});
window.addEventListener('appinstalled',()=>{pendingInstall=null;installButton.hidden=true;document.getElementById('environment').textContent='웹앱 설치가 완료되었습니다. 추가된 아이콘으로 열어 주세요.';});
