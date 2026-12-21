Unicode true
!include "MUI2.nsh"
!define APP "Gia"
!define VER "1.2.0"
!define REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\GiaDesktop"
Name "${APP}"
OutFile "dist/Gia-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Gia"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
AutoCloseWindow true
ShowInstDetails nevershow
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
VIProductVersion "1.2.0.0"
VIAddVersionKey /LANG=1042 "ProductName" "Gia"
VIAddVersionKey /LANG=1042 "FileDescription" "Gia 설치"
VIAddVersionKey /LANG=1042 "FileVersion" "1.2.0"
VIAddVersionKey /LANG=1042 "LegalCopyright" "Gia"
Section
  nsExec::Exec 'taskkill /F /IM Gia.exe'
  Sleep 500
  SetOutPath "$INSTDIR"
  File /r "dist/win-unpacked/*.*"
  WriteUninstaller "$INSTDIR\Uninstall Gia.exe"
  CreateShortcut "$DESKTOP\Gia.lnk" "$INSTDIR\Gia.exe"
  CreateShortcut "$SMPROGRAMS\Gia.lnk" "$INSTDIR\Gia.exe"
  WriteRegStr HKCU "${REG}" "DisplayName" "Gia"
  WriteRegStr HKCU "${REG}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${REG}" "Publisher" "Gia"
  WriteRegStr HKCU "${REG}" "DisplayIcon" "$INSTDIR\Gia.exe"
  WriteRegStr HKCU "${REG}" "UninstallString" '"$INSTDIR\Uninstall Gia.exe"'
  WriteRegDWORD HKCU "${REG}" "NoModify" 1
  WriteRegDWORD HKCU "${REG}" "NoRepair" 1
SectionEnd
Function .onInstSuccess
  Exec '"$INSTDIR\Gia.exe"'
FunctionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM Gia.exe'
  Sleep 500
  Delete "$DESKTOP\Gia.lnk"
  Delete "$SMPROGRAMS\Gia.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${REG}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.giafamily.gia.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Gia"
SectionEnd
