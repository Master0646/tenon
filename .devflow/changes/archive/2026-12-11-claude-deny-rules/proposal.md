# 提案

## 为什么

- 体验反馈 #69：新项目 init 后启动 claude，先打出 4 条 "Write(...) is not matched by file permission checks — only Edit(path) rules are" 警告；全新项目没有 `.devflow/`，也写了 `.devflow` 的规则。

## 改什么

- 禁止规则去掉 `Write(...)`，只留 `Edit(...)`（`src/agents.ts:21-31` 的 `CLAUDE_DENY`）。
- 规则按 `dfOf(root)` 选数据目录生成（`src/core.ts:15`），init 先建数据目录再装 Agent 文件（`src/cli.ts:234-235`）。
- 升级时撤掉的规则（`src/agents.ts:33` 的 `CLAUDE_UNDENY`）加上：两个目录的 `Write(...)` 规则、另一个数据目录的 `Edit(...)` 规则。
- doctor 的防线检查（`src/agents.ts:104`）用同一套规则。

## 影响

- 新项目 `.claude/settings.json` 的 deny 从 11 条减到 5 条：3 条命令规则 + 2 条 Edit。
- 已有项目运行 `tenon update` 后多余规则被删；用户自己加的规则保留。

## 不做什么

- 不改审查台、approve 的禁止规则（#70 单独处理）。
- 不改 Codex 的 rules 和钩子。
