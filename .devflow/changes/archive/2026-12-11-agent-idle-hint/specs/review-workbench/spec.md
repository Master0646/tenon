## ADDED Requirements

### Requirement: Agent 已停下时轮到人
已批准待开工、或复核通过待归档的变更，没有 Agent 在等待且最后一条记录超过 30 分钟时，审查台 SHALL 把工作节点显示为轮到人的「等你叫 Agent 开工」或「等你叫 Agent 归档」，变更页 MUST 写明回到对话让 Agent 继续。

#### Scenario: 待归档
- WHEN 变更复核已通过，没有 Agent 在等待，最后一条记录在 1 小时前
- THEN 首页工作节点为「等你叫 Agent 归档」并按轮到人的样式显示，变更页写明回到对话让 Agent 归档，或点「验收并归档」
