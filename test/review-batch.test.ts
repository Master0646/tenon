// 审查页体验反馈：#44/#73 轻量变更不出空面板、#51 批准前不列缺证据、#52 任务标题只写一次、
// #54 批注后的改动、#55 方案更新后批准按钮先变灰、#62 归档页的证据与笔记、#71 署名行、#80 证据范围
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { approvalCycle, headCommit, hashFiles, reviewedFiles } from '../src/core.ts';
import { evidenceMatrix, recordEvidence } from '../src/evidence.ts';
import { saveFeedback } from '../src/feedback.ts';
import { buildDraft, renderArchived, renderHtml } from '../src/render.ts';
import { registerProject, projectKey } from '../src/resident.ts';
import { residentServer } from '../src/review.ts';
import { approve } from '../src/status.ts';
import { addEvent, at, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'batch-case';
const V2_TASKS = `schema_version: 2
tasks:
  - id: T1
    title: 后端拒绝
    evidence_scope: { paths: [backend/**], reason: 只改后端 }
    acceptance:
      - id: AC1
        text: 非管理员返回 403
        method: manual
  - id: T2
    title: 前端隐藏按钮
    acceptance:
      - id: AC2
        text: 普通用户看不到按钮
        method: manual
`;
function v2(root = makeRepo()) {
  writeChange(root, ID);
  write(root, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 批量\naffected_paths: [backend/**, frontend/**]\nsummary: [拒绝非管理员]\ndecisions: []\n');
  write(root, `.tenon/changes/${ID}/design.md`, '# 设计\n\n## 调用链\n\n后端判断角色。\n');
  write(root, `.tenon/changes/${ID}/tasks.yaml`, V2_TASKS);
  write(root, 'frontend/List.vue', '<template/>\n');
  return root;
}

test('#44 #73 #52 轻量变更：C 面板写明轻量不写设计，验收矩阵换成验收方式说明，进度第 4 站叫验证；单任务标题只写一次', () => {
  const root = makeRepo();
  writeChange(root, ID);
  const { draft } = buildDraft(root, ID);
  assert.match(draft, /## C 设计（轻量变更不写）\n/);
  assert.doesNotMatch(draft, /0 节 · 0 张图|无设计文档/);
  // C 仍由设计面板占着：首屏「进展与待办」不会被分到字母 C、当成细节面板折叠
  const { html } = renderHtml(root, ID);
  assert.match(html, /id="panel-C"[\s\S]{0,400}设计/);
  assert.doesNotMatch(draft, /没有需要登记证据的验收条件/);
  assert.match(draft, /## 验收方式\n轻量变更不逐条登记证据：D 面板里的验收条件由 Agent 实现时自测，再由独立复核者逐条核对/);
  assert.match(draft, /\| ✓ 方案 \| \*\*批准\*\* \| 实现 \| 验证 \| 归档 \|/);
  assert.match(draft, /### T1 定义角色\n/);
  assert.doesNotMatch(draft, /\*\*T1 定义角色\*\*/);
});

test('#51 完整变更批准前：验收矩阵只说批准后登记与条数，不列红字缺证据；有设计时 C 面板照常', () => {
  const root = v2();
  const { draft } = buildDraft(root, ID);
  assert.match(draft, /## 验收矩阵（批准后登记）\n批准后 Agent 实现时逐条登记证据，现在不用看。共 2 条：自动 0 条（测试与断言）、人工 2 条/);
  assert.doesNotMatch(draft, /缺证据/);
  assert.match(draft, /## C 设计（1 节 · 0 张图）/);
  assert.match(draft, /\| ✓ 方案 \| \*\*批准\*\* \| 实现 \| 验证与证据 \| 归档 \|/);
});

test('#80 任务写了 evidence_scope：改了范围外的文件不标它的证据；改了范围内的标「待复核」并写出文件', () => {
  const root = v2();
  approve(root, ID);
  addEvent(root, ID, { type: 'apply-started', at: at(), head: headCommit(root), approval_id: approvalCycle(root, ID).approval_id });
  for (const [task, acceptance] of [['T1', 'AC1'], ['T2', 'AC2']]) {
    recordEvidence(root, ID, { task, acceptance, kind: 'manual', summary: 's', procedure: 'p', expected: 'e', observed: 'o' });
  }
  write(root, 'frontend/List.vue', '<template><!-- 改 --></template>\n');
  const [t1, t2] = evidenceMatrix(root, ID);
  assert.equal(t1.code_changed, undefined, 'T1 只管 backend/**，前端改动不算');
  assert.equal(t2.code_changed, true);
  assert.deepEqual(t2.changed_files, ['frontend/List.vue']);
  const { draft } = buildDraft(root, ID);
  assert.match(draft, /\| T1 \/ AC1 非管理员返回 403 \| 有效 \|/);
  assert.match(draft, /\| T2 \/ AC2 普通用户看不到按钮 \| 待复核 \|[^\n]*记录后改过 frontend\/List\.vue/);
  // 改到后端：T1 也标出来
  write(root, 'backend/src/Auth.java', 'class Auth { int x; }\n');
  assert.equal(evidenceMatrix(root, ID)[0].code_changed, true);
});

test('#54 发批注后方案被改：列出相对发批注时那一版的改动，没改的面板标「批注后未改」；批注针对的就是当前版本时不出这个面板', () => {
  const root = makeRepo();
  writeChange(root, ID);
  const hash = hashFiles(root, reviewedFiles(root, ID));
  saveFeedback(root, ID, { hash, items: [{ panel: 'A 提案', quote: '按角色', note: '写清哪些角色' }] });
  assert.doesNotMatch(buildDraft(root, ID).draft, /批注后的改动/);
  write(root, `.tenon/changes/${ID}/proposal.md`, '# 提案\n\n用户列表只允许 ADMIN 访问。\n');
  const { draft } = buildDraft(root, ID);
  assert.match(draft, /## 批注后的改动（1 个文件，相对你 \d{4}-\d{2}-\d{2} \d{2}:\d{2} 发批注时的版本）\n### \.tenon\/changes\/batch-case\/proposal\.md\n\n```diff\n[\s\S]*-用户列表需要按角色控制访问。\n\+用户列表只允许 ADMIN 访问。/);
  assert.match(draft, /## A 提案（0 条）/);
  assert.match(draft, /## B 规范增量（新增 1 · 修改 0 · 删除 0 · 批注后未改）/);
  // 批注时的哈希与当时的文件对不上（页面早已过期）：不记版本，也不出面板
  const other = makeRepo();
  writeChange(other, ID);
  saveFeedback(other, ID, { hash: 'sha256:aa', items: [{ panel: '', quote: '', note: '旧页面上的意见' }] });
  write(other, `.tenon/changes/${ID}/proposal.md`, '# 提案\n\n改了。\n');
  assert.doesNotMatch(buildDraft(other, ID).draft, /批注后的改动/);
});

test('#55 审查台状态接口带被审文件哈希，页面脚本据此让批准按钮变灰', async () => {
  const prev = process.env.TENON_HOME;
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  process.env.TENON_HOME = mkdtempSync(join(tmpdir(), 'tenon-home-'));
  const root = makeRepo();
  writeChange(root, ID);
  registerProject(root);
  const token = '0123456789abcdef0123456789abcdef';
  const server = residentServer(token, 'test', () => 'test');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/${token}/p/${projectKey(root)}/c/${ID}`;
    const page = await (await fetch(base)).text();
    assert.match(page, /方案已更新，刷新后再批准/);
    const before = await (await fetch(`${base}/state`)).json() as { hash: string };
    assert.equal(before.hash, hashFiles(root, reviewedFiles(root, ID)));
    write(root, `.tenon/changes/${ID}/proposal.md`, '# 提案\n\n改了。\n');
    const after = await (await fetch(`${base}/state`)).json() as { hash: string };
    assert.notEqual(after.hash, before.hash);
  } finally { server.close(); process.env.TENON_HOME = prev; }
});

test('#71 页面署名只写由 Tenon 生成，没有第三方仓库链接和 Star on GitHub', () => {
  const root = makeRepo();
  writeChange(root, ID);
  const { html } = renderHtml(root, ID);
  assert.match(html, /<p class="am-colophon">由 Tenon 生成 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}<\/p>/);
  assert.doesNotMatch(html, /Star on GitHub|Generated by|github\.com\/QingYunA/);
});

test('#62 归档页：列出每条验收的证据与依据、本机留着的批注、实施笔记；轻量变更没有空的设计面板', () => {
  const root = makeRepo();
  const arch = `.tenon/changes/archive/${ID}`;
  write(root, `${arch}/change.yaml`, 'schema_version: 2\ntitle: 归档的\naffected_paths: [backend/**]\n');
  write(root, `${arch}/proposal.md`, '# 提案\n\n- 一条\n');
  write(root, `${arch}/tasks.yaml`, V2_TASKS);
  write(root, `${arch}/execution.md`, '# 实施笔记\n\n- 设计里的启动命令不对，改用 npm run dev\n');
  const ev = { type: 'evidence-recorded', at: '2026-12-10T01:00:00.000Z', evidence_id: 'e1', approval_id: 'a', worktree_hash: 'h', task: 'T1', acceptance: 'AC1', kind: 'manual', summary: '用 USER 登录调接口', procedure: 'curl /api/users', observed: '返回 403', artifacts: [], condition_hash: 'c' };
  write(root, `${arch}/events.jsonl`, `${JSON.stringify(ev)}\n${JSON.stringify({ type: 'archived', at: '2026-12-10T02:00:00.000Z', actor: 'tester', checks: [] })}\n`);
  saveFeedback(root, ID, { hash: 'sha256:aa', items: [{ panel: 'C 设计', quote: '启动命令', note: '前端起不来' }] });
  const html = renderArchived(root, ID);
  assert.match(html, /验收证据/);
  assert.match(html, /用 USER 登录调接口/);
  assert.match(html, /人工：curl \/api\/users → 返回 403/);
  assert.match(html, /T2 \/ AC2 普通用户看不到按钮<\/td>\s*<td>无记录/);
  assert.match(html, /批注记录/);
  assert.match(html, /前端起不来/);
  assert.match(html, /实施笔记/);
  assert.match(html, /设计里的启动命令不对/);
  assert.doesNotMatch(html, /无设计文档/);
});

test('#74 #76 轻量变更重新批准写明改了哪些文件；批准时已在工作区的改动提交后不算批准后的改动', async () => {
  const { deriveStatus } = await import('../src/status.ts');
  const { execFileSync } = await import('node:child_process');
  const root = makeRepo();
  writeChange(root, ID);
  write(root, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 1\ntitle: 轻量\naffected_paths: [src/**]\n');
  write(root, 'src/a.ts', 'export const a = 2;\n'); // 批准时未提交的改动（来自另一个已归档的变更）
  approve(root, ID);
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'other'], { cwd: root });
  assert.equal(deriveStatus(root, ID).status, 'approved');
  write(root, 'src/a.ts', 'export const a = 3;\n');
  execFileSync('git', ['commit', '-qam', 'later'], { cwd: root });
  assert.equal(deriveStatus(root, ID).status, 'rebase_required');
  write(root, `.tenon/changes/${ID}/proposal.md`, '# 提案\n\n改了。\n');
  assert.match(deriveStatus(root, ID).reason, /需要重新批准：改了 .*proposal\.md/);
});
