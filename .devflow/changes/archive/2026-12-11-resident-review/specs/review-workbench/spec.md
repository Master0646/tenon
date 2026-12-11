## ADDED Requirements

### Requirement: 常驻审查台
人运行 `tenon review --daemon` 后，审查台 SHALL 在后台常驻，地址在停止、重启后保持不变；首页 MUST 按项目列出本机已登记 Tenon 项目中待人处理的变更。审查台 MUST 只能由人在交互终端启动。

#### Scenario: 已在运行
- WHEN 常驻审查台已在运行，人再次运行 `tenon review --daemon`
- THEN 打印同一地址，不启动第二个进程

#### Scenario: 多个项目
- WHEN 本机登记了两个项目，各有一个待批准的变更
- THEN 常驻首页列出两个项目，点进任一变更可批注、拍板并批准，批准记录写进对应项目

#### Scenario: Agent 启动
- WHEN 带 `CLAUDECODE` 环境变量运行 `tenon review --daemon`
- THEN 拒绝，并说明请在自己的终端里运行
