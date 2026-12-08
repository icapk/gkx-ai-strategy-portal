# 门户后台管理系统

基于 Figma Make 原型复刻的响应式后台管理前端，包含活动、审批、组织权限、菜单、资源与报告等模块。

## 本地运行

```bash
pnpm install
pnpm dev
```

生产构建：

```bash
pnpm build
pnpm preview
```

## 门户集成发布

本项目作为 `gkx-ai-strategy-portal` 的“后台管理一”维护，生产构建输出到 `dist/`，由门户仓库的 GitHub Pages 一并发布：

```bash
pnpm build
```

页面使用相对资源路径，可从门户首页内嵌打开。公告管理与门户首页共用 `gkx-portal-announcements-v1` 本地存储键；当前静态原型的数据仅在同一浏览器内共享。

消息待办码管理使用 `gkx-portal-admin:message-codes:v1` 本地存储键保存列表数据，仅保存脱敏后的 Code 和 Secret；明文只在生成或重新生成的弹窗中出现，关闭后不可再次查看。

## 主要交互

- 左侧导航展开、收起与多模块切换
- 顶部全局搜索、消息通知与用户菜单
- 活动新增/编辑/查看/删除弹窗
- 首页公告新建、预览、草稿、立即/定时发布与下线
- 审核管理中的评论审核与门户前台共享本地评论数据。可查看三种 AI 初审结果及其依据、人工处置记录。评论审核页入口为 `dist/index.html?page=audit-content`，附加 `commentId` 参数可定位具体评论。顶部“消息中心”支持审核提醒的阅读与处理，也可用 `?page=audit-content&panel=messages` 直接打开。
- 消息待办码管理（仅系统管理员）：新增时系统名称必填，系统随机生成 Code 和 Secret；列表始终脱敏显示，仅在生成或重新生成的弹窗中明文展示并可复制，关闭后不可再次查看。支持按系统名称搜索、编辑系统名称、重新生成和删除。入口为 `dist/index.html?page=message-code-management`。
- 内容与表单审批详情、通过与驳回
- 用户、角色、权限配置弹窗
- 资源上传弹窗与网格视图
- 响应式移动端侧栏
