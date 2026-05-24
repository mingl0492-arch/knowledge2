@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 知识结构管理器 环境诊断

echo ============================================================
echo 知识结构管理器 - 构建环境诊断
echo ============================================================
echo.
echo 当前目录：%cd%
echo.

echo [检查] package.json
if exist package.json (echo OK: 找到 package.json) else (echo ERROR: 未找到 package.json，请先完整解压 zip)

echo.
echo [检查] Node.js
where node
if errorlevel 1 (echo ERROR: 未安装 Node.js) else node -v

echo.
echo [检查] npm
where npm
if errorlevel 1 (echo ERROR: 未安装 npm) else npm -v

echo.
echo [检查] Cargo / Rust
where cargo
if errorlevel 1 (echo ERROR: 未安装 Rust/Cargo) else cargo --version

echo.
echo [检查] rustup
where rustup
if errorlevel 1 (echo WARNING: 未检测到 rustup) else rustup show

echo.
echo 诊断结束。请把本窗口截图发给我，或者再运行 build-exe-direct.bat。
echo.
pause
