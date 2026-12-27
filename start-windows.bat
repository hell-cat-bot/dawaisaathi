@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  call npm.cmd --prefix frontend install
  if errorlevel 1 exit /b 1
)
if not exist "frontend\dist\index.html" (
  echo Building frontend bundle first...
  call npm.cmd run build
  if errorlevel 1 exit /b 1
)
echo Starting DawaiSaathi on http://localhost:3000 ...
node server/index.js
