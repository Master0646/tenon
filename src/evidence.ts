// 验收证据只证明检查有来源；业务覆盖充分性由审查者判断。
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse } from 'yaml';
import {
  dfOf, DevflowError, appendEvent, approvalCycle, hashFiles, requireChange, requireInit,
  readEvents, reviewedFiles, rootOf, sha256, worktreeHash, changedSince, fileList, type DevflowEvent,
} from './core.ts';
import { loadChangeMeta, loadTasks } from './validate.ts';
import { isExcluded, loadExcludes } from './wiki.ts';

type Recorded = Extract<DevflowEvent, { type: 'evidence-recorded' }>;
interface Condition { id: string; text: string; method: 'automated' | 'manual'; check?: string }
export interface EvidenceRow {
  task: string; acceptance: string; text: string; method: string;
  status: 'valid' | 'missing' | 'stale' | 'invalid';
  evidence_id?: string; worktree_hash?: string; reason?: string;
  /** 记录证据之后影响路径内的代码又有改动：证据仍算数，归档时由人复核 */
  code_changed?: boolean;
  /** 记录后改动过的影响路径内文件；列不出来（旧记录、code_roots）时没有 */
  changed_files?: string[];
  /** 自动证据写了日志原文时，归档运行检查时核对；其他情况为 — */
  log_check: '归档时核对' | '—';
  /** 给人看的依据：自动项是测试文件与日志原文，人工项是实际观察 */
  basis?: string;
}

function text(value: unknown, label: string, limit = 4096): string {
  if (typeof value !== 'string' || !value.trim() || Buffer.byteLength(value) > limit) {
    throw new DevflowError(`${label} 必须是非空字符串且不超过 ${limit} 字节`);
  }
  return value;
}

function safeFile(root: string, path: unknown): string {
  const rel = text(path, '文件路径', 1024);
  // code_roots 里的仓库与本仓库同等对待：以该仓库为界检查越界与符号链接
  const code = rootOf(root, rel);
  const base = resolve(root, code?.rel ?? '.');
  const inner = code?.rest ?? rel;
  if (isAbsolute(rel) || rel.includes('\\') || inner.split('/').some((p) => p === '..' || !p)) {
    throw new DevflowError(`文件路径必须位于本仓库或 code_roots 声明的仓库内：${rel}`);
  }
  const abs = resolve(base, inner);
  if (relative(base, abs).startsWith('..') || isExcluded(inner, loadExcludes(root))) {
    throw new DevflowError(`文件越界或属于 exclude：${rel}`);
  }
  let current = base;
  try {
    for (const part of relative(base, abs).split(sep)) {
      current = join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new DevflowError(`不允许符号链接：${rel}`);
    }
    const stat = lstatSync(abs);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new DevflowError(`必须是普通文件且不超过 1 MiB：${rel}`);
  } catch (e) {
    if (e instanceof DevflowError) throw e;
    throw new DevflowError(`文件不存在或不可读：${rel}`);
  }
  return abs;
}

function conditions(root: string, id: string, task?: string): { task: string; condition: Condition }[] {
  return loadTasks(root, id).filter((t) => !task || t.id === task).flatMap((t) =>
    (t.acceptance ?? []).filter((a): a is Condition => typeof a === 'object' && a !== null).map((condition) => ({ task: t.id, condition })),
  );
}

/**
 * 验收条件的指纹：条件文本、验收方式、检查名及其命令。
 * 重新批准后指纹没变的条件，旧批准下记录的证据（代码也没变时）仍然证明它。
 */
function conditionHash(root: string, c: Condition): string {
  let command: unknown = null;
  if (c.check) {
    try {
      const v = parse(readFileSync(join(root, dfOf(root), 'project.yaml'), 'utf8'))?.verify?.find((x: any) => x?.name === c.check);
      command = v ? [v.run, v.cwd ?? null] : null;
    } catch { /* 格式错误由 validate 报告 */ }
  }
  return sha256(JSON.stringify([c.text, c.method, c.check ?? null, command]));
}

function active(root: string, id: string) {
  requireInit(root);
  requireChange(root, id);
  const meta = parse(readFileSync(join(root, dfOf(root), 'changes', id, 'change.yaml'), 'utf8'));
  if (meta.schema_version !== 2) throw new DevflowError('验收证据命令仅适用于 schema_version: 2 变更');
  const cycle = approvalCycle(root, id);
  if (!cycle.approved || cycle.approved.hash !== hashFiles(root, reviewedFiles(root, id))) {
    throw new DevflowError('当前批准无效，需要重新批准');
  }
  if (!cycle.events.some((e) => e.type === 'apply-started')) throw new DevflowError('尚未开工');
  return cycle;
}

export function recordEvidence(root: string, id: string, input: unknown): Recorded {
  const cycle = active(root, id);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DevflowError('证据输入必须是 JSON 对象');
  const value = input as Record<string, unknown>;
  const allowed = new Set(['task', 'acceptance', 'kind', 'summary', 'check', 'test', 'assertion', 'log_quote', 'fails_without_fix', 'procedure', 'expected', 'observed', 'artifacts']);
  for (const key of Object.keys(value)) if (!allowed.has(key)) throw new DevflowError(`未知证据字段：${key}`);
  const task = text(value.task, 'task', 128);
  const acceptance = text(value.acceptance, 'acceptance', 128);
  const found = conditions(root, id, task).find((c) => c.condition.id === acceptance);
  if (!found) throw new DevflowError(`任务验收条件不存在：${task}/${acceptance}`);
  const kind = value.kind;
  if ((kind !== 'automated' && kind !== 'manual') || kind !== found.condition.method) throw new DevflowError('证据方式与批准的验收条件不一致');
  const currentHash = worktreeHash(root, id);
  const event: Recorded = {
    type: 'evidence-recorded', at: new Date().toISOString(), evidence_id: randomUUID(), approval_id: cycle.approval_id,
    worktree_hash: currentHash, task, acceptance, kind,
    summary: text(value.summary, 'summary'), artifacts: [], condition_hash: conditionHash(root, found.condition),
  };
  if (kind === 'automated') {
    event.check = text(value.check, 'check', 128);
    if (event.check !== found.condition.check) throw new DevflowError(`自动证据的 check 必须是验收条件指定的 ${found.condition.check}`);
    event.test = text(value.test, 'test', 1024);
    safeFile(root, event.test);
    event.assertion = text(value.assertion, 'assertion');
    // 日志原文在归档运行检查时核对（archive.ts 的 runChecks）
    if (value.log_quote !== undefined) {
      const quote = text(value.log_quote, 'log_quote', 300);
      if (quote.includes('\n')) throw new DevflowError('log_quote 只能是一行');
      event.log_quote = quote;
    }
    // 修 bug 时：临时撤掉修复后这条测试失败的输出，证明测试能抓住原来的错误
    if (value.fails_without_fix !== undefined) {
      const failed = text(value.fails_without_fix, 'fails_without_fix', 300);
      if (failed.includes('\n')) throw new DevflowError('fails_without_fix 只能是一行');
      event.fails_without_fix = failed;
    }
  } else {
    event.procedure = text(value.procedure, 'procedure');
    event.expected = text(value.expected, 'expected');
    event.observed = text(value.observed, 'observed');
    event.scope_version = 1;
    event.scope_paths = ['<all-code-roots>'];
    event.scope_hash = sha256(currentHash);
    event.scope_policy_hash = sha256('full-worktree-v1');
  }
  const artifacts = value.artifacts ?? [];
  if (!Array.isArray(artifacts) || artifacts.length > 10) throw new DevflowError('artifacts 必须是最多 10 个仓库内文件路径的数组');
  // 先验证所有输入，再复制；输入文件的文本永远不会被作为命令执行。
  const files = artifacts.map((file) => safeFile(root, file));
  const artifactSources = files.map((file, i) => ({ path: String(artifacts[i]), hash: sha256(readFileSync(file)) }));
  event.evidence_version = 2;
  event.content_hash = sha256(JSON.stringify({
    task, acceptance, kind, condition_hash: event.condition_hash, summary: event.summary,
    check: event.check ?? null, test: event.test ?? null,
    assertion: event.assertion ?? null, log_quote: event.log_quote ?? null,
    procedure: event.procedure ?? null, expected: event.expected ?? null, observed: event.observed ?? null,
    artifacts: artifactSources.sort((a, b) => a.path.localeCompare(b.path)),
    scope_version: event.scope_version ?? null, scope_hash: event.scope_hash ?? null, scope_policy_hash: event.scope_policy_hash ?? null,
    scope_paths: event.scope_paths ?? null,
    // 只在有时计入：旧证据的指纹保持不变
    ...(event.fails_without_fix ? { fails_without_fix: event.fails_without_fix } : {}),
  }));
  const current = readEvents(root, id).findLast((e) => e.type === 'evidence-recorded' && e.task === task && e.acceptance === acceptance);
  if (current?.type === 'evidence-recorded' && current.worktree_hash === currentHash && current.condition_hash === event.condition_hash && current.content_hash === event.content_hash && !artifactProblem(root, current)) {
    const row = evidenceMatrix(root, id).find((r) => r.task === task && r.acceptance === acceptance);
    if (row?.status === 'valid') return current;
  }
  const dir = join(root, dfOf(root), 'evidence', id, event.evidence_id);
  let created = false;
  try {
    let parent = resolve(root);
    for (const part of relative(resolve(root), dir).split(sep)) {
      parent = join(parent, part);
      if (existsSync(parent) && lstatSync(parent).isSymbolicLink()) throw new DevflowError('证据存储目录不允许符号链接');
    }
    if (files.length) { mkdirSync(dir, { recursive: true }); created = true; }
    files.forEach((file, i) => {
      const path = `${dfOf(root)}/evidence/${id}/${event.evidence_id}/${i}-${basename(file)}`;
      copyFileSync(file, join(root, path));
      event.artifacts.push({ path, hash: sha256(readFileSync(join(root, path))) });
    });
    if (currentHash !== worktreeHash(root, id)) throw new DevflowError('记录证据期间代码变化，请重新记录');
    appendEvent(root, id, event);
  } catch (e) {
    if (created) rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  return event;
}

function artifactProblem(root: string, event: Recorded): string | undefined {
  for (const artifact of event.artifacts) {
    try {
      if (!artifact.path.startsWith(`${dfOf(root)}/evidence/`) || sha256(readFileSync(safeFile(root, artifact.path))) !== artifact.hash) return `附件内容不一致：${artifact.path}`;
    } catch { return `附件不存在或无效：${artifact.path}`; }
  }
}

export function evidenceMatrix(root: string, id: string): EvidenceRow[] {
  const cycle = approvalCycle(root, id);
  const all = readEvents(root, id);
  const hash = worktreeHash(root, id);
  const globs = loadChangeMeta(root, id)?.affected_paths ?? [];
  // 任务声明了 evidence_scope 时只看它的路径：改了别的任务的文件，不标这个任务的证据
  const scopes = new Map(loadTasks(root, id).map((t) => [t.id, t.evidence_scope?.paths]));
  return conditions(root, id).map(({ task, condition }) => {
    const row: EvidenceRow = { task, acceptance: condition.id, text: condition.text, method: condition.method, status: 'missing', reason: '缺少本轮验收证据', log_check: '—' };
    const event = all.findLast((e) => e.type === 'evidence-recorded' && e.task === task && e.acceptance === condition.id);
    if (event?.type !== 'evidence-recorded') return row;
    row.evidence_id = event.evidence_id;
    row.worktree_hash = event.worktree_hash;
    if (event.kind === 'automated' && event.log_quote) row.log_check = '归档时核对';
    row.basis = event.kind === 'automated'
      ? `自动：${event.test ?? ''}${event.log_quote ? `；日志「${event.log_quote}」归档时核对` : ''}${event.fails_without_fix ? `；撤掉修复时失败「${event.fails_without_fix}」` : ''}`
      : `人工：${event.observed ?? ''}`;
    // 旧批准下的证据：验收条件（含检查命令）没变就沿用。代码改动不让证据失效，只标出来给人在归档时复核
    if (event.approval_id !== cycle.approval_id && event.condition_hash !== conditionHash(root, condition)) return { ...row, status: 'stale', reason: '验收条件已变化，需要重新记录' };
    if (event.worktree_hash !== hash) {
      // 只改了影响路径以外的文件（如文档）不标；列不出文件时按有改动标
      const files = changedSince(root, event.worktree_hash, hash, scopes.get(task) ?? globs);
      if (files === null || files.length) row.code_changed = true;
      if (files?.length) row.changed_files = files;
    }
    const badArtifact = artifactProblem(root, event);
    if (badArtifact) return { ...row, status: 'invalid', reason: badArtifact };
    if (event.kind !== condition.method) return { ...row, status: 'invalid', reason: '验收方式不一致' };
    if (event.kind === 'automated' && event.check !== condition.check) return { ...row, status: 'invalid', reason: '证据引用的检查与验收条件不一致' };
    return { ...row, status: 'valid', reason: row.code_changed ? `记录后${row.changed_files ? `改过 ${fileList(row.changed_files)}` : '代码有改动'}，归档前请复核` : undefined };
  });
}

export function evidenceIssues(root: string, id: string, taskId?: string): string[] {
  return evidenceMatrix(root, id).filter((r) => (!taskId || r.task === taskId) && r.status !== 'valid').map((r) => `${r.task}/${r.acceptance}: ${r.reason}`);
}
