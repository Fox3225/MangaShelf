param([string]$Release='release')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$seven='C:\Program Files\7-Zip\7z.exe'
$out='build/verify-'+[guid]::NewGuid().ToString('N')
foreach($pair in @(@('setup',"$Release/MangaShelf-Setup-x64.exe"),@('zip',"$Release/MangaShelf-Portable-x64.zip"))){
  $folder="$out/$($pair[0])"
  & $seven x $pair[1] "-o$folder" -y | Out-Null
  if($LASTEXITCODE){throw "Pacote inválido"}
  $files=Get-ChildItem $folder -Recurse -File
  $app=$files | Where-Object Name -eq 'MangaShelf.exe'
  $runtime=$files | Where-Object Name -in 'MicrosoftEdgeWebView2RuntimeInstallerX64.exe','WebView2Setup.exe'
  if(!$app -or !$runtime){throw "Arquivos ausentes em $folder"}
  if((Get-FileHash $app.FullName).Hash -ne (Get-FileHash "$Release/MangaShelf.exe").Hash){throw 'EXE divergente'}
  if((Get-FileHash $runtime.FullName).Hash -ne (Get-FileHash build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe).Hash){throw 'Runtime divergente'}
  if($files | Where-Object Extension -eq '.sqlite'){throw 'Perfil deveria estar vazio'}
  "Hashes verificados em $folder"
  if($pair[0] -eq 'zip'){
    if(!(Test-Path (Join-Path $app.Directory.FullName 'portable.flag'))){throw 'Marcador ausente'}
    node scripts/ui.mjs portatil $app.FullName smoke
    if($LASTEXITCODE){throw 'Falha ao testar ZIP'}
    if(!(Test-Path (Join-Path $app.Directory.FullName 'Dados/biblioteca.sqlite'))){throw 'Perfil portátil ausente'}
  }
}

