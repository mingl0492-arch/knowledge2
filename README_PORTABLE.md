# 知识结构管理器 - 便携版源码包

## 本版新增内容

1. 便携式数据目录：软件运行后会在 EXE 同级目录自动创建 `data/` 文件夹。
2. 数据库：`data/knowledge.db`。
3. 图片：`data/assets/`。
4. 迁移到另一台电脑时，复制整个软件文件夹即可，包括 EXE 和 `data/` 文件夹。
5. 课程区新增“删除课程”按钮。删除课程会同时删除该课程下的章节、知识块、标签和连线。
6. 保留图片本地 assets 保存与显示修复。
7. 保留正式版不弹出黑色控制台窗口设置。

## 重要说明

便携版不要只复制 EXE。正确迁移方式是复制整个文件夹，例如：

```text
知识结构管理器便携版/
├── knowledge-map-portable.exe
└── data/
    ├── knowledge.db
    └── assets/
```

第一次运行时如果还没有 `data/`，软件会自动创建。

## GitHub 网页上传时 .github 目录容易漏传怎么办

本包同时提供了两个 workflow 文件：

```text
.github/workflows/build-windows-exe.yml
GITHUB_ACTIONS_BUILD_WINDOWS_EXE.yml
```

如果你上传后，在 Actions 页面没有看到 `Build Windows EXE`，说明 `.github` 目录没有传上去。解决办法：

1. 在仓库页面点 `Add file`。
2. 点 `Create new file`。
3. 文件名填写：

```text
.github/workflows/build-windows-exe.yml
```

4. 打开本包根目录的：

```text
GITHUB_ACTIONS_BUILD_WINDOWS_EXE.yml
```

5. 复制里面全部内容，粘贴到 GitHub 新文件里。
6. 点 `Commit changes`。
7. 回到 Actions 页面运行 `Build Windows EXE`。

## 构建成功后下载哪个

构建成功后，在 Artifacts 里优先下载：

```text
knowledge-map-portable-direct-exe
```

解压后得到：

```text
knowledge-map-portable.exe
```

把它放在一个固定文件夹运行。运行后同级目录会出现 `data/` 文件夹。以后迁移时复制整个文件夹。


## 本版新增
- 课程区支持删除课程。
- 章节区支持删除章节，删除章节会同步删除该章节下的知识块、标签和连线。
