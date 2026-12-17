# NoxFalcon Console

**NoxFalcon Console** 是 NoxFalcon 平台的 Web 管理控制台，提供系统概览、流水线编排与构建日志查看、设备接入管理与账户设置界面。

## 技术栈

- **框架与构建**：Vue `3`（`<script setup>` + TypeScript）、Vite、Vue Router、vue-i18n（中 / 英双语）
- **流水线编辑与可视化**：CodeMirror 6（Groovy DSL 语法高亮、自动补全与内联校验提示）、Vue Flow（`PipelineStageGraph` 阶段视图）

## 核心功能

- **概览（Overview）**：展示在线设备数、流水线总数、近期成功/失败统计、失败告警横幅与全局最近运行动态（支持状态筛选并一键直达构建详情）。
- **流水线（Pipelines）**：
  - 支持 Groovy DSL 编辑、自动补全、内联错误展示与保存态按钮反馈；
  - 概览页只读展示名称、描述与触发方式（`手动触发` / `定时触发 (cron)`）；
  - 运行记录支持「全宽构建列表 ↔ 全宽构建详情」切换，包含构建摘要、1:1 阶段视图、可折叠步骤与实时控制台输出（`stdout` / `stderr` / `exitCode`）以及运行中「取消运行」。
- **设备（Devices）**：生成一次性设备注册码、查看在线设备列表、系统心跳信息与最近下发任务历史。
- **设置（Settings）**：支持修改当前管理员登录凭据。

## 快速开始

```powershell
npm install
npm run dev -- --port 5173
```

类型检查与生产构建：

```powershell
npx vue-tsc --noEmit
npm run build
```
