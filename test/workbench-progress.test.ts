// 审查台：工作节点、已归档列表与只读页、状态接口与提示后刷新
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { recordEvidence } from '../src/evidence.ts';
import { markWaiting } from '../src/feedback.ts';
import { applyStart, taskDone } from '../src/exec.ts';
import { buildDraft, when } from '../src/render.ts';
import { reviewServer } from '../src/review.ts';
import { approve, deriveStatus, workNode, type ChangeStatus } from '../src/status.ts';
import { audit, commit, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'node-case';
const TOKEN = 'tok-wb';

function repo(): string {
  const dir = makeRepo();
  writeChange(dir, ID);
  const base = `.tenon/changes/${ID}`;
  write(dir, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: unit\n    run: test ! -f fail.flag\nexclude: []\nenforce: warn\n');
  write(dir, `${base}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 节点\naffected_paths: [backend/**]\nsummary: [要点]\ndecisions: []\n');
  write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 甲\n    acceptance:\n      - id: AC1\n        text: 看过甲\n        method: manual\n  - id: T2\n    title: 乙\n    acceptance:\n      - id: AC2\n        text: 看过乙\n        method: manual\n');
  commit(dir, 'change', true);
  return dir;
}

const node = (dir: string, st?: ChangeStatus) => workNode(dir, ID, st ?? deriveStatus(dir, ID));
const manual = (dir: string, task: string, acceptance: string) =>
  recordEvidence(dir, ID, { task, acceptance, kind: 'manual', summary: '看过', procedure: '打开页面', expected: '正常', observed: '正常' }).evidence_id;

test('AC1 工作节点：写方案中、待你批准、待开工、实现中、补证据中、复核中、修复中、归档准备中', () => {
  const dir = repo();
  const base = `.tenon/changes/${ID}`;
  write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks: oops\n');
  assert.deepEqual(node(dir), { label: '写方案中', human: false });
  write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 甲\n    acceptance:\n      - id: AC1\n        text: 看过甲\n        method: manual\n  - id: T2\n    title: 乙\n    acceptance:\n      - id: AC2\n        text: 看过乙\n        method: manual\n');
  assert.deepEqual(node(dir), { label: '待你批准', human: true });
  assert.deepEqual(node(dir, { id: ID, status: 'rebase_required', reason: '', tasks: { done: 0, total: 2 } }), { label: '待你批准', human: true });

  approve(dir, ID);
  assert.deepEqual(node(dir), { label: '待开工', human: false });
  applyStart(dir, ID);
  assert.deepEqual(node(dir), { label: '实现中（任务 0/2）', human: false });
  assert.deepEqual(node(dir, { ...deriveStatus(dir, ID), status: 'needs_fix' }), { label: '修复中', human: false });

  manual(dir, 'T1', 'AC1');
  taskDone(dir, ID, 'T1');
  assert.deepEqual(node(dir), { label: '实现中（任务 1/2）', human: false });
  // 任务都实现了但还缺证据
  assert.deepEqual(node(dir, { id: ID, status: 'applying', reason: '', tasks: { done: 1, total: 2, implemented: 2 }, stage: 'tasks-left' }), { label: '补证据中', human: false });
  manual(dir, 'T2', 'AC2');
  taskDone(dir, ID, 'T2');
  assert.deepEqual(node(dir), { label: '复核中', human: false });
  audit(dir, ID, 'fail');
  assert.deepEqual(node(dir), { label: '修复中', human: false });
  write(dir, 'backend/src/Auth.java', 'class Auth { int fixed; }\n');
  assert.deepEqual(node(dir), { label: '复核中', human: false });
  audit(dir, ID);
  assert.equal(deriveStatus(dir, ID).status, 'ready_to_archive');
  // 复核通过后由 Agent 更新知识页并归档，不再轮到人
  assert.deepEqual(node(dir), { label: '归档准备中', human: false });
});

async function start(dir: string) {
  const server = reviewServer(dir, TOKEN, 'test');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const text = (path: string) => fetch(`${origin}/${TOKEN}${path}`).then((r) => r.text());
  const state = (path: string) => fetch(`${origin}/${TOKEN}${path}`).then((r) => r.json() as Promise<{ v: string; waiting?: boolean }>);
  return { server, origin, text, state };
}

/** 一个已归档、一个进行中 */
function withArchive(): string {
  const dir = repo();
  for (const old of ['2026-01-02-older', '2026-03-04-newer']) {
    const base = `.tenon/changes/archive/${old}`;
    write(dir, `${base}/change.yaml`, `schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 旧变更 ${old}\naffected_paths: [backend/**]\nsummary: [旧要点 ${old}]\ndecisions:\n  - question: 用哪种？\n    options: [甲, 乙]\n    recommend: 甲\n`);
    write(dir, `${base}/proposal.md`, '# 提案\n\n- 旧提案 <b>原文</b>\n');
    write(dir, `${base}/design.md`, '# 设计\n\n## 一节\n\n旧设计。\n');
    write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 旧任务\n    acceptance:\n      - id: AC1\n        text: 看过\n        method: manual\n');
    write(dir, `${base}/specs/auth/spec.md`, '## ADDED Requirements\n\n### Requirement: 旧需求\n系统 SHALL 做旧事。\n\n#### Scenario: 场景\n- WHEN 甲\n- THEN 乙\n');
    const at = old === '2026-01-02-older' ? '2026-01-05T00:00:00.000Z' : '2026-03-05T00:00:00.000Z';
    write(dir, `${base}/events.jsonl`, [
      { type: 'approved', at, actor: 'tester', hash: 'sha256:x', base_commit: 'abc', spec_base: {}, decisions: [{ question: '用哪种？', answer: '乙', reason: '乙更省事' }] },
      { type: 'archived', at, actor: 'tester' },
    ].map((e) => JSON.stringify(e)).join('\n') + '\n');
  }
  return dir;
}

test('AC2 首页把轮到你的变更排在最前并显示工作节点、没有状态列；已归档默认收起、按时间倒序；只读页没有操作；/a/ 的 POST 返回 404', async () => {
  const dir = withArchive();
  const { server, origin, text } = await start(dir);
  try {
    const home = await text('/');
    // 需要人操作的变更单独排在「轮到你」，工作节点用红字标出；没有 Agent 在做的变更时不出空表
    assert.match(home, /轮到你 <small>1<\/small>[\s\S]*<article class="df-slip">[\s\S]*<p class="df-slip-node"><b>待你批准<\/b>/);
    assert.match(home, /\.df-slip-node b\{[^}]*color:var\(--c-amber\)/);
    assert.doesNotMatch(home, /<table class="active">|<th>状态<\/th>/);
    assert.match(home, /<details class="df-archived" id="archived"><summary><h2>已归档 <small>2<\/small><\/h2><\/summary>[\s\S]*2026-03-04-newer[\s\S]*2026-01-02-older/);
    assert.doesNotMatch(home, /<details class="df-archived" open/);
    assert.match(home, new RegExp(`href="/${TOKEN}/a/2026-03-04-newer"`));

    const page = await text('/a/2026-03-04-newer');
    const detail = await text(`/c/${ID}`);
    const error = await text('/c/missing-change');
    for (const html of [home, detail, page, error]) {
      const brand = /<a class="df-brand"[^>]*>[\s\S]*?<\/a>/.exec(html)?.[0] ?? '';
      assert.ok(brand.includes(`href="/${TOKEN}/"`));
      assert.match(brand, /<svg[^>]*>[\s\S]*<\/svg><b>Tenon<\/b>/);
      assert.doesNotMatch(html, /<span>审查台<\/span>/);
    }
    assert.match(page, /旧变更 2026-03-04-newer/);
    assert.match(page, /用哪种？ → \*\*乙\*\*|用哪种？ → <strong>乙<\/strong>/);
    assert.match(page, /用哪种？ → <strong>乙<\/strong>（理由：乙更省事）/); // 拍板理由随归档留下
    assert.match(page, /旧提案/);
    assert.doesNotMatch(page, /<b>原文<\/b>/); // 被审文件里的原始 HTML 不进页面
    assert.match(page, /旧设计/);
    assert.match(page, /旧需求/);
    assert.match(page, /旧任务/);
    assert.match(page, /事件时间线[\s\S]*<td>批准<\/td>[\s\S]*<td>归档<\/td>/);
    assert.match(page, /id="panel-F"[\s\S]*?概要/); // 概要不在 A–E 里，不会被默认收起
    assert.doesNotMatch(page, /data-df=|data-fb=|df-notes:|\/state/);

    assert.equal((await fetch(`${origin}/${TOKEN}/a/no-such`)).status, 404);
    assert.equal((await fetch(`${origin}/${TOKEN}/a/2026-03-04-newer/approve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 404);
    assert.equal((await fetch(`${origin}/${TOKEN}/c/2026-03-04-newer/archive`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
  } finally { server.close(); }
});

test('AC3 不再定时整页刷新；state 的 v 在追加事件、改被审文件后变化，等待进程起停不改变 v；令牌错误 404', async () => {
  const dir = repo();
  const { server, origin, text, state } = await start(dir);
  try {
    const home = await text('/');
    assert.match(home, /轮到你处理 <em>1<\/em> 个变更<\/h1><p class="lead">共 1 个进行中，Agent 在做 0 个；已归档 0 个。/);
    assert.match(home, /没有已归档的变更。/);
    assert.match(home, new RegExp(`class="review-link" href="/${TOKEN}/c/${ID}"`));
    const page = await text(`/c/${ID}`);
    for (const html of [home, page]) {
      assert.doesNotMatch(html, /http-equiv="refresh"/);
      assert.doesNotMatch(html, /setInterval\([^)]*location\.reload/);
    }
    assert.match(page, /有新进展，点此刷新/);
    assert.match(page, /df-view:/); // 刷新前后保存、恢复视图

    const h0 = await state('/state');
    const c0 = await state(`/c/${ID}/state`);
    assert.match(page, new RegExp(`data-v="${c0.v}"`));
    assert.match(home, new RegExp(`data-v="${h0.v}"`));
    assert.equal(c0.waiting, false);
    assert.deepEqual(await state(`/c/${ID}/state`), c0);

    // 等待标记出现：v 不变，waiting 变真
    write(dir, `.tenon/runtime/waiting/${ID}.json`, JSON.stringify({ pid: process.pid }));
    const c1 = await state(`/c/${ID}/state`);
    assert.equal(c1.v, c0.v);
    assert.equal(c1.waiting, true);

    write(dir, `.tenon/changes/${ID}/proposal.md`, '# 提案\n\n改了一句。\n');
    const c2 = await state(`/c/${ID}/state`);
    assert.notEqual(c2.v, c0.v);
    assert.equal(c2.v, (await state(`/c/${ID}/state`)).v);

    approve(dir, ID, buildDraft(dir, ID).hash);
    assert.notEqual((await state(`/c/${ID}/state`)).v, c2.v);
    assert.notEqual((await state('/state')).v, h0.v);
    const afterApproval = await text('/');
    assert.match(afterApproval, /没有要你处理的变更<\/h1><p class="lead">共 1 个进行中，Agent 在做 1 个/);
    assert.doesNotMatch(afterApproval, /class="review-link"/);

    assert.equal((await fetch(`${origin}/wrong/state`)).status, 404);
    assert.equal((await fetch(`${origin}/wrong/c/${ID}/state`)).status, 404);
  } finally { server.close(); }
});

/** 把事件时间整体往前挪 minutes 分钟：模拟 Agent 在最后一条记录后停下 */
function age(dir: string, minutes: number): void {
  const f = join(dir, `.tenon/changes/${ID}/events.jsonl`);
  const lines = readFileSync(f, 'utf8').trim().split('\n').map((l) => {
    const e = JSON.parse(l);
    return JSON.stringify({ ...e, at: new Date(Date.parse(e.at) - minutes * 60_000).toISOString() });
  });
  writeFileSync(f, lines.join('\n') + '\n');
}

test('Agent 已停下：待开工、待归档超过 30 分钟且没人在等时轮到人；有 Agent 在等或 30 分钟内照旧；实现中不受影响', async () => {
  const dir = repo();
  approve(dir, ID);
  age(dir, 10);
  assert.deepEqual(node(dir), { label: '待开工', human: false });
  age(dir, 21);
  assert.deepEqual(node(dir), { label: '等你叫 Agent 开工', human: true });
  const release = markWaiting(dir, ID); // 本测试进程活着，算有 Agent 在等
  assert.deepEqual(node(dir), { label: '待开工', human: false });
  release();

  applyStart(dir, ID);
  age(dir, 120);
  assert.deepEqual(node(dir), { label: '实现中（任务 0/2）', human: false });

  for (const [t, ac] of [['T1', 'AC1'], ['T2', 'AC2']]) { manual(dir, t, ac); taskDone(dir, ID, t); }
  audit(dir, ID);
  assert.equal(deriveStatus(dir, ID).status, 'ready_to_archive');
  assert.deepEqual(node(dir), { label: '归档准备中', human: false });
  age(dir, 60);
  assert.deepEqual(node(dir), { label: '等你叫 Agent 归档', human: true });
  assert.match(buildDraft(dir, ID).draft, /Agent 已停下：回到对话让它归档，或点归档卡里的「验收并归档」/);

  const { server, text } = await start(dir);
  try {
    assert.match(await text('/'), /轮到你 <small>1<\/small>[\s\S]*<p class="df-slip-node"><b>等你叫 Agent 归档<\/b>/);
  } finally { server.close(); }
});

test('#47 归档只读页：时间线用本地时间、复核一行写结论和复核人；概要列出归档检查与复核结论', async () => {
  const dir = repo();
  const base = '.tenon/changes/archive/2026-05-01-done';
  write(dir, `${base}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 已归档\naffected_paths: [backend/**]\nsummary: [要点]\n');
  write(dir, `${base}/proposal.md`, '# 提案\n\n- 内容\n');
  write(dir, `${base}/events.jsonl`, [
    { type: 'approved', at: '2026-05-01T01:00:00.000Z', actor: 'tester', hash: 'sha256:x', base_commit: 'abc', spec_base: {} },
    { type: 'audited', at: '2026-05-01T02:00:00.000Z', worktree_hash: 'h', verdict: 'pass', reviewer: 'claude-opus-5-5', summary: '7 条验收都核对过', findings: [] },
    { type: 'archived', at: '2026-05-01T03:00:00.000Z', actor: 'tester', checks: [{ name: 'unit-tests', exit: 0, log_hash: 'l' }, { name: 'typecheck', exit: 1, log_hash: 'l' }] },
  ].map((e) => JSON.stringify(e)).join('\n') + '\n');
  const { server, text } = await start(dir);
  try {
    const page = await text('/a/2026-05-01-done');
    assert.ok(page.includes(when('2026-05-01T02:00:00.000Z')));
    assert.doesNotMatch(page, /2026-05-01T0/);
    assert.match(page, /<td>独立复核：通过<\/td>\s*<td>claude-opus-5-5<\/td>/);
    assert.doesNotMatch(page, /（audited）|（approved）/);
    assert.match(page, /归档检查：✓ unit-tests　✗ typecheck/);
    assert.match(page, /独立复核：通过（claude-opus-5-5）：7 条验收都核对过/);
  } finally { server.close(); }
});
