@echo off
cd /d "%~dp0"
where node >/dev/null 2>nul
if errorlevel 1 (
  echo Node.js not found. Please install Node.js 22.13 or newer.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
echo Installing packages...
call npm install
if errorlevel 1 (
  echo npm install failed.
  pause
  exit /b 1
)
echo.
echo Done. Start MySQL in XAMPP, then run start.bat
pause
