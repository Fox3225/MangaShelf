param([string]$Executable='src-tauri/target/release/mangashelf.exe')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$release='release'
$portable='build/MangaShelf-Portable'
if(Test-Path "$portable/Dados"){throw 'Não inclua dados de perfil na distribuição.'}
New-Item $portable,$release -ItemType Directory -Force | Out-Null
$version=(Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json).version
$installer="src-tauri/target/release/bundle/nsis/MangaShelf_${version}_x64-setup.exe"
if((Get-Item $installer).Length -lt (Get-Item build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe).Length){throw 'Instalador sem runtime'}
Copy-Item $installer "$release/MangaShelf-Setup-x64.exe"
Copy-Item $Executable "$release/MangaShelf.exe"
Copy-Item "$release/MangaShelf.exe" $portable
Copy-Item public/LICENCAS.txt,README.md $portable
Copy-Item build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe $portable
'Perfil portátil ao lado do executável.' | Set-Content "$portable/portable.flag"
Compress-Archive -Path $portable -DestinationPath "$release/MangaShelf-Portable-x64.zip" -CompressionLevel Fastest -Force
$files=@('MangaShelf.exe','MangaShelf-Portable-x64.zip','MangaShelf-Setup-x64.exe')
$files | ForEach-Object { $hash=Get-FileHash "$release/$_" -Algorithm SHA256; "$($hash.Hash)  $_" } | Set-Content "$release/SHA256SUMS.txt" -Encoding ascii

