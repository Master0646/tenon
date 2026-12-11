# 提案

## 为什么

- 体验反馈 #70：入口说明写"用户要求时可以在后台启动审查台"，但四层防线都拒绝 Agent 启动，照做会被拒。
- 真正的麻烦是人每次都要自己开终端运行 `tenon review`，换项目还要再开一个。

## 改什么

- `tenon review --daemon`：人在自己终端运行一次，审查台转到后台常驻；令牌和端口记在 `~/.tenon/review.json`，重启后地址不变。
- 常驻审查台首页按项目列出待你处理的变更，点进去就是现有的变更页，批注、拍板、批准、归档都照旧。
- 项目在 `tenon init`、`update`、`render` 时登记到 `~/.tenon/projects.json`；目录不存在的项目在首页标出，不报错。
- `tenon review --stop` 停止常驻审查台。
- 入口说明（模板、本仓库 CLAUDE.md、AGENTS.md）和使用手册同步。

## 影响

- 升级 tenon 后要 `tenon review --stop` 再 `--daemon`，常驻进程才用上新代码；首页会提示版本不一致。
- `~/.tenon/` 下多两个文件；`review.json` 权限 0600。

## 不做什么

- 不让 Agent 启动审查台，四层防线不动。
- 不改前台 `tenon review` 的行为。
- 不防恶意 Agent：令牌存在文件里，能读本机文件的 Agent 读得到，和现有防线一样只防越级。
