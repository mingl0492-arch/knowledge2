# 知识结构管理器 - Windows 直接运行 EXE 构建脚本 v3
# 修复：避免部分 PowerShell 环境对嵌套 Join-Path 表达式解析失败。

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $ProjectDir

$LogDir = Join-Path -Path $ProjectDir -ChildPath "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$LogPath = Join-Path -Path $LogDir -ChildPath "build.log"

function Write-Step($Text) {
  Write-Host "`n$Text" -ForegroundColor Cyan
}

function Assert-Command($Name, $InstallHint) {
  $cmd = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $cmd) {
    throw "未检测到 $Name。$InstallHint"
  }
  Write-Host "检测到 $Name：$($cmd.Source)" -ForegroundColor DarkGray
}

function Run-Cmd($File, $Arguments) {
  Write-Host "> $File $Arguments" -ForegroundColor DarkGray
  $p = Start-Process -FilePath $File -ArgumentList $Arguments -NoNewWindow -PassThru -Wait
  if ($p.ExitCode -ne 0) {
    throw "命令失败：$File $Arguments，退出码：$($p.ExitCode)"
  }
}

Start-Transcript -Path $LogPath -Append | Out-Null
try {
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host "知识结构管理器 - Windows EXE 构建" -ForegroundColor Green
  Write-Host "项目目录：$ProjectDir" -ForegroundColor Green
  Write-Host "日志文件：$LogPath" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green

  $PackageJson = Join-Path -Path $ProjectDir -ChildPath "package.json"
  $TauriConfig = Join-Path -Path $ProjectDir -ChildPath "src-tauri\tauri.conf.json"

  if (-not (Test-Path -LiteralPath $PackageJson)) {
    throw "当前目录没有 package.json。请确认你已经完整解压 zip，并在解压后的项目根目录运行 build-exe-direct.bat。"
  }

  if (-not (Test-Path -LiteralPath $TauriConfig)) {
    throw "当前目录缺少 src-tauri\tauri.conf.json。请重新解压完整项目包。"
  }

  Write-Step "[1/7] 检查 Node.js"
  Assert-Command "node" "请先安装 Node.js LTS，然后重新打开本脚本。"
  node -v

  Write-Step "[2/7] 检查 npm"
  Assert-Command "npm" "Node.js 安装异常：未检测到 npm。请重新安装 Node.js LTS。"
  npm -v

  Write-Step "[3/7] 检查 Rust/Cargo"
  Assert-Command "cargo" "请先安装 Rust。安装完成后请重启电脑或重新打开命令窗口。"
  cargo --version

  Write-Step "[4/7] 检查 Rust MSVC 工具链"
  $rustup = Get-Command rustup -ErrorAction SilentlyContinue
  if ($rustup) {
    rustup show
  } else {
    Write-Host "提示：未检测到 rustup，但检测到了 cargo。若后续 C++ 链接失败，请安装 rustup 并使用 stable-msvc。" -ForegroundColor Yellow
  }

  Write-Step "[5/7] 安装前端依赖 npm install"
  Run-Cmd "npm" "install"

  Write-Step "[6/7] 构建 Tauri 桌面程序"
  Run-Cmd "npm" "run tauri:build"

  Write-Step "[7/7] 整理直接运行 EXE"
  $releaseDir = Join-Path -Path $ProjectDir -ChildPath "release"
  New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null

  $targetDir = Join-Path -Path $ProjectDir -ChildPath "src-tauri\target\release"
  if (-not (Test-Path -LiteralPath $targetDir)) {
    throw "没有找到构建目录：$targetDir"
  }

  $exeFiles = Get-ChildItem -Path $targetDir -Filter "*.exe" -File | Where-Object { $_.Name -notmatch "setup|installer|bundle" }
  if (-not $exeFiles) {
    throw "没有在 src-tauri\target\release 找到直接运行的 .exe 文件。请查看上方构建日志。"
  }

  $targetExe = Join-Path -Path $releaseDir -ChildPath "知识结构管理器.exe"
  Copy-Item -LiteralPath $exeFiles[0].FullName -Destination $targetExe -Force

  Write-Host "`n构建完成！" -ForegroundColor Green
  Write-Host "直接运行版位置：$targetExe" -ForegroundColor Green
  Write-Host "你可以双击 release\知识结构管理器.exe 启动应用。" -ForegroundColor Green
}
catch {
  Write-Host "`n构建失败：" -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
  Write-Host "`n常见原因：" -ForegroundColor Yellow
  Write-Host "1. 没有先把 zip 完整解压，而是在压缩包里直接双击了 .bat。"
  Write-Host "2. 没有安装 Node.js LTS。"
  Write-Host "3. 没有安装 Rust/Cargo，或安装后没有重启命令窗口。"
  Write-Host "4. 没有安装 Microsoft C++ Build Tools 的 Desktop development with C++。"
  Write-Host "5. npm install 网络下载失败。"
  Write-Host "`n请把 logs\build.log 或截图发给我，我可以继续帮你定位。" -ForegroundColor Yellow
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
