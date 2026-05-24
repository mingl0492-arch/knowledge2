# Knowledge Map Portable Clean Package v2

This package is designed for GitHub Actions cloud build and portable local data.

Important changes:
- No `package-lock.json`, to avoid polluted/internal npm registry URLs.
- GitHub Actions uses Node.js 20 and `https://registry.npmjs.org/` with retry logic.
- Portable data lives next to the executable in `data/knowledge.db` and `data/assets/`.
- Course deletion is included.
- A visible backup workflow file is provided as `GITHUB_ACTIONS_BUILD_WINDOWS_EXE.yml`.

If `.github` is not uploaded through the GitHub web UI, create this file manually:
`.github/workflows/build-windows-exe.yml`, then copy the contents from `GITHUB_ACTIONS_BUILD_WINDOWS_EXE.yml`.


## 本版新增
- 课程区支持删除课程。
- 章节区支持删除章节，删除章节会同步删除该章节下的知识块、标签和连线。
