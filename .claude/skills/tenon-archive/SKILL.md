---
name: tenon-archive
description: 为独立复核通过的 Tenon 变更收尾：更新相关知识页和功能地图，确认 wiki lint 通过，然后运行 tenon archive 归档，最后请用户一次提交全部改动。变更状态为 ready_to_archive，或用户说"归档变更 X""收尾"时使用。
---

# 更新知识页并归档

<!-- 由 tenon 生成；tenon update 会覆盖本文件 -->

## 步骤

1. 运行 `tenon resume <id>`，状态必须是 `ready_to_archive`（独立复核已通过）。等待独立复核时先按 tenon-audit 复核；其他状态说明原因并停下。
2. 对 v2 核对验收矩阵与附件，缺项不能归档。归档即认可矩阵里的全部证据（包括说明列写了「记录后改过 …」或「记录后代码有改动」的条目）；`tenon archive` 会运行 project.yaml 的检查。
3. 更新知识页（`.tenon/knowledge/pages/`）：
   - 找出引用了 `affected_paths` 内文件的页面，以及本变更涉及的业务模块对应的页面；
   - 没有相关页时：`pages/` 里已有其他页面，就为本变更涉及的模块新建一页（格式见 tenon-scan 技能），并在 `index.md` 加一行；`pages/` 为空（从没扫描过），就跳过这一步，在最后的报告里建议用户之后用 tenon-scan 生成知识页；
   - 对照新代码改正文与 `sources`。`verified_commit`：本次改动已提交时填 `git rev-parse --short HEAD` 的输出（加引号）；还没提交时填 `"pending"`，表示这一页和代码一起提交；
   - 轻量变更（没有 design.md）：只改上面找到的已有页面，没有就跳过，不新建页面；
   - 功能地图（`pages/features.md`）：本变更新增或改变了用户能看到的入口、操作或结果时，更新对应条目；没有这一页就跳过；
   - 在相关页面写一句设计原因的链接：`见 [<变更标题>](../../changes/archive/<归档目录名>/design.md)`，没有 design.md 时链到 proposal.md。归档目录名为 `<日期>-<id>`，id 已以日期开头时就是 id 本身；
   - 在 `.tenon/knowledge/log.md` 末尾追加 `- <日期> 更新 <slug>：<变更 id> <一句话>`。
4. 运行 `tenon wiki lint`，直到没有错误（指向本变更归档位置的链接在归档前也算有效）。
5. 运行 `tenon archive <id>`。它会运行 project.yaml 的检查，合并规范增量、更新 `specs.lock`，把变更移到 `.tenon/changes/archive/`。
   - 检查不通过：按日志修复。修复改了代码，状态会退回等待独立复核，复核通过后再归档。
   - 中断后重跑同一条命令即可继续。
6. 向用户报告：归档位置、合并了哪些规范、更新了哪些知识页、独立复核的结论。请用户一次提交本次全部改动（代码和 `.tenon/`），不要代为提交。

## 规则

- 只在独立复核通过后运行 `tenon archive`；不手改 `.tenon/specs/`。
- 只写从代码能核对的事实；设计原因只链接，不复制。

- 归档成功后查看本地 usage 报告；重复问题形成候选后交给 propose 诊断，不自动改变规则或启动模型评测。
