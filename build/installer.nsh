; Custom NSIS hooks for QText.
;
; 1) Adds an "Open with QText" entry to the right-click menu of folders, so a
;    whole directory can be opened as a workspace straight from Explorer.
; 2) Makes uninstall SURGICAL: it removes only the files we installed, so a file
;    the user saved inside the install folder (e.g. a Markdown note next to the
;    app) is preserved instead of being wiped by a blanket "RMDir /r $INSTDIR".
;
; Registry entries are written under HKCU\Software\Classes (per-user) so they
; work without admin rights, matching the per-user install.
Var qtextNewMarkdownOption
Var qtextNewMarkdownCheckbox
!include "nsDialogs.nsh"
!macro customPageAfterChangeDir
  Page custom QTextNewMarkdownPage QTextNewMarkdownPageLeave
!macroend
; NSIS static analysis does not count Page custom callbacks as function references.
!pragma warning disable 6010
Function QTextNewMarkdownPage
  nsDialogs::Create 1018
  Pop $0
  StrCmp $0 error qtextNewMarkdownPageAbort
  ${NSD_CreateLabel} 0 0 100% 20u "Optional Windows Explorer integration:"
  Pop $0
  ${NSD_CreateCheckbox} 0 24u 100% 30u "Add a New Markdown file (.md) option to Explorer's right-click New menu"
  Pop $qtextNewMarkdownCheckbox
  ; Enable by default on a fresh install. Keep an explicit opt-out (0) across updates.
  ClearErrors
  ReadRegDWORD $1 HKCU "Software\QText\Installer" "CreateMarkdownContextMenu"
  IfErrors qtextNewMarkdownPageCheck
  ${If} $1 == 0
    Goto qtextNewMarkdownPageShow
  ${EndIf}
qtextNewMarkdownPageCheck:
  ClearErrors
  ${NSD_Check} $qtextNewMarkdownCheckbox
qtextNewMarkdownPageShow:
  nsDialogs::Show
  Return
qtextNewMarkdownPageAbort:
  Abort
FunctionEnd
!pragma warning enable 6010
Function QTextNewMarkdownPageLeave
  ${NSD_GetState} $qtextNewMarkdownCheckbox $qtextNewMarkdownOption
FunctionEnd
!macro QTextRemoveOwnedProgIdShellNew
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4

  ClearErrors
  ReadRegStr $1 HKCU "Software\QText\Installer" "ShellNewProgId"
  ${IfNot} ${Errors}
    ClearErrors
    ReadRegDWORD $0 HKCU "Software\QText\Installer" "ShellNewProgIdOwnership"
    ${IfNot} ${Errors}
      ClearErrors
      ReadRegStr $3 HKCU "Software\QText\Installer" "ShellNewProgIdRegistration"
      ${If} ${Errors}
        StrCpy $3 "Software\Classes\$1\ShellNew"
        ClearErrors
      ${ElseIf} $3 == "extension-progid"
        StrCpy $3 "Software\Classes\.md\$1\ShellNew"
      ${Else}
        StrCpy $3 "Software\Classes\$1\ShellNew"
      ${EndIf}
      ${If} $0 == 1
      ${OrIf} $0 == 3
        ClearErrors
        ReadRegStr $2 HKCU "$3" "NullFile"
        ${IfNot} ${Errors}
          ${If} $2 == ""
            DeleteRegValue HKCU "$3" "NullFile"
          ${EndIf}
        ${EndIf}
      ${EndIf}
      ${If} $0 == 2
      ${OrIf} $0 == 3
        ClearErrors
        ReadRegStr $2 HKCU "$3" "ItemName"
        ${IfNot} ${Errors}
          ${If} $2 == "New Markdown file (.md)"
            DeleteRegValue HKCU "$3" "ItemName"
          ${EndIf}
        ${EndIf}
      ${EndIf}
      DeleteRegKey /ifempty HKCU "$3"
    ${EndIf}

    ClearErrors
    ReadRegDWORD $0 HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership"
    ${IfNot} ${Errors}
      ${If} $0 == 1
        ClearErrors
        ReadRegStr $2 HKCU "Software\Classes\$1" ""
        ${IfNot} ${Errors}
          ${If} $2 == "Markdown Document"
            ClearErrors
            ReadRegDWORD $3 HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionWasMissing"
            ${IfNot} ${Errors}
              ${If} $3 == 1
                DeleteRegValue HKCU "Software\Classes\$1" ""
              ${Else}
                ClearErrors
                ReadRegStr $4 HKCU "Software\QText\Installer" "ShellNewProgIdOriginalDescription"
                ${IfNot} ${Errors}
                  WriteRegStr HKCU "Software\Classes\$1" "" $4
                ${EndIf}
              ${EndIf}
            ${EndIf}
          ${EndIf}
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}

  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgIdOwnership"
  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgIdRegistration"
  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership"
  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionWasMissing"
  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgIdOriginalDescription"
  DeleteRegValue HKCU "Software\QText\Installer" "ShellNewProgId"

  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend
!macro customInstall
  ; Add a QText document ProgID for Explorer's Open With list without changing
  ; the user's default .md handler. Windows displays the document-specific icon.
  WriteRegStr HKCU "Software\Classes\QText.Markdown" "" "Markdown Document"
  WriteRegStr HKCU "Software\Classes\QText.Markdown\DefaultIcon" "" "$INSTDIR\resources\qtext-markdown.ico,0"
  WriteRegStr HKCU "Software\Classes\QText.Markdown\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "QText.Markdown" ""
  WriteRegStr HKCU "Software\Classes\.markdown\OpenWithProgids" "QText.Markdown" ""
  ; Right-clicking a folder
  WriteRegStr HKCU "Software\Classes\Directory\shell\QText" "" "Open with QText"
  WriteRegStr HKCU "Software\Classes\Directory\shell\QText" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  WriteRegStr HKCU "Software\Classes\Directory\shell\QText\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  ; Right-clicking the empty background inside a folder
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\QText" "" "Open with QText"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\QText" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\QText\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%V"'
  ; Initialize the choice for both first installs and updates. The custom page
  ; can override this value when it is shown; an explicit 0 remains opt-out.
  ClearErrors
  ReadRegDWORD $qtextNewMarkdownOption HKCU "Software\QText\Installer" "CreateMarkdownContextMenu"
  ${If} ${Errors}
    StrCpy $qtextNewMarkdownOption 1
    ClearErrors
  ${ElseIf} $qtextNewMarkdownOption == 0
    StrCpy $qtextNewMarkdownOption 0
  ${Else}
    ; Older builds stored ownership markers 1, 2, or 3 in this value.
    StrCpy $qtextNewMarkdownOption 1
  ${EndIf}
  ; An update can follow a user changing their default Markdown app. Clean up
  ; only QText-owned values under the old ProgID before registering the current
  ; .md ProgID below.
  !insertmacro QTextRemoveOwnedProgIdShellNew
  ; Migrate the previous installer version's combined choice/ownership marker.
  ClearErrors
  ReadRegDWORD $0 HKCU "Software\QText\Installer" "ShellNewOwnership"
  ${If} ${Errors}
    ClearErrors
    ReadRegDWORD $0 HKCU "Software\QText\Installer" "CreateMarkdownContextMenu"
    ${If} ${Errors}
      StrCpy $0 0
      ClearErrors
    ${ElseIf} $0 != 1
    ${AndIf} $0 != 2
    ${AndIf} $0 != 3
      StrCpy $0 0
    ${EndIf}
    ${If} $0 == 1
    ${OrIf} $0 == 2
    ${OrIf} $0 == 3
      WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewOwnership" $0
    ${EndIf}
  ${EndIf}
  ClearErrors
  ReadRegDWORD $0 HKCU "Software\QText\Installer" "ShellNewOwnership"
  ${If} ${Errors}
    StrCpy $0 0
    ClearErrors
  ${EndIf}
  ${If} $qtextNewMarkdownOption == 1
    WriteRegDWORD HKCU "Software\QText\Installer" "CreateMarkdownContextMenu" 1
    ${If} $0 == 1
      WriteRegStr HKCU "Software\Classes\.md\ShellNew" "NullFile" ""
    ${ElseIf} $0 == 2
      WriteRegStr HKCU "Software\Classes\.md\ShellNew" "NullFile" ""
      WriteRegStr HKCU "Software\Classes\.md\ShellNew" "ItemName" "New Markdown file (.md)"
    ${ElseIf} $0 != 3
      ClearErrors
      ReadRegStr $1 HKCU "Software\Classes\.md\ShellNew" "NullFile"
      ${If} ${Errors}
        WriteRegStr HKCU "Software\Classes\.md\ShellNew" "NullFile" ""
        ClearErrors
        ReadRegStr $1 HKCU "Software\Classes\.md\ShellNew" "ItemName"
        ${If} ${Errors}
          WriteRegStr HKCU "Software\Classes\.md\ShellNew" "ItemName" "New Markdown file (.md)"
          WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewOwnership" 2
        ${Else}
          WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewOwnership" 1
        ${EndIf}
      ${Else}
        ; Another application already owns this ShellNew value. Leave it untouched.
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewOwnership" 3
      ${EndIf}
    ${EndIf}
    ; The native ShellNew handler uses the active ProgID subkey under .md. Keep
    ; the user's default app unchanged and add the template there.
    ClearErrors
    ReadRegStr $1 HKCU "Software\Classes\.md" ""
    ${If} ${Errors}
      ClearErrors
      ReadRegStr $1 HKCR ".md" ""
      ${If} ${Errors}
        StrCpy $1 "QText.Markdown"
        ClearErrors
      ${ElseIf} $1 == ""
        StrCpy $1 "QText.Markdown"
      ${EndIf}
    ${ElseIf} $1 == ""
      ClearErrors
      ReadRegStr $1 HKCR ".md" ""
      ${If} ${Errors}
        StrCpy $1 "QText.Markdown"
        ClearErrors
      ${ElseIf} $1 == ""
        StrCpy $1 "QText.Markdown"
      ${EndIf}
    ${EndIf}
    ; The current ProgID has an empty friendly name on some Windows installs.
    ; Fill only that missing description so Explorer can label the New item,
    ; and remember it for restoration on update or uninstall.
    ClearErrors
    ReadRegDWORD $2 HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership"
    ${If} ${Errors}
      ClearErrors
      ReadRegStr $3 HKCU "Software\Classes\$1" ""
      ${If} ${Errors}
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionWasMissing" 1
        WriteRegStr HKCU "Software\QText\Installer" "ShellNewProgIdOriginalDescription" ""
        WriteRegStr HKCU "Software\Classes\$1" "" "Markdown Document"
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership" 1
        ClearErrors
      ${ElseIf} $3 == ""
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionWasMissing" 0
        WriteRegStr HKCU "Software\QText\Installer" "ShellNewProgIdOriginalDescription" $3
        WriteRegStr HKCU "Software\Classes\$1" "" "Markdown Document"
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership" 1
      ${Else}
        WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdDescriptionOwnership" 0
      ${EndIf}
    ${EndIf}

    StrCpy $2 0
    ClearErrors
    ReadRegStr $3 HKCU "Software\Classes\.md\$1\ShellNew" "NullFile"
    ${If} ${Errors}
      WriteRegStr HKCU "Software\Classes\.md\$1\ShellNew" "NullFile" ""
      IntOp $2 $2 + 1
      ClearErrors
    ${EndIf}
    ClearErrors
    ReadRegStr $3 HKCU "Software\Classes\.md\$1\ShellNew" "ItemName"
    ${If} ${Errors}
      WriteRegExpandStr HKCU "Software\Classes\.md\$1\ShellNew" "ItemName" "New Markdown file (.md)"
      IntOp $2 $2 + 2
      ClearErrors
    ${EndIf}
    WriteRegStr HKCU "Software\QText\Installer" "ShellNewProgId" $1
    WriteRegStr HKCU "Software\QText\Installer" "ShellNewProgIdRegistration" "extension-progid"
    WriteRegDWORD HKCU "Software\QText\Installer" "ShellNewProgIdOwnership" $2
  ${Else}
    WriteRegDWORD HKCU "Software\QText\Installer" "CreateMarkdownContextMenu" 0
    ${If} $0 == 1
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "NullFile"
      DeleteRegKey /ifempty HKCU "Software\Classes\.md\ShellNew"
    ${ElseIf} $0 == 2
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "NullFile"
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "ItemName"
      DeleteRegKey /ifempty HKCU "Software\Classes\.md\ShellNew"
    ${EndIf}
    DeleteRegValue HKCU "Software\QText\Installer" "ShellNewOwnership"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "QText.Markdown"
  DeleteRegValue HKCU "Software\Classes\.markdown\OpenWithProgids" "QText.Markdown"
  DeleteRegKey HKCU "Software\Classes\QText.Markdown"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\QText"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\QText"
  ; Updates invoke the old uninstaller before installing the new version.
  ; Keep our ownership marker and ShellNew values so the new installer can
  ; preserve the user's selection. A real uninstall removes only values QText owns.
  ${ifNot} ${isUpdated}
    ClearErrors
    ReadRegDWORD $0 HKCU "Software\QText\Installer" "ShellNewOwnership"
    ${If} ${Errors}
      ; Support uninstalling directly from a build that used the old combined marker.
      ClearErrors
      ReadRegDWORD $0 HKCU "Software\QText\Installer" "CreateMarkdownContextMenu"
      ${If} ${Errors}
        StrCpy $0 0
        ClearErrors
      ${ElseIf} $0 != 1
      ${AndIf} $0 != 2
        StrCpy $0 0
      ${EndIf}
    ${EndIf}
    ${If} $0 == 1
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "NullFile"
      DeleteRegKey /ifempty HKCU "Software\Classes\.md\ShellNew"
    ${ElseIf} $0 == 2
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "NullFile"
      DeleteRegValue HKCU "Software\Classes\.md\ShellNew" "ItemName"
      DeleteRegKey /ifempty HKCU "Software\Classes\.md\ShellNew"
    ${EndIf}
    !insertmacro QTextRemoveOwnedProgIdShellNew
    DeleteRegValue HKCU "Software\QText\Installer" "ShellNewOwnership"
    DeleteRegValue HKCU "Software\QText\Installer" "CreateMarkdownContextMenu"
    DeleteRegKey /ifempty HKCU "Software\QText\Installer"
  ${endIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
; Each architecture supplies an exact file list generated by afterPack.
; Remove only shipped files, then empty directories (never recursive).
!ifdef APP_64
  !include "${BUILD_RESOURCES_DIR}\qtext-uninstall-x64.nsh"
!endif
!ifdef APP_32
  !include "${BUILD_RESOURCES_DIR}\qtext-uninstall-ia32.nsh"
!endif
!ifdef APP_ARM64
  !include "${BUILD_RESOURCES_DIR}\qtext-uninstall-arm64.nsh"
!endif
!macro hmRemoveShippedFiles
  !ifdef APP_64
    !insertmacro QTextRemovePayload_x64
  !endif
  !ifdef APP_32
    !insertmacro QTextRemovePayload_ia32
  !endif
  !ifdef APP_ARM64
    !insertmacro QTextRemovePayload_arm64
  !endif
!macroend
!macro customRemoveFiles
  ${if} ${isUpdated}
    ; Update / overwrite-install: remove the old payload and keep user files.
    !insertmacro hmRemoveShippedFiles
  ${else}
    ; Real uninstall: remove the payload, then the folder only if it is empty.
    !insertmacro hmRemoveShippedFiles
    RMDir "$INSTDIR"
  ${endif}
!macroend
