@echo off
setlocal EnableExtensions

set "SCRIPT_DIR=%~dp0"
set "NODE_BIN="

if not exist "%SCRIPT_DIR%bin\windrise-agy.mjs" (
  echo [ERROR] Missing "%SCRIPT_DIR%bin\windrise-agy.mjs".
  echo Please extract the ENTIRE windrise-agy-suite archive before running start.bat.
  echo.
  pause
  exit /b 1
)

where node >nul 2>&1
if %errorlevel%==0 (
  set "NODE_BIN=node"
) else if exist "%ProgramFiles%\nodejs\node.exe" (
  set "NODE_BIN=%ProgramFiles%\nodejs\node.exe"
) else if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
  set "NODE_BIN=%ProgramFiles(x86)%\nodejs\node.exe"
) else if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
  set "NODE_BIN=%LOCALAPPDATA%\Programs\nodejs\node.exe"
) else if exist "%NVM_SYMLINK%\node.exe" (
  set "NODE_BIN=%NVM_SYMLINK%\node.exe"
) else if exist "%LOCALAPPDATA%\Volta\bin\node.exe" (
  set "NODE_BIN=%LOCALAPPDATA%\Volta\bin\node.exe"
) else if exist "%USERPROFILE%\scoop\shims\node.exe" (
  set "NODE_BIN=%USERPROFILE%\scoop\shims\node.exe"
)

if "%NODE_BIN%"=="" (
  echo Windrise AGY Suite requires Node.js ^>= 20.0.0, but node.exe was not found.
  echo.
  echo Install Node.js LTS using winget:
  echo   winget install OpenJS.NodeJS.LTS
  echo Or download from: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

"%NODE_BIN%" -e "const v = parseInt((process.versions.node || '0').split('.')[0], 10); process.exit(v >= 20 ? 0 : 1);" >nul 2>&1
if errorlevel 1 (
  echo Windrise AGY Suite requires Node.js ^>= 20.0.0.
  for /f "delims=" %%V in ('"%NODE_BIN%" -v 2^>nul') do echo Detected version: %%V
  echo.
  echo Upgrade Node.js LTS using winget:
  echo   winget install OpenJS.NodeJS.LTS
  echo.
  pause
  exit /b 1
)

"%NODE_BIN%" "%SCRIPT_DIR%bin\windrise-agy.mjs" ui %*
if errorlevel 1 (
  set "EXIT_CODE=%errorlevel%"
  echo.
  echo Windrise AGY Suite exited with status %EXIT_CODE%.
  pause
  exit /b %EXIT_CODE%
)

endlocal
