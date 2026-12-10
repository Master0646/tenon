// tenon archive：运行 project.yaml 的检查、合并 delta 到当前规范、更新 specs.lock、移动变更到 changes/archive/
// 状态须为 ready_to_archive（独立复核已通过）；归档即认可验收矩阵里的全部证据。人和 Agent 都可以执行
// 事务：先把全部输出写到 runtime/tx/<id>/ 并写 tx.json（提交点），再逐步执行；每一步可重复执行，中断后重跑即前滚
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import {
  dfOf, DevflowError, worktreeHash, hashFiles, reviewedFiles, appendEvent, archiveTarget, changeDir, currentAudit, currentSpecHash, git, readEvents, requireChange, requireInit, sha256, specCaps,
} from './core.ts';
import { mergeSpec, parseDelta } from './spec.ts';
import { evidenceIssues, evidenceMatrix } from './evidence.ts';
import { deriveStatus } from './status.ts';
import { validateProject } from './validate.ts';
import { lintWiki } from './wiki.ts';

const CHECK_TIMEOUT_MS = 30 * 60_000; // shortcut: 固定 30 分钟；有需要时加到 project.yaml 的 verify 项上

export interface CheckRun { name: string; exit: number | null; log_hash: string; ms: number; log: string; note?: string }

interface Tx {
  id: string;
  actor: string;
  guard?: { worktree_hash: string; approval_hash: string };
  checks?: { name: string; exit: number | null; log_hash: string }[];
  evidence_ids?: string[];
  writes: { from: string; to: string }[]; // 相对仓库根
  move: { from: string; to: string };
}

const txDir = (root: string, id: string) => join(root, dfOf(root), 'runtime', 'tx', id);
const txFile = (root: string, id: string) => join(txDir(root, id), 'tx.json');

export { archiveTarget };

export function pendingTx(root: string, id: string): boolean {
  return existsSync(txFile(root, id));
}

/**
 * 运行 project.yaml 的 verify 命令（由人维护、计入批准哈希），日志写到 runtime/checks/<id>/<时刻>/。
 * 有命令失败、没跑起来、超时，或运行期间代码变了，problem 写明原因；没有声明命令时 checks 为空
 */
export function runChecks(root: string, id: string): { checks: CheckRun[]; problem?: string } {
  if (validateProject(root).length) throw new DevflowError('project.yaml 校验不通过', '运行 tenon check 查看');
  const commands: { name: string; run: string; cwd?: string }[] = parse(readFileSync(join(root, dfOf(root), 'project.yaml'), 'utf8'))?.verify ?? [];
  if (!commands.length) return { checks: [] };
  const logDir = join(root, dfOf(root), 'runtime', 'checks', id, new Date().toISOString().replace(/[:.]/g, '-'));
  mkdirSync(logDir, { recursive: true });
  const before = worktreeHash(root, id);
  const checks = commands.map((c): CheckRun => {
    const started = Date.now();
    const r = spawnSync('sh', ['-c', c.run], { cwd: join(root, c.cwd ?? '.'), encoding: 'utf8', timeout: CHECK_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
    const log = join(logDir, `${c.name}.log`);
    writeFileSync(log, `$ ${c.run}\n\n${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`);
    const timedOut = r.signal === 'SIGTERM' || (r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT';
    // 127 = 命令不存在、126 = 不可执行：没跑起来
    const note = timedOut ? '超时' : r.error ? r.error.message : r.status === 127 || r.status === 126 ? '命令无法运行' : undefined;
    return { name: c.name, exit: timedOut || r.error ? null : r.status, log_hash: sha256(readFileSync(log)), ms: Date.now() - started, log, note };
  });
  if (worktreeHash(root, id) !== before) return { checks, problem: '检查期间代码发生变化（构建产物是否没有被 .gitignore 忽略？）' };
  const bad = checks.find((c) => c.note || c.exit !== 0);
  if (bad) return { checks, problem: `检查 ${bad.name} ${bad.note ?? `退出码 ${bad.exit}`}，日志：${bad.log}` };
  // 自动证据写了日志原文时，原文必须出现在这次检查的输出里
  const events = readEvents(root, id);
  for (const row of evidenceMatrix(root, id)) {
    const ev = events.find((e) => e.type === 'evidence-recorded' && e.evidence_id === row.evidence_id);
    if (ev?.type !== 'evidence-recorded' || ev.kind !== 'automated' || !ev.log_quote) continue;
    const run = checks.find((c) => c.name === ev.check);
    if (!run || !readFileSync(run.log, 'utf8').includes(ev.log_quote)) {
      return { checks, problem: `${row.task}/${row.acceptance} 的日志原文「${ev.log_quote}」不在本次 ${ev.check} 的输出中，日志：${run?.log ?? '无'}` };
    }
  }
  return { checks };
}

/** 计算全部输出并写入事务目录；任何检查不通过都不写任何东西 */
export function stageArchive(root: string, id: string, by: 'human' | 'agent' = 'human'): Tx {
  requireInit(root);
  requireChange(root, id);
  const st = deriveStatus(root, id);
  if (st.status !== 'ready_to_archive') throw new DevflowError(`当前状态为 ${st.status}，不能归档`, st.reason);

  const wikiErrors = lintWiki(root).issues.filter((i) => i.level === 'error');
  if (wikiErrors.length) {
    throw new DevflowError(`知识页有 ${wikiErrors.length} 个错误，先修正再归档`, wikiErrors.slice(0, 5).map((i) => `${i.file}: ${i.message}`).join('\n'));
  }

  const approved = readEvents(root, id).findLast((e) => e.type === 'approved');
  if (approved?.type !== 'approved') throw new DevflowError('找不到批准记录');

  const lockPath = join(root, dfOf(root), 'specs', 'specs.lock');
  const lock: Record<string, string> = JSON.parse(readFileSync(lockPath, 'utf8'));
  const outputs: { to: string; content: string }[] = [];
  for (const cap of specCaps(root, id)) {
    // 批准之后同一能力的规范被别的变更改过：拒绝，避免后归档者覆盖先归档者
    const now = currentSpecHash(root, cap);
    if ((approved.spec_base[cap] ?? null) !== now) {
      throw new DevflowError(`规范 ${cap} 在本变更批准后被修改过（可能有其他变更先归档了）`, `更新本变更的 delta 并重新批准：tenon approve ${id}`);
    }
    const curFile = join(root, dfOf(root), 'specs', cap, 'spec.md');
    const { delta, errors } = parseDelta(readFileSync(join(changeDir(root, id), 'specs', cap, 'spec.md'), 'utf8'));
    if (errors.length) throw new DevflowError(`delta 规范 ${cap} 有错误`, errors.map((e) => `${e.line}: ${e.message}`).join('\n'));
    const merged = mergeSpec(cap, existsSync(curFile) ? readFileSync(curFile, 'utf8') : null, delta);
    if (!merged.text) throw new DevflowError(`合并规范 ${cap} 失败`, merged.errors.join('\n'));
    outputs.push({ to: `${dfOf(root)}/specs/${cap}/spec.md`, content: merged.text });
    lock[`${cap}/spec.md`] = sha256(merged.text);
  }
  outputs.push({ to: `${dfOf(root)}/specs/specs.lock`, content: JSON.stringify(Object.fromEntries(Object.entries(lock).sort()), null, 2) + '\n' });

  const target = archiveTarget(root, id);
  if (existsSync(join(root, target))) throw new DevflowError(`归档目录已存在：${target}`);

  const run = runChecks(root, id);
  if (run.problem) throw new DevflowError('归档前的项目检查没有通过，未归档', run.problem);

  let actor = '';
  try {
    actor = git(root, ['config', 'user.name']).trim();
  } catch { /* 未配置 */ }
  if (!actor) throw new DevflowError('未配置 git user.name，无法记录归档人', 'git config user.name "<你的名字>"');
  if (by === 'agent') actor += '（Agent）';

  const dir = txDir(root, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const tx: Tx = {
    id, actor, guard: { worktree_hash: worktreeHash(root, id), approval_hash: hashFiles(root, reviewedFiles(root, id)) },
    checks: run.checks.map(({ name, exit, log_hash }) => ({ name, exit, log_hash })),
    evidence_ids: evidenceMatrix(root, id).flatMap((r) => (r.evidence_id ? [r.evidence_id] : [])),
    writes: [], move: { from: `${dfOf(root)}/changes/${id}`, to: target } };
  outputs.forEach((o, i) => {
    const staged = `${dfOf(root)}/runtime/tx/${id}/${i}`;
    writeFileSync(join(root, staged), o.content);
    tx.writes.push({ from: staged, to: o.to });
  });
  writeFileSync(txFile(root, id), JSON.stringify(tx, null, 2)); // 提交点：此后只能前滚
  return tx;
}

/** 人在确认时取消：提交点之前，直接丢弃事务目录 */
/** 归档前给人看的内容：检查结果、独立复核、全部验收证据（归档即认可）、将写入与移动的文件 */
export function archiveSummary(root: string, tx: Tx): string[] {
  const audit = currentAudit(root, tx.id);
  return [
    `变更：${tx.id}  归档人：${tx.actor}`,
    tx.checks?.length ? `检查：${tx.checks.map((c) => `✓ ${c.name}`).join('  ')}` : '检查：project.yaml 没有声明检查命令，已跳过',
    `独立复核：${audit ? `通过（${audit.reviewer}）${audit.summary}` : '无'}`,
    '验收证据（归档即认可以下全部内容）：',
    ...evidenceMatrix(root, tx.id).map((e) => `  ${e.task}/${e.acceptance} ${e.text}\n    ${e.basis ?? ''}${e.code_changed ? `\n    ! ${e.reason}` : ''}`),
    '将写入：',
    ...tx.writes.map((w) => `  ${w.to}`),
    `将移动：${tx.move.from} → ${tx.move.to}`,
  ];
}

export function discardArchive(root: string, id: string): void {
  rmSync(txDir(root, id), { recursive: true, force: true });
}

/** 按事务日志执行（或继续执行）剩余步骤 */
export function commitArchive(root: string, id: string): { target: string; specs: string[] } {
  const tx: Tx = JSON.parse(readFileSync(txFile(root, id), 'utf8'));
  if (existsSync(join(root, tx.move.from)) && tx.guard) {
    if (worktreeHash(root, id) !== tx.guard.worktree_hash || hashFiles(root, reviewedFiles(root, id)) !== tx.guard.approval_hash || evidenceIssues(root, id).length) {
      throw new DevflowError('归档确认或恢复期间代码、批准内容或证据变化，已停止', '恢复对应代码与证据后重跑；已部分写入的事务不能直接删除');
    }
  }
  for (const w of tx.writes) {
    if (!existsSync(join(root, w.from))) continue; // 已完成
    mkdirSync(dirname(join(root, w.to)), { recursive: true });
    renameSync(join(root, w.from), join(root, w.to)); // 同一文件系统内原子替换
  }
  // 先写归档事件再移动目录：目录已移动说明事件已写入
  if (existsSync(join(root, tx.move.from)) && !readEvents(root, id).some((e) => e.type === 'archived')) {
    appendEvent(root, id, { type: 'archived', at: new Date().toISOString(), actor: tx.actor, ...(tx.checks ? { checks: tx.checks, evidence_ids: tx.evidence_ids ?? [] } : {}) });
  }
  if (existsSync(join(root, tx.move.from))) {
    mkdirSync(dirname(join(root, tx.move.to)), { recursive: true });
    renameSync(join(root, tx.move.from), join(root, tx.move.to));
  }
  rmSync(txDir(root, id), { recursive: true, force: true });
  return { target: tx.move.to, specs: tx.writes.map((w) => w.to).filter((t) => t.endsWith('spec.md')) };
}

export function archive(root: string, id: string): { target: string; specs: string[] } {
  if (!pendingTx(root, id)) stageArchive(root, id);
  return commitArchive(root, id);
}
