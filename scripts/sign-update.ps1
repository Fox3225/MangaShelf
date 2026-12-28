param([string]$Release='release')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$config=Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json
$exe=Get-Item -LiteralPath "$Release/MangaShelf.exe"
$v=$config.version
if($exe.VersionInfo.ProductVersion -ne $v){throw 'Versão incorreta do executável'}
$dir=Join-Path $env:LOCALAPPDATA 'MangaShelf-Release'
$local=!$env:TAURI_SIGNING_PRIVATE_KEY
try {
  if($local){
    if((Get-Content "$dir/updater.pub" -Raw).Trim() -ne $config.plugins.updater.pubkey){throw 'Chave pública divergente'}
    $secret=Get-Content "$dir/updater.dpapi" | ConvertTo-SecureString
    $env:TAURI_SIGNING_PRIVATE_KEY=[Net.NetworkCredential]::new('',$secret).Password
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=''
  }
  node node_modules/@tauri-apps/cli/tauri.js signer sign --app-version $v $exe.FullName | Out-Null
  if($LASTEXITCODE){throw 'Assinatura não gerada'}
} finally {
  if($local){Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY,Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue}
}
$asset=@{
  signature=(Get-Content -LiteralPath "$($exe.FullName).sig" -Raw).Trim()
  url="https://github.com/Fox3225/MangaShelf/releases/download/v$v/MangaShelf.exe"
}
@{version=$v;pub_date=[DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ');platforms=@{'windows-x86_64'=$asset}} | ConvertTo-Json -Depth 5 | Set-Content "$Release/latest.json" -Encoding utf8NoBOM
Write-Output "Manifesto de atualização gerado para $v"
