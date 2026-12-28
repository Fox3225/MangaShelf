param([ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$ProfileName=('ensaio-'+[Guid]::NewGuid().ToString('N')))
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:MANGA_TEST=Join-Path (Get-Location) "build\$ProfileName"
if(Test-Path $env:MANGA_TEST){throw "O perfil deve ser novo para evitar sobreposição de testes."}
$env:VITE_VALIDATION="1"
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $env:MANGA_TEST 'WebView'
$exe='src-tauri/target/release/mangashelf.exe'
function Invoke-MangaShelfTest([string]$Expected){
  $report=Join-Path $env:MANGA_TEST 'report.json'
  $p=Start-Process $exe -PassThru -WindowStyle Hidden
  try {
    for($i=0;$i -lt 70;$i++){
      Start-Sleep -Seconds 1
      if((Test-Path $report) -and ((Get-Content $report -Raw) -match '"ok"|"reiniciado"|"erro:')){break}
    }
    $text=Get-Content $report -Raw
    $text
    if(($text | ConvertFrom-Json)[-1] -ne $Expected){throw 'Falha no teste do WebView2'}
    Copy-Item $report (Join-Path $env:MANGA_TEST "$Expected.json")
    Remove-Item -LiteralPath $report
  } finally { if(!$p.HasExited){$p.Kill();$p.WaitForExit()} }
}
try {
  node scripts/fixtures.mjs $env:MANGA_TEST
  if ($LASTEXITCODE) {throw "Dados de teste"}
  $packs=Join-Path $env:MANGA_TEST 'Acervo\Pacotes'
  $hashes=(Get-ChildItem -LiteralPath $packs -File | Get-FileHash).Hash
  npm.cmd run build
  if ($LASTEXITCODE) {throw "Interface"}
  cargo build --manifest-path src-tauri/Cargo.toml --release --features custom-protocol,validation
  if ($LASTEXITCODE) {throw "Aplicativo"}
  Invoke-MangaShelfTest 'ok'
  Invoke-MangaShelfTest 'reiniciado'
  Copy-Item -LiteralPath $exe -Destination "$env:MANGA_TEST/verificador.exe"
  $org=node -e "import('./scripts/organize-test.mjs').then(m=>m.prepare(process.argv[1],process.argv[2]))" $ProfileName $exe
  if ($LASTEXITCODE) {throw 'Perfil de organização'}
  node scripts/ui.mjs $org "build/$org/MangaShelf.exe" organize
  if ($LASTEXITCODE) {throw 'Organização, zoom e lupa'}
  if ((Get-ChildItem -LiteralPath $packs -Force).Count -ne 2 -or
      (Compare-Object $hashes (Get-ChildItem -LiteralPath $packs -File | Get-FileHash).Hash)) {
    throw 'A leitura extraiu ou alterou arquivos no acervo.'
  }
  node scripts/ui.mjs $ProfileName $exe exercise
  if ($LASTEXITCODE) {throw 'Teste de interface'}
  node scripts/ui.mjs $ProfileName $exe move
  if ($LASTEXITCODE) {throw 'Edição de unidade disponível'}
  $chapter=Join-Path $env:MANGA_TEST 'Acervo\Horizonte\Capítulo 02'
  Rename-Item -LiteralPath $chapter -NewName 'Capítulo 02.offline'
  try {
    node scripts/ui.mjs $ProfileName $exe move missing
    if ($LASTEXITCODE) {throw 'Edição de unidade ausente'}
    node scripts/ui.mjs $ProfileName $exe missing "$chapter.offline"
    if ($LASTEXITCODE) {throw 'Mudança do caminho'}
  } finally {
    Rename-Item -LiteralPath "$chapter.offline" -NewName 'Capítulo 02'
  }
  node scripts/ui.mjs $ProfileName $exe missing
  if ($LASTEXITCODE) {throw 'Remoção de unidade ausente'}
}finally{
  Remove-Item Env:VITE_VALIDATION,Env:MANGA_TEST,Env:WEBVIEW2_USER_DATA_FOLDER -ErrorAction SilentlyContinue
}

