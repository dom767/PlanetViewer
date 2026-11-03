@echo off
rem Start this app's dev server (AgentController standards/guidelines/start-scripts.md).
rem Uses %PORT% if set (agents), otherwise the app's reserved default from ports.md.
setlocal
cd /d "%~dp0"

rem Change this to the app's reserved default port.
if not defined PORT set PORT=8080

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed to run the dev server. Install the LTS version from https://nodejs.org and try again.
  if not defined AC_NO_PAUSE pause
  exit /b 1
)

echo Serving %CD% on http://127.0.0.1:%PORT%/
echo Close this window or press Ctrl+C to stop.
call npx --yes serve -l %PORT% .
