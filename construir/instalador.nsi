Unicode true
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
Name "Caixa do Bar"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\Caixa do Bar"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${VERSAO}.0"
VIAddVersionKey "ProductName" "Caixa do Bar"
VIAddVersionKey "FileDescription" "Instalador do Caixa do Bar"
VIAddVersionKey "FileVersion" "${VERSAO}"
VIAddVersionKey "LegalCopyright" ""
!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\CaixaDoBar"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Caixa do Bar.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Caixa do Bar"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Este programa precisa do Windows de 64 bits."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Este programa precisa do Windows 10 ou mais novo."
    Abort
  ${EndIf}
FunctionEnd
!macro FECHADO un
Function ${un}ConfereFechado
  tenta:
  IfFileExists "$INSTDIR\Caixa do Bar.exe" 0 livre
  ClearErrors
  FileOpen $0 "$INSTDIR\Caixa do Bar.exe" a
  IfErrors 0 fecha
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Feche o Caixa do Bar para continuar." IDRETRY tenta
  Abort
  fecha:
  FileClose $0
  livre:
FunctionEnd
!macroend
!insertmacro FECHADO ""
!insertmacro FECHADO "un."
Section
  Call ConfereFechado
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "${PASTA}/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$DESKTOP\Caixa do Bar.lnk" "$INSTDIR\Caixa do Bar.exe"
  CreateShortcut "$SMPROGRAMS\Caixa do Bar.lnk" "$INSTDIR\Caixa do Bar.exe"
  WriteRegStr HKCU "${CHAVE}" "DisplayName" "Caixa do Bar"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\Caixa do Bar.exe"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
SectionEnd
; As vendas ficam em outra pasta (AppData\Roaming\Caixa do Bar) e NÃO são apagadas.
Section "Uninstall"
  Call un.ConfereFechado
  Delete "$DESKTOP\Caixa do Bar.lnk"
  Delete "$SMPROGRAMS\Caixa do Bar.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CHAVE}"
SectionEnd
