# 提案

## 为什么

- 反馈 #66、#77、#79：Agent 等批准超时后就停了，或者在等你说"开工""归档"。这时 `tenon status` 仍写"← Agent 进行中"，审查台写"现在不需要你操作"，实际上没人会接着做。

## 改什么

- 判断"Agent 已停下"：状态为 approved 或 ready_to_archive，没有 Agent 在 `tenon wait`（`src/feedback.ts:102` 的 `isWaiting`），且最后一条事件早于 30 分钟（拍板项默认值）。
- 工作节点（`src/status.ts:132` 的 `workNode`）：这两种情况分别改为「等你叫 Agent 开工」「等你叫 Agent 归档」，按轮到人的样式显示。
- status 行尾（`src/status.ts:127` 的 `humanTodo`，`src/cli.ts:371` 输出）：改为"Agent 已停下：回到对话让它开工/归档"。
- 变更页待办（`src/render.ts:144` 的 `todoText`）：给出同样的话；待归档时加上"或在下方点「验收并归档」"。
- `tenon wait` 超时（`src/cli.ts:412`）：多打印一句"已停止等待；请告诉用户：批准后回到对话说一声"。

## 影响

- `status --json` 的 `todo` 字段在这两种情况下不再是 null。

## 不做什么

- 不改实现中（applying、needs_fix）的显示：长时间没动静仍只标"停滞 N 小时"。
- 不改 Agent 的行为，只改给人看的提示。
