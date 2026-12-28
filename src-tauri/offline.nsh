!define MANGA_WEBVIEW_KEY "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define MANGA_RUNTIME "${__FILEDIR__}\..\build\MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
!macro NSIS_HOOK_PREINSTALL
  Push $0
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${MANGA_WEBVIEW_KEY}" "pv"
  StrCmp $0 "" 0 runtime_ok
  ReadRegStr $0 HKCU "SOFTWARE\${MANGA_WEBVIEW_KEY}" "pv"
  StrCmp $0 "" 0 runtime_ok
  InitPluginsDir
  DetailPrint "Instalando Microsoft Edge WebView2 Runtime..."
  SetCompress off
  File /oname=$PLUGINSDIR\WebView2Setup.exe "${MANGA_RUNTIME}"
  SetCompress auto
  ExecWait '"$PLUGINSDIR\WebView2Setup.exe" /silent /install' $0
  StrCmp $0 "0" runtime_ok
  MessageBox MB_ICONSTOP "Falha ao instalar o WebView2 (código $0). Execute o instalador do runtime e tente novamente."
  Abort
  runtime_ok:
  Pop $0
!macroend
