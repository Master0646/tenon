# review-workbench

## Purpose

本地审查台（`devflow review`）：人在浏览器里审查变更、批注、批准、确认证据与归档。

## Requirements

### Requirement: 选中文字批注
审查台的变更页 SHALL 允许人选中正文或待拍板事项里的任意文字并附上意见，选区可以跨面板；未发送的批注 MUST 在页面刷新后保留。

#### Scenario: 添加批注
- WHEN 人在设计面板选中一句话，在弹出的批注框里输入意见并保存
- THEN 原文画上红线，页边栏多一张批注卡片，批准区显示「发送 1 条批注」

#### Scenario: 选区跨面板
- WHEN 选区从提案面板开始、在设计面板结束
- THEN 批注框照常弹出，保存的批注记下两头的面板

#### Scenario: 找回原文
- WHEN 窗口宽 1440 像素，人把鼠标停在一张批注卡片上
- THEN 对应原文加深标出，一条引线从卡片连到原文那一行，不划过正文

#### Scenario: 有未发送的批注
- WHEN 页面处于等待 Agent 的状态，且有 1 条未发送的批注
- THEN 页面不自动刷新

### Requirement: 批注直接送达等待中的 Agent
人发送批注后，对该变更运行中的 `devflow wait` SHALL 退出并打印每条批注引用的原文与意见；没有 Agent 等待时，批注 MUST 保留到下一次 `devflow wait`。

#### Scenario: Agent 正在等待
- WHEN `devflow wait <id>` 在运行，人发送 2 条批注
- THEN `devflow wait` 以退出码 0 结束，输出 2 条批注的面板、原文与意见

#### Scenario: 没有 Agent 在等待
- WHEN 人发送批注时没有 `devflow wait` 在运行，之后 Agent 运行 `devflow wait <id>`
- THEN 该命令立即返回并打印这些批注

#### Scenario: 不重复送达
- WHEN 批注已被一次 `devflow wait` 打印过
- THEN 之后的 `devflow wait` 不再打印它

#### Scenario: 无效批注
- WHEN 提交的批注为空、单条意见超过 2000 字节或超过 50 条
- THEN 审查台拒绝，不落盘

### Requirement: 审查台只有一种意见入口
审查台的变更页 SHALL 只提供「批注」一种提意见的方式：渲染器自带的「回复」、标注模式与面板评论框 MUST 隐藏。

#### Scenario: 没有回复按钮
- WHEN 人在审查台打开变更页
- THEN 页面上看不到「回复」按钮

### Requirement: 验收矩阵只显示人关心的内容
验收矩阵 SHALL 显示验收条件、中文状态、依据与说明四列；MUST NOT 显示证据 ID 与代码版本哈希。

#### Scenario: 自动项已核对日志
- WHEN 一条自动证据带有已核对的日志原文
- THEN 依据列显示测试文件与该日志原文，并标明已核对

#### Scenario: 人工项待确认
- WHEN 一条人工证据已记录、未确认
- THEN 状态列显示「待你确认」，依据列显示实际观察

### Requirement: 显示是否有 Agent 在等待
审查台的变更页 SHALL 在顶栏显示当前是否有 `devflow wait` 在等待该变更。

#### Scenario: 正在等待
- WHEN `devflow wait <id>` 在运行
- THEN 顶栏显示「Agent 正在等待」

#### Scenario: 等待进程已退出
- WHEN `devflow wait` 被杀掉、等待标记残留
- THEN 顶栏显示「没有 Agent 在等待」

### Requirement: 首页显示工作节点
审查台首页 SHALL 为每个进行中的变更显示它所处的工作节点；需要人操作的节点 MUST 与 Agent 正在做的节点在样式上区分。

#### Scenario: Agent 实现中
- WHEN 变更已开工，5 个任务完成了 2 个，还没有验证
- THEN 工作节点显示「实现中（任务 2/5）」

#### Scenario: 验证通过但缺证据
- WHEN 最近一次验证通过且之后代码没变，但还有任务的验收证据缺失或失效
- THEN 工作节点显示「补证据中」

#### Scenario: 轮到人确认
- WHEN 变更有 2 条已记录、未确认的人工证据
- THEN 工作节点显示「待你确认 2 条」，并按需要人操作的样式高亮

#### Scenario: 验证通过、知识页待更新
- WHEN 变更验证通过，但知识页检查（wiki lint）有错误
- THEN 工作节点显示「归档准备中」；检查没有错误时显示「待你归档」

### Requirement: 查看已归档的变更
审查台首页 SHALL 列出已归档的变更，最新归档的在前；每个已归档变更 MUST 有一个只读页，页面上没有批准、确认、归档或批注的入口。

#### Scenario: 打开已归档变更
- WHEN 人在首页「已归档」列表点一个变更
- THEN 打开该变更的只读页，显示它的方案与拍板结论

#### Scenario: 只读页没有操作
- WHEN 人打开已归档变更的只读页
- THEN 页面上没有任何操作按钮，向该变更提交的批准、确认、归档请求被拒绝

### Requirement: 状态变化先提示再刷新
审查台的首页和变更页 MUST NOT 定时整页刷新；页面 SHALL 在后台查询状态，状态变化时显示「有新进展，点此刷新」，由人点击后才刷新。

#### Scenario: Agent 推进了变更
- WHEN 人正停在变更页中间，Agent 完成一个任务
- THEN 5 秒内页面出现「有新进展，点此刷新」，滚动位置不变

#### Scenario: 状态没变
- WHEN 状态和被审内容都没有变化
- THEN 页面不出现提示，也不刷新

### Requirement: 刷新后恢复视图
审查台变更页刷新后 SHALL 恢复刷新前的滚动位置和展开的面板。

#### Scenario: 展开设计面板后刷新
- WHEN 人展开设计面板、滚动到中间，然后点「有新进展，点此刷新」
- THEN 刷新后设计面板仍是展开的，页面停在原来的位置附近

### Requirement: 变更页目录
审查台变更页 SHALL 提供吸在顶栏下方的页内导航，列出每个面板并标出与上次批准相同的面板；点击导航项 MUST 展开该面板并滚动到它。

#### Scenario: 跳到折叠的面板
- WHEN 设计面板处于折叠状态，人点页内导航里的「设计」
- THEN 设计面板展开，页面滚动到它的标题

#### Scenario: 面板状态
- WHEN 重新批准时 design.md 没有改动
- THEN 页内导航里「设计」一项带「与上次批准相同」的标记，鼠标停上去显示这几个字

### Requirement: 首屏显示进展与待办
审查页首屏 SHALL 只显示当前进度与工作节点、需要人做的事，以及待拍板事项；窄于 1100 像素时，待拍板事项 MUST 收成一行「问题 → 已选项」，可以展开改选。

#### Scenario: 实现中
- WHEN 变更处于「实现中（任务 2/5）」
- THEN 首屏的进度条停在「实现」一段，并写明现在不需要你操作

#### Scenario: 待你批准
- WHEN 变更待批准且有 2 个待拍板事项
- THEN 审查台首屏写明「选好 2 个待拍板事项后点批准」，并显示这 2 个事项，推荐项已预先选好

#### Scenario: 离线页
- WHEN 人打开 `tenon render` 生成的离线页，变更待批准
- THEN 首屏写明在审查台点「批准此版本」或在终端运行面板 E 里的批准命令

### Requirement: 变更页显示批注记录
审查台变更页 SHALL 列出这个变更已发送的全部批注，每条标明是否已被 Agent 读取；批注内容 MUST 按纯文本显示。

#### Scenario: Agent 读过一次
- WHEN 人发过两次批注，第一次已被 `devflow wait` 读取
- THEN 批注记录里第一次的各条标为「Agent 已读」，第二次的标为「未读」

#### Scenario: 批注里有 HTML
- WHEN 某条批注的意见里写了 `<script>`
- THEN 记录里原样显示这段文字，不被当作页面代码执行

### Requirement: 批准区一直可见
审查台变更页的批准区 SHALL 在滚动到任何位置时都可见：宽窗口在页边栏底部，窄于 1100 像素时吸在窗口底部；没有可按的按钮时 MUST NOT 吸底。

#### Scenario: 宽窗口滚动到底部
- WHEN 窗口宽 1440 像素，人滚动到被审文件面板
- THEN 页边栏底部仍能看到「批准此版本」和批准绑定的版本，顶栏仍显示 Agent 等待状态

#### Scenario: 窄窗口
- WHEN 窗口宽 820 像素，变更待批准
- THEN 批准区吸在窗口底部，显示版本和「批准此版本」

#### Scenario: 没有要人做的事
- WHEN 窗口宽 375 像素，变更实现中
- THEN 批准区不吸底，放在页面末尾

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

### Requirement: Agent 已停下时轮到人
已批准待开工、或复核通过待归档的变更，没有 Agent 在等待且最后一条记录超过 30 分钟时，审查台 SHALL 把工作节点显示为轮到人的「等你叫 Agent 开工」或「等你叫 Agent 归档」，变更页 MUST 写明回到对话让 Agent 继续。

#### Scenario: 待归档
- WHEN 变更复核已通过，没有 Agent 在等待，最后一条记录在 1 小时前
- THEN 首页工作节点为「等你叫 Agent 归档」并按轮到人的样式显示，变更页写明回到对话让 Agent 归档，或点「验收并归档」
