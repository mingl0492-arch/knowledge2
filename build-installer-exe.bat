@echo off
setlocal
chcp 65001 >nul

echo 构建 Windows 安装版 EXE/NSIS 安装包...
call npm install || exit /b 1
call npm run tauri:build || exit /b 1

echo.
echo 安装包通常位于：src-tauri\target\release\bundle\nsis\
echo 直接运行程序通常位于：src-tauri\target\release\*.exe
pause
