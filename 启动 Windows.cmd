@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "KANSHAN_ROOT=%CD%"
set "PYTHONUTF8=1"
"%KANSHAN_ROOT%\runtime\windows-x64\python.exe" "%KANSHAN_ROOT%\run.py" %*
set "KS_EXIT=%ERRORLEVEL%"
if not "%KS_EXIT%"=="0" pause
popd
exit /b %KS_EXIT%
