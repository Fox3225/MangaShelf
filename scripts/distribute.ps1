param([string]$Executable,[string]$Release='release')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$stage='build/dist-'+[guid]::NewGuid().ToString('N')
$portable="$stage/MangaShelf-Portable"
New-Item $portable,$release -ItemType Directory -Force | Out-Null
$version=(Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json).version
$installer="src-tauri/target/release/bundle/nsis/MangaShelf_${version}_x64-setup.exe"
if((Get-Item $installer).Length -lt (Get-Item build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe).Length){throw 'Instalador sem runtime'}
if(!$Executable){
  # O Tauri marca a cópia que vai no NSIS. Distribua essa mesma cópia nos três formatos.
  & 'C:\Program Files\7-Zip\7z.exe' e $installer 'mangashelf.exe' "-o$stage" -y | Out-Null
  if($LASTEXITCODE){throw 'Falha ao obter o executável do instalador'}
  $Executable="$stage/mangashelf.exe"
}
if((Get-Item -LiteralPath $Executable).VersionInfo.ProductVersion -ne $version){throw 'Versão divergente do instalador'}
Copy-Item $installer "$release/MangaShelf-Setup-x64.exe"
Copy-Item $Executable "$release/MangaShelf.exe"
Copy-Item "$release/MangaShelf.exe" $portable
Copy-Item public/LICENCAS.txt,README.md $portable
Copy-Item build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe $portable
'Perfil portátil ao lado do executável.' | Set-Content "$portable/portable.flag"
Compress-Archive -Path $portable -DestinationPath "$release/MangaShelf-Portable-x64.zip" -CompressionLevel Fastest -Force
$files=@('MangaShelf.exe','MangaShelf-Portable-x64.zip','MangaShelf-Setup-x64.exe')
$files | ForEach-Object { $hash=Get-FileHash "$release/$_" -Algorithm SHA256; "$($hash.Hash)  $_" } | Set-Content "$release/SHA256SUMS.txt" -Encoding ascii

