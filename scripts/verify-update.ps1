param([Parameter(Mandatory)][string]$Verifier,[string]$Release='release')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:MANGA_TEST=Join-Path (Get-Location) ('build/verify-signature-'+[guid]::NewGuid().ToString('N'))
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $env:MANGA_TEST 'WebView'
$env:MANGA_VERIFY_RELEASE=(Resolve-Path $Release).Path
try {
  $p=Start-Process -FilePath $Verifier -WindowStyle Hidden -PassThru
  if(!$p.WaitForExit(30000)){ $p.Kill(); throw 'Tempo de verificação excedido' }
  $result=Get-Content -LiteralPath "$env:MANGA_TEST/signature.txt" -Raw
  if($result -ne 'ok'){throw $result}
  'Assinatura e versão verificadas. Pacote modificado, versão repetida e versão divergente rejeitados.'
}finally{
  Remove-Item Env:MANGA_TEST,Env:WEBVIEW2_USER_DATA_FOLDER,Env:MANGA_VERIFY_RELEASE -ErrorAction SilentlyContinue
}
