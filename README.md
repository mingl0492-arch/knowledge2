# 知识结构管理器 - 桌面正式版 MVP

这是一个基于 Tauri v2 + React + TypeScript + SQLite 的桌面端知识结构管理软件源码包。

## 已实现功能

- 当前课程面板
- 新建课程
- 新建章节
- 双击课程名 / 章节名重命名
- 每个章节独立知识结构图
- 新建知识块
- 知识块自由拖动
- 鼠标滚轮缩放结构图
- 左键拖动画布
- 每个结构图仅一个主知识块
- 主知识块皇冠标识
- 设置选中知识块为起点
- 自由连线
- 已有连线再次连接会删除连线
- 右侧学习面板统计：课程数量、章节数量、学习天数
- 统计数字红色显示
- 编辑 / 修改标签
- 自定义标签
- 开始学习进入知识块富文本编辑页面
- 富文本编辑：加粗、斜体、下划线、列表、标题、引用、插入图片、粘贴图片、保存文本
- SQLite 本地持久化保存

## 数据保存位置

Tauri SQL 插件中 `sqlite:knowledge.db` 的路径相对于应用配置目录保存。

常见位置大致如下，实际以系统和打包配置为准：

- Windows: `%APPDATA%/com.ming.knowledge-map/knowledge.db`
- macOS: `~/Library/Application Support/com.ming.knowledge-map/knowledge.db`
- Linux: `~/.config/com.ming.knowledge-map/knowledge.db`

## 开发环境

需要安装：

- Node.js
- Rust
- 系统对应的 Tauri 依赖

## 运行

```bash
npm install
npm run tauri:dev
```

## 打包

```bash
npm run tauri:build
```

## 数据库表

- `courses`：课程
- `chapters`：章节
- `knowledge_blocks`：知识块
- `block_tags`：知识块标签
- `edges`：知识块连线
- `app_meta`：应用元数据，例如首次创建日期

## 下一步建议

这个 MVP 已经把核心数据从浏览器 `localStorage` 迁移到了 SQLite，适合继续功能落地。下一步建议开发：

1. 图片独立保存到 `assets/` 文件夹，数据库只存路径。
2. 自动备份数据库，保留最近 30 天。
3. 导出 / 导入完整知识库。
4. 大图性能优化，例如只渲染当前视口节点。
5. 搜索功能以后可重新设计为独立弹窗，不放顶部。


## 本版新增
- 课程区支持删除课程。
- 章节区支持删除章节，删除章节会同步删除该章节下的知识块、标签和连线。
