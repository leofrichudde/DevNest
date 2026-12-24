; Migrate only Leofric Hudde's per-user DevNest. Never execute a registry command.
!define LEGACY_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DevNest"
Var LegacyDir
!macro NSIS_HOOK_PREINSTALL
  StrCpy $LegacyDir ""
  ReadRegStr $0 HKCU "${LEGACY_KEY}" "Publisher"
  ReadRegStr $1 HKCU "${LEGACY_KEY}" "MainBinaryName"
  ReadRegStr $2 HKCU "${LEGACY_KEY}" "DisplayVersion"
  ReadRegStr $3 HKCU "Software\Leofric Hudde\DevNest" ""
  ReadRegStr $5 HKCU "${LEGACY_KEY}" "UninstallString"
  ReadRegStr $4 HKCU "${LEGACY_KEY}" "InstallLocation"
  ${If} $0 == "Leofric Hudde"
  ${AndIf} $1 == "devnest.exe"
  ${AndIf} $3 != ""
  ${AndIf} $5 == '"$3\uninstall.exe"'
  ${AndIf} $4 == '"$3"'
  ${AndIf} ${FileExists} "$3\devnest.exe"
    ${If} $2 == "1.1.0"
    ${OrIf} $2 == "1.0.0"
      StrCpy $LegacyDir "$3"
      !insertmacro CheckIfAppIsRunning "devnest.exe" "DevNest"
      ; Allow the new installer to create shortcuts even in /UPDATE mode.
      StrCpy $UpdateMode 0
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $LegacyDir != ""
  ${AndIf} ${FileExists} "$INSTDIR\devroft.exe"
    ClearErrors
    Delete "$LegacyDir\devnest.exe"
    ${IfNot} ${Errors}
      ${If} $LegacyDir != $INSTDIR
        ${IfNot} ${FileExists} "$LegacyDir\devroft.exe"
          Delete "$LegacyDir\uninstall.exe"
          RMDir "$LegacyDir"
        ${EndIf}
      ${EndIf}
      !insertmacro IsShortcutTarget "$SMPROGRAMS\DevNest.lnk" "$LegacyDir\devnest.exe"
      Pop $0
      ${If} $0 = 1
        Delete "$SMPROGRAMS\DevNest.lnk"
      ${EndIf}
      !insertmacro IsShortcutTarget "$DESKTOP\DevNest.lnk" "$LegacyDir\devnest.exe"
      Pop $0
      ${If} $0 = 1
        Delete "$DESKTOP\DevNest.lnk"
      ${EndIf}
      DeleteRegKey HKCU "${LEGACY_KEY}"
      DeleteRegValue HKCU "Software\Leofric Hudde\DevNest" ""
      DeleteRegKey /ifempty HKCU "Software\Leofric Hudde\DevNest"
    ${EndIf}
  ${EndIf}
!macroend
