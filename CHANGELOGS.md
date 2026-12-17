# Changelog

All notable changes to **NoxFalcon Console** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [v2026.12.17] - 2026-12-17

### Added

- **流水线编辑与运行详情**：
  - 新增流水线列表页与基于 CodeMirror 6 的 Groovy DSL 编辑器（语法高亮、自动补全、内联校验错误提示与保存按钮状态反馈）。
  - 概览页只读展示名称、描述与触发方式（`手动触发` / `定时触发 (cron)`）。
  - 接入 Jenkins 风格「全宽构建列表 ↔ 全宽构建详情」运行面板（[PipelineRunsPanel.vue](src/components/pipeline/PipelineRunsPanel.vue)），支持上下一次构建切换、1:1 比例阶段视图（`PipelineStageGraph`）、可折叠步骤与深色终端控制台输出（`stdout` / `stderr` / `exitCode`）、运行中自动展开实时日志轮询以及「取消运行」。
- **全局概览与设备管理**：
  - 概览页接入在线设备、流水线总数、近期成功与失败/运行中 KPI 卡片、失败告警横幅与全局最近运行动态（支持全部 / 仅失败 / 运行中筛选，点击直达对应构建详情）。
  - 丰富设备列表搜索筛选，设备详情页支持内联重命名、公钥一键复制与最近设备任务卡片。

### Changed

- 将 `package.json` 版本号同步为 `2026.12.17`。
- 适配 Vite `base` 与 Vue Router `createWebHistory(import.meta.env.BASE_URL)`，支持根路径本地开发与子路径静态站点部署。

### CI & Build

- 新增 GitHub Pages 自动类型检查、构建与部署工作流（[pages.yml](.github/workflows/pages.yml)）。

### Documentation

- 补充 [README.md](README.md)，说明技术栈、核心页面能力与开发构建命令。

[v2026.12.17]: https://github.com/NoxFalcon/console/commits/v2026.12.17
