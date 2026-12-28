@echo off
rem Signs the file in %1 with the code signing certificate whose SHA-1 thumbprint is in
rem HONEYCRISP_SIGN_SHA1. project.nsi runs it on the app, the uninstaller and the installer.
rem Without the variable, as in an everyday build, it does nothing and the files stay unsigned.
rem
rem signtool has to be on the PATH and able to reach the certificate. package.ps1 looks for
rem signtool in the Windows SDK when it isn't. HONEYCRISP_SIGN_TIMESTAMP names another
rem timestamp server than the one below.
if "%HONEYCRISP_SIGN_SHA1%"=="" exit /b 0

set "stamp=%HONEYCRISP_SIGN_TIMESTAMP%"
if "%stamp%"=="" set "stamp=http://time.certum.pl"

rem The timestamp server sometimes fails a request, so try a few times.
for /l %%i in (1,1,3) do (
  signtool sign /sha1 %HONEYCRISP_SIGN_SHA1% /fd SHA256 /tr %stamp% /td SHA256 /d "Honeycrisp" /du https://risadams.github.io/honeycrisp/ %1 && exit /b 0
  echo Signing %1 failed, attempt %%i of 3
  rem Ten seconds. "timeout" would return at once here, where there is no console to wait on.
  ping -n 11 127.0.0.1 >nul
)
exit /b 1
