## ADDED Requirements

### Requirement: Claude Code 禁止规则只写有效规则
`tenon init` 与 `tenon update` 写入 `.claude/settings.json` 的文件禁止规则 SHALL 只用 `Edit(...)` 形式，且只覆盖项目实际使用的数据目录；旧版写入的 `Write(...)` 规则和另一个数据目录的规则 MUST 在更新时撤掉，用户自己加的规则 MUST 保留。

#### Scenario: 新项目
- WHEN 新项目运行 `tenon init --agents claude`
- THEN deny 只含审批命令规则和 `.tenon` 的两条 `Edit(...)` 规则，没有 `Write(...)` 和 `.devflow` 规则

#### Scenario: 升级旧版规则
- WHEN 沿用 `.devflow/` 的项目 deny 里有旧版的 `Write(...)`、`.tenon` 规则和用户加的 `Bash(rm *)`，运行 `tenon update`
- THEN 这些 `Write(...)` 与 `.tenon` 规则被删掉，`Bash(rm *)` 与 `.devflow` 的 `Edit(...)` 规则保留
