param([Parameter(Mandatory=$true)][string]$ProjectPath,[Parameter(Mandatory=$true)][string]$OutputPath,[string]$Serial='emulator-5554')
$ErrorActionPreference='Stop'
if($Serial -notmatch '^emulator-\d+$'){throw '이 검사는 Android 가상기기에서만 실행합니다.'}
$settings=Get-Content (Join-Path $ProjectPath '.build-tools/build-settings.json') -Raw | ConvertFrom-Json
$adbPath=Join-Path $settings.sdk 'platform-tools/adb.exe'
New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
if(((& $adbPath -s $Serial shell getprop sys.boot_completed) -join '').Trim() -ne '1'){throw '가상기기 부팅이 끝난 뒤 검사를 실행하세요.'}
if(((& $adbPath -s $Serial shell pm list instrumentation) -join '') -notmatch 'NationwideLocationInstrumentation'){throw 'GPS 전용 검사용 APK를 먼저 설치하세요.'}
$logPath=Join-Path $OutputPath 'android-native-gps-0.9.6.txt'
$errorPath=Join-Path $OutputPath 'android-native-gps-0.9.6-error.txt'
& $adbPath -s $Serial shell pm grant kr.seoultrail.app android.permission.ACCESS_FINE_LOCATION
& $adbPath -s $Serial shell pm grant kr.seoultrail.app android.permission.ACCESS_COARSE_LOCATION
& $adbPath -s $Serial shell settings put secure location_mode 3
$wifiBefore=(& $adbPath -s $Serial shell settings get global wifi_on).Trim()
$dataBefore=(& $adbPath -s $Serial shell settings get global mobile_data).Trim()
try {
 & $adbPath -s $Serial shell svc wifi disable
 & $adbPath -s $Serial shell svc data disable
 & $adbPath -s $Serial shell run-as kr.seoultrail.app rm -f cache/nationwide-location-phase.txt
 $testProcess=Start-Process -FilePath $adbPath -ArgumentList @('-s',$Serial,'shell','am','instrument','-w','kr.seoultrail.app.test/kr.seoultrail.app.NationwideLocationInstrumentation') -WindowStyle Hidden -RedirectStandardOutput $logPath -RedirectStandardError $errorPath -PassThru
 $deadline=(Get-Date).AddSeconds(160);$injected=$false
 while(!$testProcess.HasExited -and (Get-Date) -lt $deadline){
   try {$phase=(& $adbPath -s $Serial shell run-as kr.seoultrail.app cat cache/nationwide-location-phase.txt 2>$null) -join ''}catch{$phase=''}
   if(!$injected -and $phase -like '*waiting-for-gps*'){
     Start-Sleep -Seconds 2
     foreach($latitude in @('33.3600','33.3601','33.3602','33.3603')){& $adbPath -s $Serial emu geo fix 126.5300 $latitude;Start-Sleep -Seconds 4}
     $injected=$true
   }
   Start-Sleep -Milliseconds 500
 }
 if(!$testProcess.HasExited){throw 'GPS 검사 제한 시간을 초과했습니다.'}
 $result=Get-Content $logPath -Raw
 Write-Output $result
 if(!$injected -or $result -notmatch 'passed=true'){throw '가상 GPS 검사가 통과하지 않았습니다.'}
} finally {
 if($wifiBefore -eq '1'){& $adbPath -s $Serial shell svc wifi enable}else{& $adbPath -s $Serial shell svc wifi disable}
 if($dataBefore -eq '1'){& $adbPath -s $Serial shell svc data enable}else{& $adbPath -s $Serial shell svc data disable}
}
