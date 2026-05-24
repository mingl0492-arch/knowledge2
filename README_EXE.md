# 知识结构管理器：Windows EXE 构建说明（修正版）

## 先说明为什么会“闪一下就没反应”

通常是批处理脚本遇到错误后窗口关闭，或者你在 zip 压缩包窗口里直接双击了 `.bat`。

请务必先：

1. 右键 zip 压缩包。
2. 选择“全部解压缩”。
3. 进入解压后的文件夹。
4. 再双击 `build-exe-direct.bat`。

新版脚本不会直接闪退，会在窗口里显示错误，并把日志保存到：

```text
logs/build.log
```

## 一键构建

双击：

```text
build-exe-direct.bat
```

构建成功后，会生成：

```text
release/知识结构管理器.exe
```

这个就是双击直接运行版。

## 先诊断环境

如果构建失败，可以先双击：

```text
diagnose-env.bat
```

然后把窗口截图发给我。

## Windows 上需要的环境

构建 Tauri 桌面程序需要：

1. Node.js LTS
2. Rust / Cargo
3. Microsoft C++ Build Tools，并勾选 Desktop development with C++
4. Windows 10/11 通常已带 WebView2；较旧系统需要安装 WebView2 Runtime

安装 Rust 或 C++ Build Tools 后，建议重启电脑，再运行构建脚本。

## 常见错误

### 1. 未检测到 Node.js

安装 Node.js LTS 后重新运行。

### 2. 未检测到 Cargo

安装 Rust 后重启命令窗口或重启电脑。

### 3. link.exe / cl.exe / MSVC 相关错误

安装 Microsoft C++ Build Tools，工作负载选择 Desktop development with C++。

### 4. npm install 失败

通常是网络问题，可以换网络后重试。

### 5. 不是内部或外部命令

说明对应环境变量没有生效，重启电脑后再试。
