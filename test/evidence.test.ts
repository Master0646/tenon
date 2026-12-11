import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { approvalCycle, headCommit, worktreeHash } from '../src/core.ts';
import { approve } from '../src/status.ts';
import { evidenceIssues, evidenceMatrix, recordEvidence } from '../src/evidence.ts';
import { buildDraft } from '../src/render.ts';
import { addEvent, append, at, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'evidence-case';
function ready() {
  const root = makeRepo();
  writeChange(root, ID);
  write(root, `.tenon/changes/${ID}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: Evidence\naffected_paths: [backend/**]\n');
  write(root, `.tenon/changes/${ID}/tasks.yaml`, `schema_version: 2
tasks:
  - id: T1
    title: Check access
    acceptance:
      - id: AC1
        text: Reject non-admin
        method: automated
        check: tests
      - id: AC2
        text: Admin sees updated state
        method: manual
`);
  write(root, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: tests\n    run: true\nexclude: [".env*", "**/*.key"]\nenforce: warn\n');
  write(root, 'backend/access.test.ts', 'assert.equal(response.status, 403);\n');
  write(root, 'backend/result.txt', '403, unchanged\n');
  approve(root, ID);
  addEvent(root, ID, { type: 'apply-started', at: at(), head: headCommit(root), approval_id: approvalCycle(root, ID).approval_id });
  return root;
}
const automatic = { task: 'T1', acceptance: 'AC1', kind: 'automated', summary: 'Non-admin rejected', check: 'tests', test: 'backend/access.test.ts', assertion: 'status equals 403 and record unchanged' };
const manual = { task: 'T1', acceptance: 'AC2', kind: 'manual', summary: 'Admin UI', procedure: 'Sign in as admin, disable user', expected: 'Disabled state', observed: 'Disabled state' };

test('evidence: recorded automatic and manual evidence satisfy every condition without a separate confirmation', () => {
  const root = ready();
  assert.equal(evidenceIssues(root, ID).length, 2);
  recordEvidence(root, ID, automatic);
  recordEvidence(root, ID, manual);
  assert.deepEqual(evidenceMatrix(root, ID).map((r) => r.status), ['valid', 'valid']);
  assert.deepEqual(evidenceIssues(root, ID), []);
});

test('evidence: 修 bug 的自动证据可带 fails_without_fix（撤掉修复后失败的那一行），出现在依据里；多行拒绝；补上它不会被当成重复记录', () => {
  const root = ready();
  recordEvidence(root, ID, automatic);
  assert.throws(() => recordEvidence(root, ID, { ...automatic, fails_without_fix: 'a\nb' }), /fails_without_fix 只能是一行/);
  const red = 'AccessTest > rejects USER FAILED: expected 403 but was 200';
  const ev = recordEvidence(root, ID, { ...automatic, fails_without_fix: red });
  assert.equal(ev.fails_without_fix, red);
  assert.match(evidenceMatrix(root, ID)[0].basis ?? '', new RegExp(`撤掉修复时失败「${red}」`));
});

test('evidence: re-recording identical content is idempotent', () => {
  const root = ready();
  const first = recordEvidence(root, ID, manual);
  const before = readFileSync(join(root, `.tenon/changes/${ID}/events.jsonl`), 'utf8');
  assert.equal(recordEvidence(root, ID, manual).evidence_id, first.evidence_id);
  assert.equal(readFileSync(join(root, `.tenon/changes/${ID}/events.jsonl`), 'utf8'), before);
});

test('evidence: rejects missing assertion, unknown fields and manual method mismatch; check is optional and no longer matched', () => {
  const root = ready();
  assert.throws(() => recordEvidence(root, ID, { ...automatic, verify_run: 'run-1' }), /未知证据字段：verify_run/);
  assert.throws(() => recordEvidence(root, ID, { ...automatic, assertion: '' }), /assertion/);
  assert.throws(() => recordEvidence(root, ID, { ...automatic, command: 'touch forbidden' }), /未知证据字段/);
  assert.throws(() => recordEvidence(root, ID, { ...manual, acceptance: 'AC1' }), /方式/);
  // 检查命令已不再使用：自动证据可以不写 check，写了别的名字也不拒绝
  const { check: _c, ...noCheck } = automatic;
  assert.equal(recordEvidence(root, ID, noCheck).check, undefined);
  assert.equal(recordEvidence(root, ID, { ...automatic, check: 'anything' }).check, 'anything');
  assert.equal(evidenceMatrix(root, ID)[0].status, 'valid');
});

test('evidence: code changes keep existing proof but flag it for review at archive', () => {
  const root = ready();
  recordEvidence(root, ID, automatic);
  append(root, 'backend/access.test.ts', ' // changed\n');
  const [row] = evidenceMatrix(root, ID);
  assert.equal(row.status, 'valid');
  assert.equal(row.code_changed, true);
  assert.deepEqual(row.changed_files, ['backend/access.test.ts']);
  assert.match(row.reason ?? '', /^记录后改过 backend\/access\.test\.ts，归档前请复核$/);
  // 审查页的验收矩阵：有效证据的说明列写出改了哪个文件（原来是空的）
  assert.match(buildDraft(root, ID).draft, /\| 待复核 \| [^|]+ \| 记录后改过 backend\/access\.test\.ts，归档前请复核 \|/);
  recordEvidence(root, ID, automatic);
  assert.equal(evidenceMatrix(root, ID)[0].code_changed, undefined);
});

test('evidence: 影响路径以外的改动不标；影响路径以外的未跟踪文件不算代码', () => {
  const root = ready();
  recordEvidence(root, ID, automatic);
  append(root, 'docs/readme.md', 'docs only\n'); // 已跟踪，但不在 backend/** 内
  const [row] = evidenceMatrix(root, ID);
  assert.equal(row.code_changed, undefined);
  assert.equal(row.reason, undefined);
  const before = worktreeHash(root, ID);
  write(root, '.claude/launch.json', '{}\n'); // 影响路径以外的临时文件
  assert.equal(worktreeHash(root, ID), before);
  write(root, 'backend/New.java', 'class New {}\n'); // 影响路径内的新文件算
  assert.notEqual(worktreeHash(root, ID), before);
  assert.deepEqual(evidenceMatrix(root, ID)[0].changed_files, ['backend/New.java']);
});

test('evidence: 旧版本记录的树已不在时，只说代码有改动', () => {
  const root = ready();
  recordEvidence(root, ID, automatic);
  rmSync(join(root, '.tenon/runtime/objects'), { recursive: true, force: true });
  append(root, 'backend/access.test.ts', ' // changed\n');
  const [row] = evidenceMatrix(root, ID);
  assert.equal(row.code_changed, true);
  assert.equal(row.changed_files, undefined);
  assert.equal(row.reason, '记录后代码有改动，归档前请复核');
});

test('evidence: approval revision keeps evidence only while the acceptance condition and code are unchanged', async () => {
  const { deriveStatus } = await import('../src/status.ts');
  const { taskDone } = await import('../src/exec.ts');
  const root = ready();
  recordEvidence(root, ID, automatic);
  const old = recordEvidence(root, ID, manual);
  const reapprove = () => {
    approve(root, ID);
    addEvent(root, ID, { type: 'apply-started', at: at(), head: headCommit(root), approval_id: approvalCycle(root, ID).approval_id });
  };

  // 只改了提案：证据沿用，任务完成记录也沿用
  append(root, `.tenon/changes/${ID}/proposal.md`, 'Revised.\n');
  reapprove();
  assert.deepEqual(evidenceMatrix(root, ID).map((r) => r.status), ['valid', 'valid']);
  assert.equal(evidenceIssues(root, ID).length, 0);
  taskDone(root, ID, 'T1');
  append(root, `.tenon/changes/${ID}/proposal.md`, 'Revised again.\n');
  reapprove();
  // 任务与证据都沿用，只差本轮的独立复核
  assert.deepEqual([deriveStatus(root, ID).status, deriveStatus(root, ID).stage], ['applying', 'audit']);

  // 改了一条验收条件：只有那一条的证据作废
  const tasks = `.tenon/changes/${ID}/tasks.yaml`;
  write(root, tasks, readFileSync(join(root, tasks), 'utf8').replace('Admin sees updated state', 'Admin sees updated state and audit log'));
  reapprove();
  assert.deepEqual(evidenceMatrix(root, ID).map((r) => r.status), ['valid', 'stale']);
  assert.equal(evidenceMatrix(root, ID)[1].evidence_id, old.evidence_id);
  assert.equal(deriveStatus(root, ID).tasks.done, 0);

  // 旧项目改了 project.yaml 里的 verify：检查命令已不再使用，自动证据不受影响
  write(root, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: tests\n    run: "true && true"\nexclude: [".env*", "**/*.key"]\nenforce: warn\n');
  reapprove();
  assert.equal(evidenceMatrix(root, ID)[0].status, 'valid');
});

test('evidence: copied attachments survive source changes but tampering and deletion invalidate proof', () => {
  const root = ready();
  const evidence = recordEvidence(root, ID, { ...automatic, artifacts: ['backend/result.txt'] });
  assert.equal(evidence.artifacts.length, 1);
  const target = evidence.artifacts[0].path;
  assert.equal(evidenceMatrix(root, ID)[0].status, 'valid');
  write(root, target, 'tampered');
  assert.equal(evidenceMatrix(root, ID)[0].status, 'invalid');
  rmSync(join(root, target));
  assert.equal(evidenceMatrix(root, ID)[0].status, 'invalid');
});

test('evidence: rejects traversal, excluded files, symlink parents and oversized summaries', () => {
  const root = ready();
  write(root, '.env-secret', 'sensitive');
  symlinkSync(join(root, 'backend'), join(root, 'linked'));
  for (const path of ['../outside', '.env-secret', 'linked/result.txt']) {
    assert.throws(() => recordEvidence(root, ID, { ...automatic, artifacts: [path] }), /仓库内|exclude|符号链接/);
  }
  assert.throws(() => recordEvidence(root, ID, { ...automatic, summary: 'x'.repeat(4097) }), /4096/);
});
