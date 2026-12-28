$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$runtime='build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe'
if(!(Test-Path $runtime)){
 New-Item -ItemType Directory -Force build | Out-Null
 curl.exe --retry 2 -fsSL --proto '=https' -o $runtime 'https://go.microsoft.com/fwlink/?linkid=2124701'
 if($LASTEXITCODE){throw 'Não foi possível obter o instalador offline do WebView2'}
}
$signature=Get-AuthenticodeSignature $runtime
if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,'){throw 'Assinatura inválida do WebView2'}

