@echo off
setlocal
cd /d "%~dp0"
set "DEMO_NODE=node.exe"
where node.exe >nul 2>&1
if not errorlevel 1 goto launch
set "DEMO_NODE=%ProgramFiles%\nodejs\node.exe"
if exist "%DEMO_NODE%" goto launch
set "DEMO_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%DEMO_NODE%" goto launch
echo Node.js 20 or later is required. Install it from https://nodejs.org/ and retry.
pause
exit /b 1

:launch
if not defined PORT set "PORT=4173"
echo Open http://localhost:%PORT% in your browser after the server starts.
echo Keep this window open during the demo.
"%DEMO_NODE%" server.mjs
set "DEMO_RESULT=%ERRORLEVEL%"
if not "%DEMO_RESULT%"=="0" pause
exit /b %DEMO_RESULT%
