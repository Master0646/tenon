# 提案

## 为什么

- 审查页信息散在顶栏、左目录、正文和右侧面板，要来回滚
- 首页一眼看不出该做什么；批注和批准的入口不明显
- 审查台已经按「校样付印」改版（代码在工作区，未提交），review-workbench 规范还写着旧布局

## 改什么

- 变更页：校样纸加页边栏，批准签章在页边栏底部（`src/review-style.ts#workbenchStyle`，`src/review.ts#actionBar`）
- 窄窗口：排成一列，待拍板收成一行，批准栏吸底（`src/review-style.ts#workbenchStyle` 的 `@media(max-width:1099px)`，`src/review.ts#LAYOUT_SCRIPT`）
- 批注：选中即写，跨面板可选，悬停卡片标出原文与引线（`src/review.ts#FEEDBACK_SCRIPT`）
- 页内导航吸在顶栏下（`src/review.ts#LAYOUT_SCRIPT`）
- 首页、已归档页、离线页改版；时间按本机时区（`src/review.ts#index`，`src/review-style.ts#offlineBar`，`src/render.ts#when`）
- 规范：改写 5 条，删除「操作栏固定在顶部」，新增「批准区一直可见」

## 影响

- 批准、批注发送、归档的接口与数据不变，只改页面
- 使用手册与 README 已按新布局改写

## 不做什么

- 不改批准哈希、批注存储与 `tenon wait` 的行为
- 不改规范里与本次改版无关的旧场景（如「待你确认 2 条」）
