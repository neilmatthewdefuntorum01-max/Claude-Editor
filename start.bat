@echo off
setlocal
cd /d "%~dp0"
title AI Office

where py >nul 2>nul && (set "PY=py -3") || (set "PY=python")
%PY% -c "import sys; sys.exit(sys.version_info < (3, 11))" 2>nul
if errorlevel 1 (
  echo AI Office needs Python 3.11 or newer.
  echo Get it from https://www.python.org/downloads/ and tick "Add python.exe to PATH", then run this file again.
  pause
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  echo Getting ready for the first time. This takes a few minutes.
  %PY% -m venv .venv || goto failed
)
fc /b backend\requirements.txt .venv\installed.txt >nul 2>nul
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r backend\requirements.txt || goto failed
  copy /y backend\requirements.txt .venv\installed.txt >nul
)

if not exist ".env" (
  copy .env.example .env >nul
  echo.
  echo Put your AI key in the file that opens now, save it, close it, and come back here.
  start /wait notepad ".env"
)

".venv\Scripts\python.exe" -m backend.main
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo AI Office could not start. The message above says why.
pause
exit /b 1
