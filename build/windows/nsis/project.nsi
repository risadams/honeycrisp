Unicode true

####
## The Honeycrisp installer. package.ps1 builds it, by way of "wails3 package", which passes:
##   ARG_WAILS_AMD64_BINARY  the exe to pack
##   WAILS_INSTALL_SCOPE     "user" (the default) or "machine"
##   OUT_DIR                 the folder the installer is written to
## To run makensis by hand, from this folder:
## > makensis -DARG_WAILS_AMD64_BINARY=..\..\..\bin\honeycrisp.exe project.nsi
##
## Template replacements don't work in this file. A name that isn't defined here is filled in by
## "wails_tools.nsh", which Wails writes from build/config.yml; one defined here is left alone.
####
## The following information is taken from the wails_tools.nsh file, but they can be overwritten here.
####
## !define INFO_PROJECTNAME    "my-project" # Default "honeycrisp"
## !define INFO_COMPANYNAME    "My Company" # Default "Honeycrisp"
## !define INFO_PRODUCTNAME    "My Product Name" # Default "Honeycrisp"
## !define INFO_PRODUCTVERSION "1.0.0"     # Default "0.1.0"
## !define INFO_COPYRIGHT      "(c) Now, My Company" # Default "(c) 2026 Honeycrisp contributors"
###
## !define PRODUCT_EXECUTABLE  "Application.exe"      # Default "${INFO_PROJECTNAME}.exe"
## !define UNINST_KEY_NAME     "UninstKeyInRegistry"  # Default "${INFO_COMPANYNAME}${INFO_PRODUCTNAME}"
####
# The uninstall key has a fixed name, so it never depends on the company or product name.
# Apps & features lists Honeycrisp under it, and an upgrade finds the last install by it.
!define UNINST_KEY_NAME "Honeycrisp"

# Honeycrisp installs for the person running the installer, with no administrator prompt.
# Everything it keeps belongs to one account anyway: the settings, the Apple Music sign-in and
# the Start with Windows entry.
!ifndef WAILS_INSTALL_SCOPE
    !define WAILS_INSTALL_SCOPE "user"
!endif

# Where the installer is written.
!ifndef OUT_DIR
    !define OUT_DIR "..\..\..\bin"
!endif

# What the app keeps outside its own folder (see appDirs in main.go and Autostart in Wails).
!define DATA_FOLDER "Honeycrisp"    # under %LOCALAPPDATA% and %APPDATA%
!define RUN_KEY     "Software\Microsoft\Windows\CurrentVersion\Run"
!define RUN_VALUE   "honeycrisp"    # the Start with Windows entry

!define DOCS_URL "https://risadams.github.io/honeycrisp/"

####
## Include the wails tools
####
!include "wails_tools.nsh"
!include "StrFunc.nsh"
${UnStrStr} # makes the uninstaller's "find one string in another" available

# The version information for this two must consist of 4 parts
VIProductVersion "${INFO_PRODUCTVERSION}.0"
VIFileVersion    "${INFO_PRODUCTVERSION}.0"

VIAddVersionKey "CompanyName"     "${INFO_COMPANYNAME}"
VIAddVersionKey "FileDescription" "${INFO_PRODUCTNAME} Installer"
VIAddVersionKey "ProductVersion"  "${INFO_PRODUCTVERSION}"
VIAddVersionKey "FileVersion"     "${INFO_PRODUCTVERSION}"
VIAddVersionKey "LegalCopyright"  "${INFO_COPYRIGHT}"
VIAddVersionKey "ProductName"     "${INFO_PRODUCTNAME}"

# Enable HiDPI support. https://nsis.sourceforge.io/Reference/ManifestDPIAware
ManifestDPIAware true

!include "MUI.nsh"

!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
# The picture down the left of the first and last pages: the mark on paper, 164x314.
# branding/icons.mjs draws it ("wails3 task icons").
!define MUI_WELCOMEFINISHPAGE_BITMAP "sidebar.bmp"
!define MUI_FINISHPAGE_NOAUTOCLOSE # Wait on the INSTFILES page so the user can take a look into the details of the installation steps
!define MUI_ABORTWARNING # This will warn the user if they exit from the installer.
# What the first and last pages say, in place of the stock text about closing other
# applications and updating system files, which this installer has no use for.
#
# A line break in these two is \r\n, not $\r$\n as everywhere else. MUI.nsh is Modern UI 1,
# which hands these pages their text through an INI file, and a real line break would end
# the text there.
!define MUI_FINISHPAGE_TEXT_LARGE
!define MUI_FINISHPAGE_TEXT "${INFO_PRODUCTNAME} is installed. While it's running it sits on the taskbar, by the clock. Click it there to sign in to Apple Music.\r\n\r\nClick Finish to close Setup."
# The last page offers to start the app. Only for a per-user install: a per-machine one runs
# as an administrator, and Honeycrisp started from it would too.
!if "${WAILS_INSTALL_SCOPE}" == "user"
    !define MUI_WELCOMEPAGE_TEXT "${INFO_PRODUCTNAME} puts Apple Music on your taskbar.\r\n\r\nSetup installs it for your account only, so Windows won't ask for an administrator. If ${INFO_PRODUCTNAME} is running, Setup asks it to quit first.\r\n\r\nClick Next to continue."
    !define MUI_FINISHPAGE_RUN "$INSTDIR\${PRODUCT_EXECUTABLE}"
    !define MUI_FINISHPAGE_RUN_TEXT "Start ${INFO_PRODUCTNAME}"
!endif

!insertmacro MUI_PAGE_WELCOME # Welcome to the installer page.
# !insertmacro MUI_PAGE_LICENSE "resources\eula.txt" # Adds a EULA page to the installer
!insertmacro MUI_PAGE_DIRECTORY # In which folder install page.
!insertmacro MUI_PAGE_INSTFILES # Installing page.
!insertmacro MUI_PAGE_FINISH # Finished installation page.

!insertmacro MUI_UNPAGE_INSTFILES # Uninstalling page

!insertmacro MUI_LANGUAGE "English" # Set the Language of the installer

# Sign the app before it's packed, then the uninstaller and the installer once they're written.
# sign.cmd does nothing unless HONEYCRISP_SIGN_SHA1 is set. It is named by its full path: a
# Windows set up not to run programs from the current folder would not find it otherwise.
!ifdef ARG_WAILS_AMD64_BINARY
    !system '"${__FILEDIR__}\sign.cmd" "${ARG_WAILS_AMD64_BINARY}"' = 0
!endif
!uninstfinalize '"${__FILEDIR__}\sign.cmd" "%1"' = 0
!finalize '"${__FILEDIR__}\sign.cmd" "%1"' = 0

Name "${INFO_PRODUCTNAME}"
BrandingText "${INFO_PRODUCTNAME} ${INFO_PRODUCTVERSION}"
OutFile "${OUT_DIR}\${INFO_PROJECTNAME}-${ARCH}-installer.exe" # Name of the installer's file.
!if "${WAILS_INSTALL_SCOPE}" == "user"
    InstallDir "$LOCALAPPDATA\Programs\${INFO_PRODUCTNAME}"
    # An upgrade goes where the last install went.
    InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
!else
    InstallDir "$PROGRAMFILES64\${INFO_COMPANYNAME}\${INFO_PRODUCTNAME}"
!endif
ShowInstDetails show # This will always show the installation details.

Function .onInit
   !insertmacro wails.checkArchitecture
FunctionEnd

# Asks a Honeycrisp that is running from $INSTDIR to quit, and waits up to ten seconds for it
# to let go of its file, which is about to be replaced or deleted.
#
# The test is whether the file can be opened for writing, which Windows refuses while the
# program is running. So a copy running from somewhere else, a build from source say, is not
# asked: it holds no file here. (Asking would stop it all the same. Only one Honeycrisp runs
# at a time, and "--quit" reaches whichever one that is.)
!macro honeycrisp.quitIfRunning
    Push $0
    Push $1
    StrCpy $0 0
    ${Do}
        ${IfNot} ${FileExists} "$INSTDIR\${PRODUCT_EXECUTABLE}"
            ${ExitDo}
        ${EndIf}
        ClearErrors
        FileOpen $1 "$INSTDIR\${PRODUCT_EXECUTABLE}" a
        ${IfNot} ${Errors}
            FileClose $1
            ${ExitDo}
        ${EndIf}
        ${If} $0 == 0
            DetailPrint "Asking ${INFO_PRODUCTNAME} to quit"
            Exec '"$INSTDIR\${PRODUCT_EXECUTABLE}" --quit'
        ${EndIf}
        IntOp $0 $0 + 1
        ${If} $0 > 40
            ${ExitDo}
        ${EndIf}
        Sleep 250
    ${Loop}
    ClearErrors
    Pop $1
    Pop $0
!macroend

Section
    !insertmacro wails.setShellContext

    !insertmacro wails.webview2runtime

    SetOutPath $INSTDIR

    !insertmacro honeycrisp.quitIfRunning

    ClearErrors
    !insertmacro wails.files
    # The error flag is set when the app couldn't be written and that was ignored, which would
    # leave the copy from before under the new version's name.
    ${If} ${Errors}
        Abort "${INFO_PRODUCTNAME} couldn't be replaced. Quit it from the apple by the clock and run this installer again."
    ${EndIf}

    # No desktop shortcut: Honeycrisp lives on the taskbar and by the clock.
    CreateShortcut "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"

    !insertmacro wails.associateFiles
    !insertmacro wails.associateCustomProtocols

    !insertmacro wails.writeUninstaller
    # SHCTX is the current user's registry or the machine's, to match the install.
    WriteRegStr SHCTX "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr SHCTX "${UNINST_KEY}" "URLInfoAbout" "${DOCS_URL}"
    WriteRegDWORD SHCTX "${UNINST_KEY}" "NoModify" 1
    WriteRegDWORD SHCTX "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "uninstall"
    !insertmacro wails.setShellContext

    !insertmacro honeycrisp.quitIfRunning

    # Only the files the installer put there, then the folder if that leaves it empty. Never
    # "RMDir /r $INSTDIR": the folder is whichever one was chosen at install.
    Delete "$INSTDIR\${PRODUCT_EXECUTABLE}"
    Delete "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk"

    !insertmacro wails.unassociateFiles
    !insertmacro wails.unassociateCustomProtocols

    !insertmacro wails.deleteUninstaller
    RMDir "$INSTDIR"

    # What follows belongs to the account, whichever kind of install this was.
    SetShellVarContext current

    # The Start with Windows entry goes, if this copy is the one it starts. Another copy's
    # entry (a build from source can make one too) stays.
    ReadRegStr $0 HKCU "${RUN_KEY}" "${RUN_VALUE}"
    ${UnStrStr} $1 "$0" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    ${If} $1 != ""
        DeleteRegValue HKCU "${RUN_KEY}" "${RUN_VALUE}"
    ${EndIf}

    # The settings and the sign-in stay unless asked: an uninstall is often half of a
    # reinstall. A silent uninstall keeps them.
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also remove your ${INFO_PRODUCTNAME} settings and your Apple Music sign-in from this computer?$\r$\n$\r$\nChoose No if you plan to install ${INFO_PRODUCTNAME} again." /SD IDNO IDNO keepData
        ${If} $LOCALAPPDATA != ""
            RMDir /r "$LOCALAPPDATA\${DATA_FOLDER}"
        ${EndIf}
        ${If} $APPDATA != ""
            RMDir /r "$APPDATA\${DATA_FOLDER}"
        ${EndIf}
    keepData:
SectionEnd
