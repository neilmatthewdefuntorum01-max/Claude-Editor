@echo off
setlocal
cd /d "%~dp0"
title AI Office

if not exist "backend\main.py" (
  echo Unpack the whole ZIP first: right-click it, choose "Extract All", then open start.bat in the new folder.
  pause
  exit /b 1
)

rem The office's own copy of the official Python, kept in this folder. Nothing is installed in Windows.
set "PY=.python\tools\python.exe"
set "SYS=%SystemRoot%\System32"
set "URL=https://api.nuget.org/v3-flatcontainer/python/3.13.17/python.3.13.17.nupkg"
set "SHA=dce409744b088f94c6e37ba41f8100c384c27e029e843237364c602d30d475e5"

if not exist "%PY%" (
  echo Getting ready for the first time. This takes a few minutes and needs the internet.
  if exist ".python.new" rd /s /q ".python.new"
  md ".python.new" || goto failed
  "%SYS%\curl.exe" -fL# --retry 3 -o ".python.new\python.zip" "%URL%" || goto failed
  "%SYS%\certutil.exe" -hashfile ".python.new\python.zip" SHA256 | "%SYS%\findstr.exe" /i "%SHA%" >nul || (echo The download is damaged. Open start.bat again. & goto failed)
  "%SYS%\tar.exe" -xf ".python.new\python.zip" -C ".python.new" tools || goto failed
  del ".python.new\python.zip"
  if exist ".python" rd /s /q ".python"
  ren ".python.new" ".python" || goto failed
)
fc /b backend\requirements.txt .python\installed.txt >nul 2>nul
if errorlevel 1 (
  echo Getting the office's tools.
  "%PY%" -m pip install --disable-pip-version-check --no-warn-script-location -q -r backend\requirements.txt || goto failed
  copy /y backend\requirements.txt .python\installed.txt >nul
)

if not exist ".env" (
  copy .env.example .env >nul
  echo.
  echo Put your AI key in the file that opens now, save it, close it, and come back here.
  start /wait notepad ".env"
)

"%PY%" -m backend.main
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo AI Office could not start. The message above says why.
pause
exit /b 1
