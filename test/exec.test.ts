import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { archive, archiveSummary, archiveTarget, commitArchive, pendingTx, stageArchive } from '../src/archive.ts';
import { recordAudit } from '../src/audit.ts';
import { check } from '../src/check.ts';
import { applyStart, taskDone } from '../src/exec.ts';
import { approve, deriveStatus } from '../src/status.ts';
import { lintWiki } from '../src/wiki.ts';
import { CLI, DELTA_ADD, HUMAN_ENV, audit, cli, commit, g, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'role-access';
const status = (dir: string, id = ID) => deriveStatus(dir, id).status;

/** 把检查命令写进 project.yaml 的 verify（须在批准前：project.yaml 计入批准哈希） */
function setVerify(dir: string, cmds: { name: string; run: string }[]) {
  const f = join(dir, '.tenon/project.yaml');
  const body = cmds.map((c) => `  - name: ${c.name}\n    run: ${JSON.stringify(c.run)}`).join('\n');
  writeFileSync(f, readFileSync(f, 'utf8').replace(/^verify: \[\]$/m, `verify:\n${body}`));
}

function ready(dir: string, cmds = [{ name: 'ok', run: 'true' }]) {
  setVerify(dir, cmds);
  writeChange(dir, ID);
  approve(dir, ID);
  applyStart(dir, ID);
}

test('apply --start：只能从 approved 开工', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  assert.throws(() => applyStart(dir, ID), /draft，不能开工/);
  approve(dir, ID);
  write(dir, 'backend/src/Auth.java', 'class Auth { int x; }\n');
  commit(dir, 'other', true);
  assert.throws(() => applyStart(dir, ID), /rebase_required/);
  approve(dir, ID);
  applyStart(dir, ID);
  assert.equal(status(dir), 'applying');
  assert.throws(() => applyStart(dir, ID), /applying，不能开工/);
});

test('task done：依赖顺序、未知任务、重复标记、未开工', () => {
  const dir = makeRepo();
  writeChange(dir, ID);
  approve(dir, ID);
  assert.throws(() => taskDone(dir, ID, 'T1'), /approved，不能标记/);
  applyStart(dir, ID);
  assert.throws(() => taskDone(dir, ID, 'T2'), /依赖的任务尚未完成：T1/);
  assert.throws(() => taskDone(dir, ID, 'T9'), /任务不存在/);
  taskDone(dir, ID, 'T1');
  assert.throws(() => taskDone(dir, ID, 'T1'), /已标记完成/);
  taskDone(dir, ID, 'T2');
  assert.deepEqual(deriveStatus(dir, ID).tasks, { done: 2, total: 2 });
});

test('任务做完先等独立复核：不通过 needs_fix，通过才 ready_to_archive，之后改代码要重新复核；归档时检查失败则拒绝并给出日志', () => {
  const dir = makeRepo();
  ready(dir);
  assert.throws(() => recordAudit(dir, ID, { verdict: 'pass', reviewer: 'r', summary: 's' }), /applying，还不能记录复核/);
  taskDone(dir, ID, 'T1');
  taskDone(dir, ID, 'T2');
  const st = () => { const s = deriveStatus(dir, ID); return [s.status, s.stage, s.reason]; };
  assert.deepEqual(st(), ['applying', 'audit', '任务已完成，等待独立复核']);
  assert.throws(() => archive(dir, ID), /applying，不能归档/);
  assert.throws(() => recordAudit(dir, ID, { verdict: 'fail', reviewer: 'r', summary: 's' }), /findings 至少写一条/);
  assert.throws(() => recordAudit(dir, ID, { verdict: 'ok', reviewer: 'r', summary: 's' }), /verdict 只能是 pass 或 fail/);
  assert.throws(() => recordAudit(dir, ID, { verdict: 'pass', reviewer: '', summary: 's' }), /reviewer 必须是非空字符串/);
  assert.throws(() => recordAudit(dir, ID, { verdict: 'pass', reviewer: 'r', summary: 's', score: 1 }), /未知复核字段：score/);
  audit(dir, ID, 'fail');
  assert.deepEqual(st(), ['needs_fix', 'audit', '独立复核未通过：相邻功能被改坏']);
  write(dir, 'backend/src/Role.java', 'enum Role { ADMIN }\n'); // 按复核意见修复：旧结论不再适用
  assert.deepEqual(st(), ['applying', 'audit', '任务已完成，等待独立复核；复核后改过 backend/src/Role.java，需要重新复核']);
  audit(dir, ID);
  assert.deepEqual(st(), ['ready_to_archive', undefined, '独立复核已通过（test-reviewer），可以归档']);
  write(dir, '.claude/launch.json', '{}\n'); // 影响路径以外的临时文件：建了又删，复核不作废
  assert.equal(status(dir), 'ready_to_archive');
  rmSync(join(dir, '.claude'), { recursive: true });
  assert.equal(status(dir), 'ready_to_archive');
  write(dir, 'backend/src/Role.java', 'enum Role { ADMIN, USER }\n');
  assert.equal(status(dir), 'applying');
  assert.deepEqual(deriveStatus(dir, ID).tasks, { done: 2, total: 2 });

  const dir2 = makeRepo();
  ready(dir2, [{ name: 'ok', run: 'true' }, { name: 'bad', run: 'echo boom; exit 3' }]);
  taskDone(dir2, ID, 'T1');
  taskDone(dir2, ID, 'T2');
  audit(dir2, ID);
  const e = (() => { try { stageArchive(dir2, ID); } catch (x) { return x as Error & { hint?: string }; } })();
  assert.match(e?.message ?? '', /检查没有通过/);
  assert.match(e?.hint ?? '', /检查 bad 退出码 3，日志：(.+bad\.log)/);
  assert.match(readFileSync(/日志：(.+)$/.exec(e!.hint!)![1], 'utf8'), /boom/);
  assert.equal(pendingTx(dir2, ID), false);
  assert.equal(status(dir2), 'ready_to_archive');
});

test('归档检查：命令无法运行、运行中改动工作树时拒绝；没有声明命令时跳过', () => {
  const done = (dir: string) => { taskDone(dir, ID, 'T1'); taskDone(dir, ID, 'T2'); audit(dir, ID); };
  const missing = makeRepo();
  ready(missing, [{ name: 'x', run: 'definitely-not-a-command-xyz' }]);
  done(missing);
  assert.throws(() => archive(missing, ID), (e: Error & { hint?: string }) => /命令无法运行/.test(e.hint ?? ''));

  const dirty = makeRepo();
  ready(dirty, [{ name: 'build', run: 'echo out > backend/build-output.txt' }]);
  done(dirty);
  assert.throws(() => archive(dirty, ID), (e: Error & { hint?: string }) => /代码发生变化/.test(e.hint ?? ''));

  const none = makeRepo();
  writeChange(none, ID);
  approve(none, ID);
  applyStart(none, ID);
  done(none);
  const r = archive(none, ID);
  assert.match(readFileSync(join(none, r.target, 'events.jsonl'), 'utf8'), /"type":"archived".*"checks":\[\]/);
});

test('批准后改 project.yaml（例如改弱检查命令）会使批准失效，归档被拒', () => {
  const dir = makeRepo();
  ready(dir, [{ name: 'test', run: 'exit 1' }]);
  const f = join(dir, '.tenon/project.yaml');
  writeFileSync(f, readFileSync(f, 'utf8').replace('exit 1', 'true'));
  assert.equal(status(dir), 'draft');
  assert.throws(() => archive(dir, ID), /draft，不能归档/);
});

function readyToArchive(dir: string, id = ID) {
  if (id === ID) ready(dir);
  else {
    writeChange(dir, id);
    approve(dir, id);
    applyStart(dir, id);
  }
  taskDone(dir, id, 'T1');
  taskDone(dir, id, 'T2');
  audit(dir, id);
  assert.equal(status(dir, id), 'ready_to_archive');
}

test('archive：合并新能力规范、更新 specs.lock、移动到 archive，check 仍通过', () => {
  const dir = makeRepo();
  readyToArchive(dir);
  const r = archive(dir, ID);
  assert.equal(r.target, archiveTarget(dir, ID));
  assert.deepEqual(r.specs, ['.tenon/specs/auth/spec.md']);
  const spec = readFileSync(join(dir, '.tenon/specs/auth/spec.md'), 'utf8');
  assert.match(spec, /^# auth\n[\s\S]*### Requirement: 用户列表需要 ADMIN/);
  assert.equal(existsSync(join(dir, '.tenon/changes', ID)), false);
  const archived = join(dir, r.target);
  assert.ok(existsSync(join(archived, 'proposal.md')));
  assert.match(readFileSync(join(archived, 'events.jsonl'), 'utf8'), /"type":"archived","at":"[^"]+","actor":"tester","checks":\[\{"name":"ok","exit":0,/);
  assert.equal(pendingTx(dir, ID), false);
  assert.deepEqual(check(dir, { staged: false }).filter((i) => i.level === 'error'), []);
});

test('归档前写好的设计原因链接：lint 认为有效，归档后链接真实存在', () => {
  const dir = makeRepo();
  readyToArchive(dir);
  const head = g(dir, 'rev-parse', '--short', 'HEAD').trim();
  const link = `../../changes/archive/${archiveTarget(dir, ID).split('/').pop()}/proposal.md`;
  write(dir, '.tenon/knowledge/pages/auth.md', `---\nschema_version: 1\ntitle: 认证\nverified_commit: "${head}"\nsources:\n  - path: docs/readme.md\n---\n# 认证\n\n见 [原因](${link})，以及 [错的](../../changes/archive/nope/design.md)\n`);
  write(dir, '.tenon/knowledge/index.md', '- [认证](pages/auth.md)\n');
  assert.deepEqual(lintWiki(dir).issues.map((i) => i.message), ['链接 ../../changes/archive/nope/design.md 指向的文件不存在']);
  write(dir, '.tenon/knowledge/pages/auth.md', readFileSync(join(dir, '.tenon/knowledge/pages/auth.md'), 'utf8').replace('，以及 [错的](../../changes/archive/nope/design.md)', ''));
  archive(dir, ID);
  assert.deepEqual(lintWiki(dir).issues, []);
});

test('archive：任务未完成、知识页有错误时拒绝', () => {
  const dir = makeRepo();
  ready(dir);
  assert.throws(() => archive(dir, ID), /applying，不能归档/);
  taskDone(dir, ID, 'T1');
  taskDone(dir, ID, 'T2');
  audit(dir, ID);
  write(dir, '.tenon/knowledge/pages/x.md', '没有 frontmatter\n');
  assert.throws(() => archive(dir, ID), /知识页有 \d+ 个错误/);
  assert.equal(pendingTx(dir, ID), false);
});

test('archive：两个变更改同一能力，后归档者因 spec_base 不一致被拒', () => {
  const dir = makeRepo();
  readyToArchive(dir);
  // 第二个变更在第一个归档前批准，基线是"auth 规范不存在"
  writeChange(dir, 'other');
  write(dir, '.tenon/changes/other/specs/auth/spec.md', DELTA_ADD.replace('用户列表需要 ADMIN', '详情需要 ADMIN'));
  approve(dir, 'other');
  applyStart(dir, 'other');
  taskDone(dir, 'other', 'T1');
  taskDone(dir, 'other', 'T2');
  archive(dir, ID);
  // 规范基线变化提前进入可恢复的重批状态
  assert.equal(status(dir, 'other'), 'rebase_required');
  assert.throws(() => archive(dir, 'other'), /rebase_required/);
});

test('archive 中断后重跑：从事务日志前滚，不重复写事件，结果与一次完成相同', () => {
  for (const crashAt of ['staged', 'specWritten', 'eventWritten'] as const) {
    const dir = makeRepo();
    readyToArchive(dir);
    const tx = stageArchive(dir, ID);
    const move = (w: { from: string; to: string }) => {
      mkdirSync(dirname(join(dir, w.to)), { recursive: true });
      renameSync(join(dir, w.from), join(dir, w.to));
    };
    if (crashAt !== 'staged') move(tx.writes[0]);
    if (crashAt === 'eventWritten') {
      for (const w of tx.writes.slice(1)) move(w);
      writeFileSync(join(dir, '.tenon/changes', ID, 'events.jsonl'),
        readFileSync(join(dir, '.tenon/changes', ID, 'events.jsonl'), 'utf8') + JSON.stringify({ type: 'archived', at: 'x', actor: 'tester' }) + '\n');
    }
    assert.equal(pendingTx(dir, ID), true, crashAt);
    const r = archive(dir, ID); // 等同于再次运行 tenon archive
    const events = readFileSync(join(dir, r.target, 'events.jsonl'), 'utf8');
    assert.equal(events.match(/"type":"archived"/g)?.length, 1, crashAt);
    assert.ok(existsSync(join(dir, '.tenon/specs/auth/spec.md')), crashAt);
    assert.deepEqual(check(dir, { staged: false }).filter((i) => i.level === 'error'), [], crashAt);
  }
});

test('commitArchive 可重复执行：事务完成后再调用不会出错也不改变结果', () => {
  const dir = makeRepo();
  readyToArchive(dir);
  stageArchive(dir, ID);
  const tx = JSON.parse(readFileSync(join(dir, `.tenon/runtime/tx/${ID}/tx.json`), 'utf8'));
  commitArchive(dir, ID);
  // 模拟"删除事务目录之前"崩溃：恢复 tx.json 再跑一次
  write(dir, `.tenon/runtime/tx/${ID}/tx.json`, JSON.stringify(tx));
  commitArchive(dir, ID);
  assert.equal(readFileSync(join(dir, tx.move.to, 'events.jsonl'), 'utf8').match(/"type":"archived"/g)?.length, 1);
});

test('CLI：复核通过后 Agent 直接归档（不要 TTY，归档人标出 Agent）；verify 命令已删除；归档后提交走 hook 通过', () => {
  const dir = makeRepo();
  readyToArchive(dir);
  assert.match(cli(dir, 'verify', ID).stderr, /未知命令：verify/);
  const a = spawnSync(process.execPath, [CLI, 'archive', ID], { cwd: dir, encoding: 'utf8', input: '', env: { ...HUMAN_ENV, CLAUDECODE: '1' } });
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stdout, /^独立复核：通过（test-reviewer）复核通过$/m);
  assert.match(a.stdout, /✓ 已归档到/);
  assert.match(readFileSync(join(dir, archiveTarget(dir, ID), 'events.jsonl'), 'utf8'), /"actor":"tester（Agent）"/);
  commit(dir, 'archive'); // 走 pre-commit hook
});

test('v2 CLI: evidence → completion, resume selects gaps; code edits keep proof but flag it', async () => {
  const { recordEvidence, evidenceMatrix } = await import('../src/evidence.ts');
  const { cli } = await import('./fixture.ts');
  const dir = makeRepo();
  writeChange(dir, ID);
  write(dir, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: Evidence\naffected_paths: [backend/**]\n');
  write(dir, `.tenon/changes/${ID}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: Access\n    acceptance:\n      - id: AC1\n        text: Reject ordinary user\n        method: automated\n        check: tests\n');
  write(dir, 'backend/access.test.ts', 'assert.equal(status, 403);\n');
  setVerify(dir, [{ name: 'tests', run: 'echo status is 403' }]);
  approve(dir, ID);
  assert.equal(cli(dir, 'apply', ID, '--start', '--json').status, 0);
  assert.throws(() => taskDone(dir, ID, 'T1'), /验收证据/);
  const resume = JSON.parse(cli(dir, 'resume', ID, '--json').stdout);
  assert.match(resume.next, /evidence add/);
  const input = { task: 'T1', acceptance: 'AC1', kind: 'automated', summary: 'Reject ordinary user', check: 'tests', test: 'backend/access.test.ts', assertion: 'status is 403', log_quote: 'status is 403' };
  assert.throws(() => recordEvidence(dir, ID, { ...input, check: 'other' }), /check 必须是验收条件指定的 tests/);
  assert.throws(() => recordEvidence(dir, ID, { ...input, verify_run: 'x' }), /未知证据字段：verify_run/);
  recordEvidence(dir, ID, input);
  assert.match(JSON.parse(cli(dir, 'resume', ID, '--json').stdout).next, /task done/);
  taskDone(dir, ID, 'T1');
  assert.equal(deriveStatus(dir, ID).reason, '任务与验收证据齐全，等待独立复核');
  assert.match(JSON.parse(cli(dir, 'resume', ID, '--json').stdout).next, /tenon-audit.*tenon session audit role-access/);
  audit(dir, ID);
  assert.equal(deriveStatus(dir, ID).status, 'ready_to_archive');
  assert.match(JSON.parse(cli(dir, 'resume', ID, '--json').stdout).next, /tenon-archive.*tenon archive role-access/);
  write(dir, 'backend/src/Auth.java', 'class Auth { int change; }\n');
  assert.equal(deriveStatus(dir, ID).tasks.done, 1);
  // 证据仍然算数，但复核针对的是旧代码：要重新复核
  assert.equal(deriveStatus(dir, ID).status, 'applying');
  assert.equal(evidenceMatrix(dir, ID)[0].code_changed, true);
  audit(dir, ID);
  assert.notEqual(cli(dir, 'evidence', 'confirm', ID, 'x', '--json').status, 0);
  const page = cli(dir, 'render', ID, '--json');
  assert.equal(page.status, 0, page.stderr + page.stdout);
  // 终端归档确认前列出检查、每条证据的编号与依据、代码改动复核行
  const summary = archiveSummary(dir, stageArchive(dir, ID)).join('\n');
  assert.match(summary, /^检查：✓ tests$/m);
  assert.match(summary, /^独立复核：通过（test-reviewer）复核通过$/m);
  assert.match(summary, /^  T1\/AC1 Reject ordinary user\n    自动：backend\/access\.test\.ts.*日志「status is 403」归档时核对\n    ! 记录后改过 backend\/src\/Auth\.java，归档前请复核$/m);
  const r = commitArchive(dir, ID);
  assert.match(readFileSync(join(dir, r.target, 'events.jsonl'), 'utf8'), /"evidence_ids":\["[0-9a-f-]+"\]/);
});

test('归档确认列表：未声明检查时写明已跳过，人工证据列出依据', async () => {
  const { recordEvidence } = await import('../src/evidence.ts');
  const dir = makeRepo();
  writeChange(dir, ID);
  write(dir, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: Evidence\naffected_paths: [backend/**]\n');
  write(dir, `.tenon/changes/${ID}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: Admin UI\n    acceptance:\n      - id: AC1\n        text: Admin sees list\n        method: manual\n');
  approve(dir, ID);
  applyStart(dir, ID);
  recordEvidence(dir, ID, { task: 'T1', acceptance: 'AC1', kind: 'manual', summary: 's', procedure: 'p', expected: 'e', observed: '看到 3 个用户' });
  taskDone(dir, ID, 'T1');
  audit(dir, ID);
  const lines = archiveSummary(dir, stageArchive(dir, ID));
  assert.ok(lines.includes('检查：project.yaml 没有声明检查命令，已跳过'), lines.join('\n'));
  assert.ok(lines.includes('  T1/AC1 Admin sees list\n    人工：看到 3 个用户'), lines.join('\n'));
  assert.ok(!lines.join('\n').includes('请复核'));
});

test('归档时核对自动证据的日志原文：不在检查输出里则拒绝', async () => {
  const { recordEvidence } = await import('../src/evidence.ts');
  const dir = makeRepo();
  writeChange(dir, ID);
  write(dir, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: Evidence\naffected_paths: [backend/**]\n');
  write(dir, `.tenon/changes/${ID}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: Access\n    acceptance:\n      - id: AC1\n        text: Reject ordinary user\n        method: automated\n        check: tests\n');
  write(dir, 'backend/access.test.ts', 'assert.equal(status, 403);\n');
  setVerify(dir, [{ name: 'tests', run: 'echo 1 passed' }]);
  approve(dir, ID);
  applyStart(dir, ID);
  recordEvidence(dir, ID, { task: 'T1', acceptance: 'AC1', kind: 'automated', summary: 's', check: 'tests', test: 'backend/access.test.ts', assertion: 'a', log_quote: 'made up line' });
  taskDone(dir, ID, 'T1');
  audit(dir, ID);
  assert.throws(() => archive(dir, ID), (e: Error & { hint?: string }) => /T1\/AC1 的日志原文「made up line」不在本次 tests 的输出中/.test(e.hint ?? ''));
  assert.equal(pendingTx(dir, ID), false);
});

test('archive rechecks code after staging transaction and before writing specs', async () => {
  const { stageArchive, commitArchive } = await import('../src/archive.ts');
  const dir = makeRepo();
  readyToArchive(dir);
  stageArchive(dir, ID);
  write(dir, 'backend/src/Auth.java', 'class Auth { int modifiedDuringConfirmation; }\n');
  assert.throws(() => commitArchive(dir, ID), /确认或恢复期间/);
});

test('code_roots：代码哈希只算声明的仓库；兄弟仓库改动使验证过期，本仓库文档改动不影响；路径无效时 validate 报错', async () => {
  const { worktreeHash } = await import('../src/core.ts');
  const { validateProject } = await import('../src/validate.ts');
  const { g } = await import('./fixture.ts');
  const { mkdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = makeRepo();
  const single = worktreeHash(dir);
  assert.match(single, /^git-tree:/);
  const code = join(dir, '..', `${dir.split('/').pop()}-code`);
  mkdirSync(code);
  g(code, 'init', '-q');
  write(code, 'src/app.js', 'v1\n');
  g(code, 'add', '-A'); // 已跟踪的文件才算代码；未跟踪的只算影响路径内的
  const rel = `../${code.split('/').pop()}`;
  write(dir, '.tenon/project.yaml', `schema_version: 1\nverify: []\ncode_roots: ["${rel}"]\nenforce: warn\n`);
  assert.deepEqual(validateProject(dir), []);

  const before = worktreeHash(dir);
  assert.match(before, /^git-trees:/);
  write(dir, 'docs/readme.md', '本仓库的文档改动\n');
  assert.equal(worktreeHash(dir), before);
  write(code, 'src/app.js', 'v2\n');
  assert.notEqual(worktreeHash(dir), before);

  write(dir, '.tenon/project.yaml', 'schema_version: 1\nverify: []\ncode_roots: ["../no-such-repo", "backend"]\nenforce: warn\n');
  const messages = validateProject(dir).map((i) => i.message).join('|');
  assert.match(messages, /no-such-repo 不是 Git 仓库的根目录/);
  assert.match(messages, /backend 不是 Git 仓库的根目录/); // 仓库的子目录不算
  assert.throws(() => worktreeHash(dir), /code_roots 中的 \.\.\/no-such-repo/);
});

test('轻量变更：new --lite 不生成 design.md，填写后同一套命令走到归档', () => {
  const dir = makeRepo();
  setVerify(dir, [{ name: 'ok', run: 'true' }]);
  const id = '2026-12-09-lite';
  const r = cli(dir, 'new', id, '--lite', '--json');
  assert.equal(r.status, 0, r.stderr);
  const base = `.tenon/changes/${id}`;
  assert.deepEqual(JSON.parse(r.stdout).files, [`${base}/change.yaml`, `${base}/proposal.md`, `${base}/tasks.yaml`, `${base}/specs/.gitkeep`]);
  assert.match(readFileSync(join(dir, base, 'change.yaml'), 'utf8'), /^schema_version: 1$/m);
  assert.match(cli(dir, 'new', 'x-lite', '--lite', '--schema', '2').stderr, /--lite 只能生成 v1 格式/);

  write(dir, `${base}/change.yaml`, 'schema_version: 1\ntitle: 禁用接口加权限\naffected_paths:\n  - backend/**\nsummary:\n  - 非 ADMIN 调用返回 403\n');
  write(dir, `${base}/proposal.md`, '# 提案\n\n## 为什么\n\n- 普通用户能禁用他人\n');
  write(dir, `${base}/tasks.yaml`, 'schema_version: 1\ntasks:\n  - id: T1\n    title: 接口加判断\n    acceptance: [USER 调用返回 403]\n');
  write(dir, `${base}/specs/auth/spec.md`, DELTA_ADD);
  assert.equal(cli(dir, 'validate', id).status, 0);
  approve(dir, id);
  applyStart(dir, id);
  write(dir, 'backend/src/Auth.java', 'class Auth { /* 403 */ }\n');
  taskDone(dir, id, 'T1');
  assert.equal(status(dir, id), 'applying');
  // 轻量变更同样要独立复核；复核结论经 CLI 记录
  write(dir, '.tenon/runtime/audit.json', JSON.stringify({ verdict: 'pass', reviewer: 'claude-opus-5-5', summary: '403 与相邻接口都核对过' }));
  const au = cli(dir, 'audit', id, '--file', '.tenon/runtime/audit.json');
  assert.equal(au.status, 0, au.stderr);
  assert.match(au.stdout, /✓ 独立复核通过；2026-12-09-lite: ready_to_archive — 独立复核已通过（claude-opus-5-5），可以归档/);
  archive(dir, id);
  assert.match(readFileSync(join(dir, '.tenon/specs/auth/spec.md'), 'utf8'), /用户列表需要 ADMIN/);
});
