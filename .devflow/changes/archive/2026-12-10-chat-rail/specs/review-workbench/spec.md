## ADDED Requirements

### Requirement: 页边栏是与 Agent 的对话
审查台变更页的页边栏 SHALL 按时间列出已发送的批注、待拍板提问与事件日志中的批准、开工、任务完成、验证、复核、归档；MUST NOT 显示事件日志和批注以外编造的消息。

#### Scenario: 实现中的变更
- WHEN 变更已批准、开工，5 个任务完成了 3 个，人在批准前发过 1 条批注且已被 Agent 读取
- THEN 页边栏依次显示该批注（Agent 已读）、批准盖章、开工、「完成任务 3/5」

#### Scenario: 待批准
- WHEN 变更待批准且有 1 个待拍板事项
- THEN 对话末尾是这道拍板提问，推荐项已选好，底部显示「批准此版本」

## MODIFIED Requirements

### Requirement: 批注直接送达等待中的 Agent
人发送批注后，对该变更运行中的 `devflow wait` SHALL 退出并打印每条批注引用的原文与意见；没有 Agent 等待时，批注 MUST 保留到下一次 `devflow wait`。批注可以不引用原文，只有意见。

#### Scenario: Agent 正在等待
- WHEN `devflow wait <id>` 在运行，人发送 2 条批注
- THEN `devflow wait` 以退出码 0 结束，输出 2 条批注的面板、原文与意见

#### Scenario: 没有 Agent 在等待
- WHEN 人发送批注时没有 `devflow wait` 在运行，之后 Agent 运行 `devflow wait <id>`
- THEN 该命令立即返回并打印这些批注

#### Scenario: 不重复送达
- WHEN 批注已被一次 `devflow wait` 打印过
- THEN 之后的 `devflow wait` 不再打印它

#### Scenario: 不引用原文
- WHEN 人在页边栏输入框直接写一句话并发送
- THEN `devflow wait` 打印这条意见，不带引用原文

#### Scenario: 无效批注
- WHEN 提交的批注意见为空、单条意见超过 2000 字节或超过 50 条
- THEN 审查台拒绝，不落盘

### Requirement: 变更页显示批注记录
审查台变更页 SHALL 在页边栏的对话里列出这个变更已发送的全部批注，每条标明是否已被 Agent 读取；批注内容 MUST 按纯文本显示。

#### Scenario: Agent 读过一次
- WHEN 人发过两次批注，第一次已被 `devflow wait` 读取
- THEN 对话里第一次的各条标为「Agent 已读」，第二次的标为「未读」

#### Scenario: 批注里有 HTML
- WHEN 某条批注的意见里写了 `<script>`
- THEN 对话里原样显示这段文字，不被当作页面代码执行
