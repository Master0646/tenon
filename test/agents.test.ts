import assert from 'node:assert/strict';
import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { agentDrift, detectAgents, installAgents, parseAgents, upsertBlock } from '../src/agents.ts';
import { cli, makeRepo, write } from './fixture.ts';

const read = (dir: string, rel: string) => readFileSync(join(dir, rel), 'utf8');

test('upsertBlock：追加、原位替换、保留段外内容', () => {
  const once = upsertBlock('# 我的说明\n', 'A');
  assert.match(once, /^# 我的说明\n\n<!-- tenon:begin.*\nA\n<!-- tenon:end -->\n$/s);
  const twice = upsertBlock(`${once}\n尾部\n`, 'B');
  assert.match(twice, /# 我的说明/);
  assert.match(twice, /\nB\n/);
  assert.doesNotMatch(twice, /\nA\n/);
  assert.match(twice, /尾部/);
  assert.equal(twice.match(/tenon:begin/g)?.length, 1);
});

test('installAgents：两种 Agent 的技能、入口片段、禁止规则；重复运行幂等；撤掉旧版本禁止 archive 的规则', () => {
  const dir = makeRepo();
  write(dir, '.claude/settings.json', JSON.stringify({ permissions: { allow: ['Bash(ls *)'], deny: ['Bash(rm *)', 'Bash(tenon archive *)'] } }));
  assert.deepEqual(agentDrift(dir, 'claude').includes('.claude/settings.json'), true);
  write(dir, 'AGENTS.md', '# 已有内容\n');
  installAgents(dir, ['claude', 'codex']);
  installAgents(dir, ['claude', 'codex']);

  for (const p of ['.claude/skills', '.agents/skills']) {
    for (const s of ['tenon-scan', 'tenon-ask', 'tenon-intake']) {
      assert.match(read(dir, `${p}/${s}/SKILL.md`), new RegExp(`^---\\nname: ${s}\\ndescription: `));
    }
  }
  assert.match(read(dir, 'AGENTS.md'), /^# 已有内容/);
  assert.equal(read(dir, 'AGENTS.md').match(/tenon:begin/g)?.length, 1);
  assert.match(read(dir, 'CLAUDE.md'), /knowledge\/index\.md/);
  for (const f of ['CLAUDE.md', 'AGENTS.md']) assert.match(read(dir, f), /`tenon-intake`/); // AC9 入口说明列出需求转换技能

  const s = JSON.parse(read(dir, '.claude/settings.json'));
  assert.deepEqual(s.permissions.allow, ['Bash(ls *)']);
  // 新项目（.tenon）：只有 Edit 规则、只有 .tenon 的规则；Claude Code 不认 Write(...)，写了会在启动时报警告
  assert.deepEqual(s.permissions.deny, ['Bash(rm *)', 'Bash(tenon approve *)', 'Bash(tenon review)', 'Bash(tenon review *)', 'Edit(/.tenon/specs/**)', 'Edit(/.tenon/changes/**/events.jsonl)']);
  assert.deepEqual(agentDrift(dir, 'claude'), []);
  assert.doesNotMatch(read(dir, '.codex/rules/tenon.rules'), /"archive"\]/);
  assert.match(read(dir, '.codex/rules/tenon.rules'), /forbidden/);
  // evidence confirm 已删除，不再生成它的禁止规则
  for (const f of ['.claude/settings.json', '.codex/rules/tenon.rules']) assert.doesNotMatch(read(dir, f), /evidence.*confirm/, f);
  assert.deepEqual(detectAgents(dir), ['claude', 'codex']);
});

test('installAgents：settings.json 不合法时不覆盖，给出警告', () => {
  const dir = makeRepo();
  write(dir, '.claude/settings.json', '{ 坏的');
  const r = installAgents(dir, ['claude']);
  assert.equal(read(dir, '.claude/settings.json'), '{ 坏的');
  assert.match(r.warnings.join(), /不是合法的 JSON/);
  assert.equal(existsSync(join(dir, '.agents')), false);
});

test('init 与 update：先选择任务模式，完整 Tenon 才进入阶段流程', () => {
  const dir = makeRepo();
  write(dir, 'AGENTS.md', '# 项目约定\n');
  assert.equal(cli(dir, 'init', '--agents', 'claude,codex').status, 0);

  const checkModes = () => {
    for (const file of ['AGENTS.md', 'CLAUDE.md']) {
      const entry = read(dir, file);
      assert.ok(entry.indexOf('工作流选择') < entry.indexOf('阶段与会话'), file);
      assert.match(entry, /只询问一次.*“直接修改”“轻量 Tenon”“完整 Tenon”/);
      assert.match(entry, /推荐规则：.*拿不准时推荐更重的一档/);
      assert.match(entry, /`tenon new <id> --lite`/);
      assert.match(entry, /等待用户回答后执行所选模式/);
      assert.match(entry, /选择按任务沿用.*局部修正和验证重试继续当前模式/);
      assert.match(entry, /明确调用 `tenon-propose`、`tenon-apply`，都视为已选择对应模式/);
      assert.doesNotMatch(entry, /简短方案/);
      assert.match(entry, /阶段与会话。只用于完整 Tenon：默认在当前会话接着做下一阶段/);
      assert.match(entry, /跨阶段交接消息带上已选模式与变更 ID/);
      // 第 3 条：实现者以外的子代理独立复核；复核通过后 Agent 自己归档，人只批准和提交
      assert.match(entry, /批准只能由人来做/);
      assert.match(entry, /验收与归档不等人：任务做完后，由实现者以外的子代理用 `tenon-audit` 独立复核；复核通过后用 `tenon-archive` 更新知识页，再自己运行 `tenon archive <id>`/);
      assert.match(entry, /归档后请用户一次提交全部改动，不要代为提交/);
      // 第 2、5 条：像用户一样操作；修 bug 先确认撤掉修复后测试失败
      assert.match(entry, /验证（三种模式都适用）：能像用户一样操作的就实际操作一遍.*pages\/features\.md/);
      assert.match(entry, /修 bug 时，先确认回归测试在临时撤掉修复后会失败，再确认修复后通过/);
      assert.match(entry, /阶段：`intake`、`propose`、`apply`、`audit`、`scan`、`rescue`/);
    }
    for (const base of ['.agents/skills', '.claude/skills']) {
      for (const skill of ['tenon-propose', 'tenon-apply']) {
        const text = read(dir, `${base}/${skill}/SKILL.md`);
        assert.match(text, /description: 用户已选择轻量或完整 Tenon 流程/);
        assert.match(text, /先按入口说明确认工作流选择/);
      }
    }
  };

  checkModes();
  write(dir, 'AGENTS.md', '# 项目约定\n\n<!-- tenon:begin（由 tenon 生成；tenon update 会覆盖本段） -->\n旧入口\n<!-- tenon:end -->\n');
  assert.equal(cli(dir, 'update').status, 0);
  checkModes();
  assert.match(read(dir, 'AGENTS.md'), /^# 项目约定/);
  assert.doesNotMatch(read(dir, 'AGENTS.md'), /旧入口/);
});

test('parseAgents 与 CLI update', () => {
  assert.deepEqual(parseAgents(undefined), ['claude', 'codex']);
  assert.deepEqual(parseAgents('codex,codex'), ['codex']);
  assert.throws(() => parseAgents('cursor'), /不支持/);

  const dir = makeRepo(); // makeRepo 只调用 init，没有生成 Agent 文件
  assert.match(cli(dir, 'update').stderr, /没有找到已安装的 Agent/);
  assert.equal(cli(dir, 'update', '--agents', 'codex').status, 0);
  assert.deepEqual(detectAgents(dir), ['codex']);
});

test('installAgents：沿用 .devflow/ 的项目升级时撤掉 Write(...) 与 .tenon 规则，保留用户规则；doctor 按同一套规则判断', () => {
  const dir = makeRepo();
  renameSync(join(dir, '.tenon'), join(dir, '.devflow')); // 改名前初始化的项目
  const old = ['Bash(tenon approve *)', 'Bash(tenon review)', 'Bash(tenon review *)', ...['.tenon', '.devflow'].flatMap((d) => [`Edit(/${d}/specs/**)`, `Write(/${d}/specs/**)`, `Edit(/${d}/changes/**/events.jsonl)`, `Write(/${d}/changes/**/events.jsonl)`])];
  write(dir, '.claude/settings.json', JSON.stringify({ permissions: { deny: ['Bash(rm *)', ...old] } }));
  assert.ok(agentDrift(dir, 'claude').includes('.claude/settings.json'));
  installAgents(dir, ['claude']);
  const deny = JSON.parse(read(dir, '.claude/settings.json')).permissions.deny;
  assert.deepEqual(deny, ['Bash(rm *)', 'Bash(tenon approve *)', 'Bash(tenon review)', 'Bash(tenon review *)', 'Edit(/.devflow/specs/**)', 'Edit(/.devflow/changes/**/events.jsonl)']);
  assert.deepEqual(agentDrift(dir, 'claude'), []);
  write(dir, '.claude/settings.json', JSON.stringify({ permissions: { deny: deny.filter((r: string) => r !== 'Edit(/.devflow/specs/**)') } }));
  assert.ok(agentDrift(dir, 'claude').includes('.claude/settings.json'));
});
