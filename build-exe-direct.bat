@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title 知识结构管理器 EXE 构建器 v3

if not exist "logs" mkdir "logs"
set "LOG=%cd%\logs\build.log"

echo ============================================================
echo 知识结构管理器 - Windows 直接运行 EXE 构建器 v3
echo ============================================================
echo.
echo 当前目录：%cd%
echo 日志文件：%LOG%
echo.
echo 注意：请先把 zip 压缩包完整解压，再双击运行本文件。
echo 如果你是在压缩包窗口里直接双击，构建会失败。
echo.
pause

echo. > "%LOG%"
echo [开始] %date% %time% >> "%LOG%"
echo 当前目录：%cd% >> "%LOG%"

if not exist "package.json" (
  call :log "ERROR: 当前目录没有 package.json。请确认已经完整解压 zip。"
  goto fail
)

if not exist "src-tauri\tauri.conf.json" (
  call :log "ERROR: 当前目录缺少 src-tauri\tauri.conf.json。请重新解压完整项目包。"
  goto fail
)

echo.
echo [1/6] 检查 Node.js
where node >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: 未检测到 Node.js，请先安装 Node.js LTS。"
  goto fail
)
node -v
node -v >> "%LOG%" 2>&1

echo.
echo [2/6] 检查 npm
where npm >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: 未检测到 npm，请重新安装 Node.js LTS。"
  goto fail
)
npm -v
npm -v >> "%LOG%" 2>&1

echo.
echo [3/6] 检查 Rust/Cargo
where cargo >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: 未检测到 Rust/Cargo，请先安装 Rust，安装后重启电脑。"
  goto fail
)
cargo --version
cargo --version >> "%LOG%" 2>&1

echo.
echo [4/6] 安装前端依赖 npm install
echo ^> npm install >> "%LOG%"
call npm install >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: npm install 失败，请查看 logs\build.log。"
  goto fail
)

echo.
echo [5/6] 构建 Tauri 桌面程序
echo ^> npm run tauri:build >> "%LOG%"
call npm run tauri:build >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: npm run tauri:build 失败，请查看 logs\build.log。"
  goto fail
)

echo.
echo [6/6] 整理直接运行 EXE
if not exist "release" mkdir "release"
set "FOUND_EXE="
for %%F in ("%cd%\src-tauri\target\release\*.exe") do (
  echo %%~nxF | findstr /i "setup installer bundle" >nul
  if errorlevel 1 (
    if not defined FOUND_EXE set "FOUND_EXE=%%~fF"
  )
)

if not defined FOUND_EXE (
  call :log "ERROR: 没有在 src-tauri\target\release 找到直接运行的 .exe 文件。"
  goto fail
)

copy /y "!FOUND_EXE!" "%cd%\release\知识结构管理器.exe" >> "%LOG%" 2>&1
if errorlevel 1 (
  call :log "ERROR: 复制 EXE 失败。"
  goto fail
)

echo.
echo ============================================================
echo 构建完成！
echo 直接运行版位置：%cd%\release\知识结构管理器.exe
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo ============================================================
echo 构建失败。请把这个窗口截图，或把 logs\build.log 发给我。
echo ============================================================
echo.
pause
exit /b 1

:log
set "LINE=%~1"
echo %LINE%
echo %LINE% >> "%LOG%"
exit /b 0
