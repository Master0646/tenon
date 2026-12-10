import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { installAgents } from '../src/agents.ts';
import { approve, deriveStatus } from '../src/status.ts';
import { append, cli, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'role-access';
const REQ = '4.4.1.2-access-channel';
const REPO = fileURLToPath(new URL('..', import.meta.url));
const session = (dir: string, ...args: string[]) => {
  const r = cli(dir, 'session', ...args, '--json');
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('AC1 tenon session 输出阶段、技能、标题、分组、首条消息，默认模型和档位与阶段表一致', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  const r = session(dir, 'apply', ID);
  assert.deepEqual(Object.keys(r), ['stage', 'skill', 'title', 'group', 'prompt', 'claude', 'codex']);
  assert.equal(r.skill, 'tenon-apply');
  assert.match(r.prompt, new RegExp(`tenon-apply.*${ID}`));
  const table: Record<string, [string, string, string, string, string]> = {
    intake: ['tenon-intake', 'claude-opus-5-5', 'medium', 'gpt-6.1-sol', 'medium'],
    propose: ['tenon-propose', 'claude-opus-5-5', 'high', 'gpt-6.1-sol', 'high'],
    apply: ['tenon-apply', 'claude-sonnet-5-5', 'medium', 'gpt-6.1-sol', 'medium'],
    audit: ['tenon-audit', 'claude-opus-5-5', 'medium', 'gpt-6-astra', 'medium'],
    scan: ['tenon-scan', 'claude-sonnet-5-5', 'medium', 'gpt-6.1-sol', 'medium'],
    rescue: ['tenon-apply', 'claude-opus-5-5', 'high', 'gpt-6-astra', 'high'],
  };
  for (const [stage, [skill, cm, ce, xm, xe]] of Object.entries(table)) {
    const s = session(dir, stage, ...(stage === 'scan' ? [] : [stage === 'intake' || stage === 'propose' ? REQ : ID]));
    assert.deepEqual([s.stage, s.skill, s.claude, s.codex], [stage, skill, { model: cm, effort: ce }, { model: xm, effort: xe }], stage);
  }
  // 复核默认用与实现不同的模型，首条消息指向 tenon-audit
  assert.match(session(dir, 'audit', ID).prompt, new RegExp(`^用 tenon-audit 独立复核变更 ${ID}$`));
  assert.equal(session(dir, 'audit', ID).title, `${ID} · 复核`);
  // 文本输出给人和没有 JSON 解析能力的 Agent 看
  assert.match(cli(dir, 'session', 'apply', ID).stdout, /Claude：claude-sonnet-5-5，档位 medium\nCodex：gpt-6\.1-sol，档位 medium/);
});

test('AC2 分组：关联需求文档取需求目录名且标题以它开头，没有关联取变更 ID，scan 不分组', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  assert.deepEqual([session(dir, 'apply', ID).group, session(dir, 'apply', ID).title], [ID, `${ID} · 实现`]);
  write(dir, `.tenon/requirements/${REQ}/requirement.md`, '# 4.4.1.2 接入通道配置\n');
  append(dir, `.tenon/changes/${ID}/change.yaml`, `requirement: .tenon/requirements/${REQ}/requirement.md\n`);
  for (const stage of ['apply', 'rescue']) {
    const r = session(dir, stage, ID);
    assert.equal(r.group, REQ, stage);
    assert.ok(r.title.startsWith(`${REQ} · ${ID} · `), r.title);
  }
  assert.equal(session(dir, 'intake', REQ).group, REQ);
  assert.match(session(dir, 'propose', REQ).prompt, new RegExp(`requirements/${REQ}/requirement\\.md`)); // 需求文档已存在时首条消息指向它
  assert.equal(session(dir, 'scan').group, null);
});

test('AC3 阶段名不对、变更不存在、目标不合法：退出码非 0 并给出用法', () => {
  const dir = makeRepo();
  for (const args of [['bogus'], [], ['apply', 'no-such-change'], ['rescue'], ['intake', 'Bad Name'], ['propose'], ['scan', 'extra']]) {
    const r = cli(dir, 'session', ...args);
    assert.notEqual(r.status, 0, args.join(' '));
    assert.match(r.stderr, /用法：tenon session </, args.join(' '));
  }
});

test('AC4 models.yaml 只写一项：该项按文件，其余仍是默认值', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  write(dir, '.tenon/models.yaml', 'claude:\n  apply: { effort: high }\ncodex:\n  rescue: { model: gpt-6.1-sol, effort: xhigh }\n');
  const apply = session(dir, 'apply', ID);
  assert.deepEqual(apply.claude, { model: 'claude-sonnet-5-5', effort: 'high' });
  assert.deepEqual(apply.codex, { model: 'gpt-6.1-sol', effort: 'medium' });
  const rescue = session(dir, 'rescue', ID);
  assert.deepEqual(rescue.codex, { model: 'gpt-6.1-sol', effort: 'xhigh' });
  assert.deepEqual(rescue.claude, { model: 'claude-opus-5-5', effort: 'high' });
});

test('AC5 models.yaml 内容不合法：报错写明文件名和出错的项', () => {
  for (const [text, want] of [
    ['gemini:\n  apply: { effort: high }\n', /未知的 Agent「gemini」/],
    ['claude:\n  review: { effort: high }\n', /未知的阶段「claude\.review」/],
    ['claude:\n  apply: { effort: ultra }\n', /claude\.apply\.effort 是「ultra」/],
    ['codex:\n  apply: { model: "" }\n', /codex\.apply\.model/],
    ['codex:\n  apply: { modle: x }\n', /codex\.apply 有未知的项「modle」/],
    ['claude: [a\n', /不是合法的 YAML/],
  ] as const) {
    const dir = makeRepo();
    write(dir, '.tenon/models.yaml', text);
    const r = cli(dir, 'session', 'scan');
    assert.notEqual(r.status, 0, text);
    assert.match(r.stderr, /\.tenon\/models\.yaml/, text);
    assert.match(r.stderr, want, text);
  }
});

test('AC6 批准后修改 models.yaml，变更仍是 approved', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  approve(dir, ID);
  write(dir, '.tenon/models.yaml', 'claude:\n  apply: { effort: high }\n');
  assert.equal(deriveStatus(dir, ID).status, 'approved');
  assert.equal(session(dir, 'apply', ID).claude.effort, 'high');
});

test('AC7 入口说明含阶段与会话的规则，三个技能写明下一阶段的 tenon session 命令', () => {
  const dir = makeRepo();
  installAgents(dir, ['claude', 'codex']);
  const read = (rel: string) => readFileSync(join(dir, rel), 'utf8');
  for (const f of ['CLAUDE.md', 'AGENTS.md']) {
    for (const s of ['阶段与会话', '`tenon session <阶段> <目标>`', '`start_session`', '`create_thread`', '不要降档开']) assert.ok(read(f).includes(s), `${f}: ${s}`);
  }
  for (const p of ['.claude/skills', '.agents/skills']) {
    assert.match(read(`${p}/tenon-intake/SKILL.md`), /tenon session propose <需求目录名>/);
    assert.match(read(`${p}/tenon-propose/SKILL.md`), /tenon session apply <id>/);
    assert.match(read(`${p}/tenon-apply/SKILL.md`), /tenon session rescue <id>/);
  }
});

test('AC11 README 的命令表和使用手册写明 tenon session 与 models.yaml', () => {
  for (const f of ['README.md', 'docs/使用手册.md']) {
    const text = readFileSync(join(REPO, f), 'utf8');
    assert.match(text, /\| `tenon session <阶段> \[目标\] \[--json\]` \|/, f);
    assert.match(text, /models\.yaml/, f);
  }
});
