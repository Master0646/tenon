## MODIFIED Requirements

### Requirement: status 显示轮到人的操作
`tenon status` SHALL 为每个进行中的变更标出当前需要人完成的操作；不需要人操作时行尾 MUST 显示「← Agent 进行中」。已批准待开工、或复核通过待归档的变更，没有 Agent 在等待且最后一条记录超过 30 分钟时，MUST 视为 Agent 已停下，提示人回到对话。

#### Scenario: 等待批准
- WHEN 变更状态为 draft 或 rebase_required，运行 `tenon status`
- THEN 该行末尾显示「← 待你批准」

#### Scenario: Agent 已停下
- WHEN 变更已批准、没有 Agent 在运行 `tenon wait`，最后一条记录在 31 分钟前
- THEN 该行末尾显示「← Agent 已停下：回到对话让它开工」

#### Scenario: Agent 在做
- WHEN 变更已开工、正在实现，最后一条记录在 2 小时前
- THEN 该行末尾显示「← Agent 进行中」

#### Scenario: JSON 输出
- WHEN 运行 `tenon status --json`
- THEN 每个进行中的变更带 `todo` 字段，没有待办时为 null
