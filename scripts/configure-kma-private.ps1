# Windows 기본 입력 창입니다. 키를 명령행·클립보드·로그·공개 웹 파일에 기록하지 않습니다.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$project=Split-Path -Parent $PSScriptRoot
$privateDirectory=Join-Path $project '.local-data'
$privateFile=Join-Path $privateDirectory 'kma.env'
$form=New-Object System.Windows.Forms.Form
$form.Text='산길따라 · 기상청 비공개 설정'
$form.Size=New-Object System.Drawing.Size(550,330)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$description=New-Object System.Windows.Forms.Label
$description.Location=New-Object System.Drawing.Point(20,20)
$description.Size=New-Object System.Drawing.Size(490,100)
$description.Text="공공데이터포털의 일반 인증키(Decoding)를 붙여 넣으세요.`n키는 이 컴퓨터의 .local-data\kma.env에만 저장됩니다.`nGitHub·APK·운영 서버로 전송하지 않습니다.`n기존 기상청 설정이 있다면 이 키로 교체합니다."
$inputBox=New-Object System.Windows.Forms.TextBox
$inputBox.Location=New-Object System.Drawing.Point(20,125)
$inputBox.Size=New-Object System.Drawing.Size(490,30)
$inputBox.UseSystemPasswordChar=$true
$inputBox.MaxLength=600
$status=New-Object System.Windows.Forms.Label
$status.Location=New-Object System.Drawing.Point(20,168)
$status.Size=New-Object System.Drawing.Size(490,45)
$save=New-Object System.Windows.Forms.Button
$save.Text='이 컴퓨터에 비공개 저장'
$save.Location=New-Object System.Drawing.Point(20,220)
$save.Size=New-Object System.Drawing.Size(240,40)
$cancel=New-Object System.Windows.Forms.Button
$cancel.Text='닫기'
$cancel.Location=New-Object System.Drawing.Point(280,220)
$cancel.Size=New-Object System.Drawing.Size(230,40)
$cancel.Add_Click({$form.Close()})
$save.Add_Click({
 $key=''
 try {
  $key=$inputBox.Text.Trim()
  if($key.Contains('%')){$key=[Uri]::UnescapeDataString($key)}
  if($key.Length -lt 20 -or $key.Length -gt 500 -or $key -notmatch '^[A-Za-z0-9+/=_-]+$'){throw 'invalid'}
  if((Test-Path -LiteralPath $privateDirectory) -and ((Get-Item -LiteralPath $privateDirectory -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'linked-directory'}
  if((Test-Path -LiteralPath $privateFile) -and ((Get-Item -LiteralPath $privateFile -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'linked-file'}
  [IO.Directory]::CreateDirectory($privateDirectory) | Out-Null
  if(!(Test-Path -LiteralPath $privateFile)){[IO.File]::WriteAllText($privateFile,'')}
  $identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls.exe $privateFile /inheritance:r /grant:r "${identity}:(F)" '*S-1-5-18:(F)' *> $null
  if($LASTEXITCODE -ne 0){throw 'permissions'}
  [IO.File]::WriteAllText($privateFile,"KMA_SERVICE_KEY=$key`n",(New-Object Text.UTF8Encoding($false)))
  $inputBox.Clear()
  $status.Text='비공개 저장 완료. 기상청-연결검사.cmd로 실제 예보를 확인할 수 있습니다.'
 } catch {$status.Text='저장하지 못했습니다. 키 형식과 이 컴퓨터의 파일 쓰기 권한을 확인하세요.'}
 finally {$key='';$inputBox.Clear()}
})
$form.Controls.AddRange(@($description,$inputBox,$status,$save,$cancel))
try {[void]$form.ShowDialog()}finally{$inputBox.Clear();$form.Dispose()}
