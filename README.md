# Tenon

嵌入现有 AI 编码 Agent（Claude Code、Codex）使用的软件工程内核。每个新任务由你选择直接修改、轻量 Tenon 或完整 Tenon 流程；后两种把方案、批准、验证和规范留在仓库里，换一个会话也能接着做。

Tenon 自己不调用任何模型。读代码、写方案、写代码由你已有的 Agent 完成；`tenon` 命令只做确定性的事：校验格式、绑定批准哈希、判定状态、运行验证命令、合并规范、渲染审查页、在提交时把关。

## 安装

要求：Node 22 或更高版本、git。

在源码目录里：

```bash
npm install && npm pack
```

```bash
npm install -g ./tenon-0.3.0.tgz
```

```bash
tenon --version
```

必须全局安装：终端里能运行 `tenon --version`，后面的命令和 pre-commit hook 才能用。

> 开发时可以不打包，直接运行 `node src/cli.ts <命令>`（需要 Node 23.6 或更高版本）。

> 从 DevFlow 升级：Tenon 只提供 `tenon` 命令。只有 `.devflow/` 的旧项目继续用它，批准和归档都有效；在项目里运行一次 `tenon init` 和 `tenon update`，hook 与 Agent 技能会换成 tenon 版本。详见使用手册「从 DevFlow 升级」。

## 让 Agent 帮你安装并配置

在要启用 Tenon 的项目里打开 Claude Code 或 Codex，把下面整段发给它。把 `<tenon 源码目录>` 换成本仓库的绝对路径。

```text
请在当前项目里安装并配置 Tenon。tenon 源码在 <tenon 源码目录>。按顺序做，每步把命令输出给我看：

1. 检查环境：node --version 必须 ≥ 22；git 可用；当前目录是 Git 仓库且至少有一次提交（没有就停下告诉我，不要替我提交）。
2. 安装 tenon：先运行 tenon --version。没有输出或版本低于源码目录 package.json 的 version 时，在源码目录运行 npm install && npm pack，再运行 npm install -g <源码目录>/tenon-<版本>.tgz，然后再次确认 tenon --version。全局安装被沙箱或权限拦住时，停下把要运行的命令告诉我，由我在自己的终端运行。
3. 在项目根目录运行 tenon init。项目只用 Claude Code 就加 --agents claude，只用 Codex 就加 --agents codex，不确定就不加。已有别的 pre-commit hook 时 init 不会覆盖，把它提示要加的那一行告诉我。
4. 代码不在本仓库、而在旁边的兄弟仓库时：问我有哪些仓库，在 .tenon/project.yaml 写 code_roots（路径相对本仓库根，每项是一个 Git 仓库的根），然后再运行一次 tenon init。
5. 检查命令：读项目的构建配置（package.json、pom.xml、build.gradle、pyproject.toml、go.mod 等），列出你建议写进 .tenon/project.yaml 的 verify 条目（name、run、可选 cwd），说明每条依据。等我确认后再写入。这些命令在归档时运行，全部通过才能归档。这个文件由人维护，不要自己加我没确认的命令，也不要为了让检查通过而删减命令。
6. 把检查命令生成的目录（dist/、target/、node_modules/ 等）补进 .gitignore，确认 .tenon/runtime/ 已被忽略。
7. 运行 tenon doctor，逐条处理 ✗；! 只说明含义。"知识页为空"可以先不管。
8. 汇报：生成了哪些文件、doctor 结果、还需要我做的事。不要提交。

规则：tenon approve、tenon review 只能由人运行，不要执行，也不要访问审查台；不要手改 .tenon/specs/ 和任何 events.jsonl。
```

装好之后由你自己做三件事：

1. 审一遍 Agent 写进 `.tenon/project.yaml` 的 `verify`。
2. 用 Codex 时，重新打开 Codex，选择**信任**这个项目，再运行 `/hooks` 确认 `tenon guard` 钩子。不做这一步，Codex 的禁止规则和钩子都不生效。
3. 提交：`git add -A && git commit -m "启用 Tenon"`，输出里应有 `✓ tenon check 通过`。

## 选择任务模式

向 Agent 提出新的实现或修复任务时，它会先询问一次处理模式，并给出推荐项。支持选项交互的环境会显示选择题，其他环境用编号选项询问。

| 模式 | 处理方式 | 适合 |
| --- | --- | --- |
| 直接修改 | 当前会话完成修改、验证，交付 diff 和结果；不留 Tenon 记录 | 文档、注释、样式，不改对外行为的单点修复 |
| 轻量 Tenon | 一个会话做完：只写 proposal 和 tasks（`tenon new <id> --lite`），改了对外行为再加规范增量；你批准一次，子代理独立复核通过后 Agent 自己归档（运行检查并合并规范），你最后提交一次 | 一两个模块内的行为修改，不动数据结构、权限和对外接口 |
| 完整 Tenon | 再加 design 与逐条验收证据，可按阶段换会话；同样由子代理复核、Agent 归档 | 跨模块，改数据结构、权限、对外接口，或需求来自需求文档 |

三种模式的验证都按同一条规矩：能像用户一样操作的就实际操作一遍（打开页面、调接口、跑命令，入口查知识页里的功能地图 `features.md`）；修 bug 时先确认回归测试在临时撤掉修复后会失败，再确认修复后通过。

你也可以直接说“直接改”“轻量”或“用完整 Tenon”，Agent 会采用对应模式。同一任务的后续修正沿用选择，新任务重新选择，纯问答和只读调查直接回答。只调用 `tenon-propose` 而没说轻量还是完整时，Agent 按上表推荐一档并告诉你。

## 五分钟上手

先完成上面的全局安装，确认 `tenon --version` 有输出。然后在一个已有提交的 Git 项目里：

```bash
tenon init
```

它会创建 `.tenon/`，安装 pre-commit hook，并为检测到的 Agent 生成技能与说明：Claude Code（`.claude/skills/`、`CLAUDE.md`）、Codex（`.agents/skills/`、`AGENTS.md`、`.codex/rules/`、`.codex/hooks.json`）。一个都检测不到时两个都装；用 `--agents claude` 或 `--agents codex` 指定。下面演示完整 Tenon 模式。

1. **声明检查命令**（由人维护）：编辑 `.tenon/project.yaml` 的 `verify`，例如 `mvn -q test`、`npm test`。归档时 tenon 会运行这些命令，全部通过才能归档。
2. **自检**：`tenon doctor`。
3. **启动审查台**（一次）：在**自己的终端**运行 `tenon review`，保持它开着。浏览器会打开审查台，之后的批准在这里点按钮，也能看到每个变更走到哪一步。
4. **提方案**：在 Agent 里说"用 tenon-propose 提一个变更：……"。Agent 写好方案后，变更出现在审查台首页的「轮到你」里，工作节点为"待你批准"。首页标出每个变更走到哪一步，最下方的「已归档」可以打开归档过的变更的只读页；状态变化时页面提示「有新进展，点此刷新」，不会自己刷新。
5. **审批**：打开变更。左边是方案正文，标题下有吸顶的页内导航；右边的页边栏依次是要你做什么、待拍板事项、未发送的批注和批准区，一直停在视野里。选中正文就能写批注，选好待拍板事项后点「批准此版本」；改选了推荐以外的项时，可以写一句理由，或先「发给 Agent 改方案」。窄窗口里排成一列，批准区吸在底部。不用审查台时，也可以复制审查页上的 `tenon approve <id> --hash <前缀>` 到终端运行，待拍板事项按推荐项记录。
6. **实现、复核与归档**：在 Agent 里说"用 tenon-apply 实现变更 <id>"。之后不用你插手：
   - Agent 开工，逐个完成任务并记录验收证据，能实际操作的就像用户一样操作一遍；
   - 任务做完后，它起一个换了模型的子代理，用 `tenon-audit` 独立复核：新功能是否真的可用、相邻功能有没有坏、测试的预期值是否来自需求。不通过就按意见修复再复核；
   - 复核通过后，它用 `tenon-archive` 更新知识页，再运行 `tenon archive <id>`：tenon 先运行 `project.yaml` 的检查，全部通过后把规范增量合并进 `.tenon/specs/`，变更移到 `.tenon/changes/archive/`。归档即认可全部验收证据。
7. **提交**：Agent 报告归档结果后，你一次提交全部改动（代码和 `.tenon/`）。知识页的 `verified_commit` 写的是 `"pending"`，随这次提交生效。

以上说法按 Claude Code 写。用 Codex 时用 `$技能名` 调用，例如"`$tenon-propose` 提一个变更：……"；Codex 不能后台等待时，让它前台运行 `tenon wait <id> --timeout 300`。

以后任何新会话，Agent 都能从 `.tenon/` 找回当时的需求、规范和设计原因。

## 人与 Agent 的分工

| 谁 | 做什么 |
| --- | --- |
| 人 | 审查方案、`tenon approve`、提交代码、维护 `project.yaml` 中的检查命令；想自己归档时也可以在审查台点「验收并归档」 |
| Agent | 把需求文档章节转成需求 md（intake）、读代码、写方案（propose）、实现与测试（apply）、以子代理独立复核（audit）、更新知识页并归档（archive、scan）、带引用回答问题（ask） |
| tenon | 校验、哈希批准、派生状态、复核通过才放行归档、归档时运行检查命令、合并规范、渲染审查页、pre-commit 门禁 |

## 命令

| 命令 | 作用 |
| --- | --- |
| `tenon init [--agents claude,codex]` | 初始化 `.tenon/`、hook 与 Agent 文件 |
| `tenon update [--agents …]` | 升级 tenon 后重新生成 Agent 文件 |
| `tenon doctor` | 自检，并给出修复命令 |
| `tenon new <id> [--lite]` | 生成变更目录骨架；`--lite` 生成轻量变更（v1 格式，没有 design.md，不录证据） |
| `tenon validate <id>` | 校验变更文件、对当前规范做合并试算，并检查审查页写法与图语法 |
| `tenon render <id> [-o 文件]` | 生成离线审查页 |
| `tenon status [id] [--all]` | 显示派生状态与任务进度，行尾标出轮到谁（待你批准，或 Agent 进行中）；`--json` 带 `todo` 字段；`--all` 同时列出已归档的变更 |
| `tenon review [id]` | 启动本地审查台（只能由人在交互终端运行）：在浏览器里批准，也可以自己归档，并列出所有没收尾的变更 |
| `tenon wait <id> [--timeout 秒]` | 等人批准、归档或发来批注后退出；Agent 在后台运行，人不用回对话里说"已批准"，也不用复制意见 |
| `tenon approve <id> [--hash 前缀]` | 批准并绑定内容哈希（只能由人在交互终端运行）；`--hash` 与审查页一致时直接批准 |
| `tenon apply <id> --start` | 记录开工 |
| `tenon task done <id> <任务>` | 记录任务完成 |
| `tenon resume <id>` | 显示当前进度、证据缺口与下一步（Agent 换会话后先看它） |
| `tenon evidence add <id> --file <json>` | 记录验收证据 |
| `tenon audit <id> --file <json>` | 记录独立复核结论（由实现者以外的子代理或会话写）；只对记录时的代码有效 |
| `tenon archive <id>` | 运行检查、列出复核结论与验收证据，合并规范并归档。须独立复核通过；Agent 可以直接运行，人在交互终端运行时要输入 y 确认；归档即认可全部证据；中断后重跑即继续 |
| `tenon wiki lint` | 校验知识页的引用、链接，并检查是否过期；`verified_commit: "pending"` 表示页面和未提交的代码一起提交 |
| `tenon req render <需求目录> [-o 文件]` | 把 `.tenon/requirements/<章节>/` 下的需求 md 渲染成仿 Stripe 文档样式的离线 html |
| `tenon session <阶段> [目标] [--json]` | 给出该阶段新会话要用的模型、档位、标题、分组和首条消息；默认值内置，项目可用 `.tenon/models.yaml` 覆盖 |
| `tenon check [--staged]` | 门禁检查（hook 与 CI 使用） |
| `tenon guard` | 供 Codex 的 PreToolUse 钩子调用，拦截人专属命令和改 `specs/`、`events.jsonl` 的补丁 |
| `tenon usage` / `improve` / `eval` | 本地使用记录、改进候选与评测，见下文 |

所有命令支持 `--json`。

## 状态

状态不存盘，每次由变更文件、`events.jsonl` 和 git 现算：

`draft` → `approved` → `applying` → `ready_to_archive` → `archived`。另有两个旁支：`rebase_required`（批准后，有别的提交改动了影响路径）和 `needs_fix`（批准快照损坏，或独立复核未通过）。

- 批准后修改方案文件或 `project.yaml`，批准自动失效，状态回到 `draft`。
- 任务都完成、验收证据齐全后，状态仍是 `applying`，提示等待独立复核；复核不通过进入 `needs_fix`；复核通过才是 `ready_to_archive`。
- 复核结论只对记录时的代码有效：之后再改代码，状态退回等待复核，提示里写出改了哪些文件。代码指已跟踪的文件，加上 `affected_paths` 内新增的文件；影响路径以外的未跟踪文件（如 `.claude/launch.json` 这类工具配置）不算，建了又删不会让复核作废。
- 证据和任务完成记录不因改代码失效：验收矩阵的说明列写出记录后改过的影响路径内文件，复核者会核对；只改了影响路径以外的文件（如文档）不标。
- 批准后、开工前有提交改动了影响路径，状态变为 `rebase_required`；审查页的「批准后的提交」面板列出这些提交和被改文件的差异，看完再决定重新批准还是改方案。
- 归档时运行 `project.yaml` 的检查：有命令失败、无法运行、超时，或运行期间工作树发生变化，都拒绝归档；没有声明命令时跳过。

## 安全模型与已知限制

- **防的是失误与越级，不防恶意篡改。** 有写权限的 Agent 理论上能改任何文件。
- **人专属命令**：`approve`、`review` 要求交互终端（TTY），检测到 Agent 的环境变量（`CLAUDECODE`、`CODEX_SANDBOX`、`CODEX_THREAD_ID`）时也拒绝。Claude Code 的 shell 不是 TTY；Codex 可以让模型申请 TTY，所以多了环境变量这一层。Agent 清掉变量仍可绕过，它只防越级。
- **归档交给 Agent**：`archive` 不再是人专属命令，门槛换成"独立复核通过 + 检查全部通过"。复核结论由子代理写，tenon 只核对它针对的是当前代码，不核对复核者是不是真的另一个模型；Agent 归档时，归档人记为 `<git 用户名>（Agent）`。`tenon update` 会撤掉旧版本写入的禁止 archive 的规则。
- **禁止规则**：`init` 为 Claude Code 写入 deny 规则（已实测拦截 `tenon approve`），为 Codex 写入 `.codex/rules/tenon.rules` 和 `.codex/hooks.json`。钩子调用 `tenon guard`，拦截各种写法的人专属命令，以及改 `specs/`、`events.jsonl` 的补丁。两者只在项目被信任时加载，钩子还要在 Codex 里用 `/hooks` 确认一次。
- **审查台**只监听 `127.0.0.1`，所有地址都带启动时生成的随机令牌，令牌只打印在你的终端里；令牌不对或 Host 不是本机一律返回 404。批准时页面提交它显示的内容哈希，与当前内容不一致就拒绝。能读到你终端输出或浏览器历史的进程可以拿到令牌，所以它和 TTY 检查一样只防越级。
- **最后一道防线**是 git：pre-commit 与 CI 中的 `tenon check` 会拒绝手改 `.tenon/specs/`、改写已提交的事件日志等行为；批准记录随 `events.jsonl` 进入代码审查。
- `check --staged` 对规范、事件日志及受控快照/附件读取暂存区；方案格式和业务状态仍从工作树派生，部分暂存时应核对对应材料。
- 在小项目上，知识页对"代码里能直接搜到的事实"没有带来准确率提升（见 `docs/tasks/2026-11-06-tenon-m1.md`）；它的价值在于设计原因和历史变更这类代码里看不出来的知识。

## 第三方许可证

见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。tenon 本身尚未选择开源许可证。

## 0.2.0：证据与持续改进

新建变更默认为 v2，change.yaml 使用 schema_version: 2 和 min_cli_version: 0.2.0；tasks.yaml 同为 v2。v1 格式继续支持，轻量变更就是 v1 格式（`tenon new <id> --lite`，不生成 design.md），`tenon new <id> --schema 1` 可显式创建带 design.md 的 v1；v1 重新批准后旧任务完成记录不再计数。

v2 每个任务的 acceptance 是至少一个 `{id, text, method, check?}` 对象；id 在变更内唯一，method 为 automated/manual，自动项的 check 引用 project.yaml 已声明的 verify.name。只有固定 execution.md 实施笔记不参与批准哈希，其他契约修改仍需重批。

推荐顺序：实现代码 → evidence add → task done → 子代理复核（audit）→ resume → archive。人工证据没有单独的确认步骤：独立复核会核对证据，归档即认可验收矩阵里的全部证据，归档时 tenon 运行 `project.yaml` 的检查，全部通过才归档。不能凭测试通过推断需求覆盖充分。

```bash
tenon resume <id> --json
tenon evidence add <id> --file evidence.json
tenon task done <id> <task>
# 复核者（子代理）写结论
tenon audit <id> --file audit.json
tenon archive <id>
```

复核结论示例：`{"verdict":"fail","reviewer":"claude-opus-5-5","summary":"ADMIN 路径没有测试","findings":["UserService.java:42 缺少 ADMIN 调用行为不变的测试"]}`。`verdict` 为 pass 或 fail，fail 时 findings 至少一条。

旧事件日志（`verified`、`evidence-confirmed` 等）仍可读取，但不再参与派生状态。

自动 evidence.json 示例（填写实际任务和已批准条件）：

```json
{"task":"T1","acceptance":"AC1","kind":"automated","summary":"普通用户被拒绝且数据不变","check":"unit-tests","test":"test/access.test.ts","assertion":"断言 status=403，数据未修改","log_quote":"✔ 普通用户被拒绝","artifacts":[]}
```

`log_quote` 可选：从该检查命令的输出原样复制的一行。归档运行检查时，tenon 核对它确实出现在这次的输出里，对不上就拒绝归档。

`fails_without_fix` 可选，修 bug 时填写：临时撤掉修复后，这条测试失败输出里的一行。它证明测试真能抓住原来的错误，复核者会核对。

人工项改为 kind: manual，并提供 procedure、expected、observed。附件最多十个、每个最多 1 MiB，禁止 exclude 文件、越界或符号链接；证据和批准快照属于受控项目材料，应与 events.jsonl 一起提交。原始运行日志丢失仅提示，受控附件或快照损坏会阻止后续流程。

代码变化不会让证据失效，只会在验收矩阵里标出来。重新批准开始新周期：验收条件（文本、方式、检查命令）没变的证据沿用，代码没变的任务完成记录沿用，只需重新 `apply --start`。

代码不在 tenon 所在的仓库时，在 `project.yaml` 里声明 `code_roots: ["../backend", "../frontend"]`（每项是一个 Git 仓库的根，路径相对本仓库）。声明后代码哈希只算这些仓库：它们的改动会在验收矩阵里标为「记录后代码有改动」，本仓库里的文档改动不会。`affected_paths` 写成以该项开头的路径（`../backend/src/**`）；批准后那个仓库有提交改动这些路径，变更进入 rebase_required。证据的 `test` 与附件也可以在这些仓库里。声明或改动 `code_roots` 后重新运行 `tenon init`，它给每个代码仓库装上 pre-commit hook（`tenon check --staged --project <本仓库>`），在那边提交未开工变更的代码时按 `enforce` 警告或拒绝；已有其他 hook 时不覆盖，打印要加的那一行。

`tenon status` 对已批准或已开工、最后一条记录超过 `stale_hours`（`project.yaml`，默认 24）小时的变更在行尾标「停滞 N 小时」，审查台列表同样显示。`project.yaml` 计入批准哈希，改阈值要重新批准进行中的变更。

`change.yaml` 的 `summary`（方案要点，最多 7 条）和 `decisions`（待拍板事项，每项给出选项和推荐）显示在审查页前两个面板（拍板事项在首屏，方案要点紧接其后）。在审查台批准时选的结论记入批准事件，`tenon resume` 会显示给 Agent。

一个工作树只开工一个 v2 变更，多个任务用独立 worktree 隔离；同能力规范变化进入 rebase_required，更新方案后重新批准。归档确认期间代码变化会拒绝继续，部分写入事务只能在恢复相应代码与证据后前滚。

### 本地使用记录

初始化项目内默认记录命令白名单、结果、原因码和耗时，不记录完整参数、输出、环境、用户名或源码；不上传。原始记录默认保留 30 天，用户反馈 90 天，报告 180 天；未解决候选保留到显式删除。

```bash
tenon usage configure --off
tenon usage configure --on
DEVFLOW_USAGE=off tenon status
tenon usage report --since 2026-11-08
tenon usage feedback <id> --file feedback.json
tenon usage export --since 2026-11-08 --out summary.json
tenon usage prune --before 2026-10-01
```

反馈 JSON 为 `{category, impact, note, related_invocation?}`；category 使用 blocked、confusing、false-positive、missed-defect 或 other。自由文本是用户填写的数据，默认聚合导出不含它；不要填写凭据。

每 20 次结束调用或有新调用且距离报告超过 7 天自动汇总；同类问题至少 3 次产生去重候选。关闭或记录写入失败不影响业务退出码，JSON stdout 保持纯净。墙钟周期包含等待，不能视为人工时间；token、成本与真实漏检率缺失时保持 unknown。

```bash
tenon improve list
tenon improve draft <candidate-id> <change-id>
tenon eval run --suite workflow --out regression.json
tenon eval compare baseline.json regression.json
tenon improve resolve <candidate-id> --report comparison.json
```

候选生成待补全提案，不自动审批或实施。故障评测在临时仓库运行；协议和夹具不一致时不给出可比提升，至少每任务每版本五次且关键结果不退化、目标中位指标下降至少 10% 才标本批 improved，仍不表示统计显著。

真实 Agent 评测需要显式启动且可能消耗账号额度，不由本地记录或业务 verify 自动触发；环境不满足时记 unknown，不将构建或真实业务验收降级为静态检查。升级时重新安装包并运行 tenon update 同步技能和人的命令规则；已有 v2 项目不得退回旧 CLI 追加事件。
