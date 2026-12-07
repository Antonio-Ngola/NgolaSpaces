@echo off
setlocal
cd /d "%~dp0.."
node "%~dp0install-dependencies.js"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo.
  echo A instalacao falhou. Le a mensagem acima e tenta novamente.
  pause
)
exit /b %RESULT%
