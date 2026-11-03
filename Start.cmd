@echo off
cd /d "%~dp0"
call StartServer.cmd %*
exit /b %errorlevel%
