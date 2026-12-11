# 设计

## 进程与文件

```flow LR
人的终端 -> tenon review --daemon
tenon review --daemon -> {review.json 里的进程还活着?}
{review.json 里的进程还活着?} -> 打印地址: 是
{review.json 里的进程还活着?} -> 启动后台进程 tenon review --serve: 否
启动后台进程 tenon review --serve -> 写 review.json
写 review.json -> 打印地址
```

- `~/.tenon/review.json`：`{ port, token, pid, version }`，权限 0600。首次没有时随机生成令牌、选空闲端口（拍板项默认），之后复用，地址不变。
- `~/.tenon/projects.json`：已登记项目的绝对路径列表。`tenon init`、`update`、`render` 在命令成功后登记（去重）；读写失败只警告，不影响命令本身。
- `~/.tenon` 的位置可用环境变量 `TENON_HOME` 覆盖，测试用临时目录，不碰人的真实文件。
- 后台进程输出写 `~/.tenon/review.log`。`--serve` 是内部入口，由 `--daemon` 拉起；它也属于 `tenon review`，所以被现有禁止规则和 guard 一起拦住（`src/agents.ts` 的 `Bash(tenon review *)`，`src/guard.ts:4`）。
- 人专属检查：`--daemon`、`--stop` 和前台模式一样先过 `requireHuman('review')`（`src/cli.ts:311`）；`--serve` 由已通过检查的父进程拉起，不再检查（后台进程没有终端）。

## 路由

现有页面所有链接都以 `/${token}/` 为前缀（`src/review.ts:35`、`:144`、`:697`）。常驻模式把每个项目的前缀换成 `/${token}/p/${key}/`，`key` 取项目绝对路径 sha256 的前 12 位：

```flow TB
请求 -> {路径第二段}
{路径第二段} -> 项目列表首页: 空
{路径第二段} -> 找到项目: p/key
找到项目 -> 现有单项目处理（前缀换成 token/p/key）
```

- 把 `reviewServer`（`src/review.ts:788`）里按路径分发的部分抽成 `handleProject(root, base, req, res)`；前台模式 base 就是 `token`，常驻模式是 `token/p/key`。Host 校验、令牌校验留在外层。
- 面包屑在常驻模式多一级"全部项目"。
- 项目首页的待办和工作节点沿用 `indexRows`（`src/review.ts:44`）。总首页每个项目一块：项目名（目录名）、路径、待你处理的数量、链接。

## 版本

`review.json` 记下启动时的版本；首页对比当前安装的 tenon 版本，不一致时顶部提示"运行 tenon review --stop 再 --daemon"。

## 入口说明

`templates/entry.md:9` 改为：批准只能由人来做；审查台由人启动并常驻（`tenon review --daemon`），Agent 不启动、不访问、不点按钮；需要人批准时，告诉用户在审查台首页或用 `tenon approve` 批准。本仓库 CLAUDE.md、AGENTS.md 用 `tenon update` 重新生成。

## 已知限制

能读本机文件的 Agent 可以读 `review.json` 拿到令牌，绕过"不访问"。现有防线（禁止规则、guard、交互终端检查）也只防越级、不防恶意，这里同一水平。
