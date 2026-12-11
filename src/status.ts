// 派生状态与批准：状态不落盘，每次由 变更文件 + 事件日志 + git 现算
import { existsSync, readFileSync, readdirSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { evidenceIssues, evidenceMatrix } from './evidence.ts';
import {
  dfOf, DevflowError, appendEvent, parseEvents, changedPaths, currentSpecHash, git, hashFiles, headCommit, readEvents,
  requireChange, requireInit, reviewedFiles, specCaps, worktreeHash, changeSchema, approvalCycle, doneTasks, implementedTasks, sha256, codeRoots, splitPaths, staleLimit, currentAudit, changedSince, fileList, type DevflowEvent,
} from './core.ts';
import { loadChangeMeta, loadTasks, validateChange } from './validate.ts';
import { isWaiting } from './feedback.ts';

export interface ArchivedChange { id: string; status: 'archived'; archived_at: string | null }

/** changes/archive/ 下的已归档变更；归档时间取事件日志最后一条 archived 事件 */
export function listArchived(root: string): ArchivedChange[] {
  const dir = join(root, dfOf(root), 'changes', 'archive');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().map((id) => {
    let at: string | null = null;
    try {
      const ev = parseEvents(readFileSync(join(dir, id, 'events.jsonl'), 'utf8'), id).findLast((e) => e.type === 'archived');
      at = ev?.at ?? null;
    } catch { /* 日志缺失或损坏：时间未知 */ }
    return { id, status: 'archived' as const, archived_at: at };
  });
}

export type Status = 'draft' | 'rebase_required' | 'approved' | 'applying' | 'needs_fix' | 'ready_to_archive' | 'archived';

export interface ChangeStatus {
  id: string;
  status: Status;
  reason: string;
  tasks: { done: number; total: number; implemented?: number };
  /** tasks-left：任务没做完或验收证据缺失、失效；audit：等待独立复核，或复核未通过（needs_fix） */
  stage?: 'tasks-left' | 'audit';
}

type Of<T extends DevflowEvent['type']> = Extract<DevflowEvent, { type: T }>;
const lastOf = <T extends DevflowEvent['type']>(ev: DevflowEvent[], type: T): Of<T> | undefined =>
  ev.findLast((e): e is Of<T> => e.type === type);

export function deriveStatus(root: string, id: string): ChangeStatus {
  const ev = readEvents(root, id);
  const taskIds = loadTasks(root, id).map((t) => t.id);
  const cycle = approvalCycle(root, id);
  const v2 = changeSchema(root, id) === 2;
  const implemented = v2 ? implementedTasks(root, id) : doneTasks(root, id);
  const tasks = { done: taskIds.filter((t) => implemented.has(t) && (!v2 || !evidenceIssues(root, id, t).length)).length, total: taskIds.length, ...(v2 ? { implemented: taskIds.filter((t) => implemented.has(t)).length } : {}) };
  const r = (status: Status, reason: string): ChangeStatus => ({ id, status, reason, tasks });

  if (ev.some((e) => e.type === 'archived')) return r('archived', '已归档');

  const ok = lastOf(ev, 'approved');
  if (!ok) return r('draft', '尚未批准');
  if (ok.hash !== hashFiles(root, reviewedFiles(root, id))) {
    // 写明改了哪些文件；规范基线也变了时点出起因（多半是另一个变更归档改了规范）
    const diff = approvalDiff(root, id);
    const specs = specCaps(root, id).filter((cap) => (ok.spec_base[cap] ?? null) !== currentSpecHash(root, cap));
    const why = [diff.files.length ? `改了 ${fileList(diff.files.map((f) => f.path))}` : '', specs.length ? `起因：规范 ${specs.join('、')} 在批准后被改（通常是另一个变更归档）` : ''].filter(Boolean);
    return r('draft', `批准后被审文件或 project.yaml 有改动，需要重新批准${why.length ? `：${why.join('；')}` : ''}`);
  }

  const snapshotErrors = snapshotIssues(root, id);
  if (snapshotErrors.length) return r('needs_fix', snapshotErrors.join('；'));
  for (const cap of specCaps(root, id)) {
    if ((ok.spec_base[cap] ?? null) !== currentSpecHash(root, cap)) return r('rebase_required', `规范 ${cap} 在批准后变化，需要更新 delta 并重新批准`);
  }

  // 开工只认最近一次批准之后的记录：重新批准意味着方案变了
  const after = cycle.events.filter((e) => ('approval_id' in e && e.approval_id === cycle.approval_id) || (!v2 && (!('approval_id' in e) || !e.approval_id)));
  if (!lastOf(after, 'apply-started')) {
    const { moved: groups, problem } = movedSinceApproval(root, id, ok);
    if (problem) return r('rebase_required', problem);
    const moved = groups.flatMap((m) => m.files.map((f) => (m.rel === '.' ? f : `${m.rel}/${f}`)));
    return moved.length
      ? r('rebase_required', `批准后有提交改动了影响路径：${moved.slice(0, 5).join(', ')}${moved.length > 5 ? ' …' : ''}`)
      : r('approved', '已批准，可以开工');
  }

  if (v2 && (tasks.implemented ?? 0) < tasks.total) return { ...r('applying', `还有 ${tasks.total - (tasks.implemented ?? 0)} 个任务未实现完成`), stage: 'tasks-left' };
  if (tasks.done < tasks.total) return { ...r('applying', `还有 ${tasks.total - tasks.done} 个任务未完成或验收证据失效`), stage: 'tasks-left' };
  if (v2) {
    const rows = evidenceMatrix(root, id);
    const blockers = rows.filter((row) => ['missing', 'stale', 'invalid'].includes(row.status));
    if (blockers.length) return { ...r('applying', `还有 ${blockers.length} 条验收证据缺失或无效`), stage: 'tasks-left' };
  }
  // 独立复核通过才能归档
  const hash = worktreeHash(root, id);
  const audit = currentAudit(root, id, hash);
  if (!audit) {
    // 复核过、之后又改了代码：点名改了哪些文件，方便判断是不是误删了临时文件
    const old = cycle.events.findLast((e) => e.type === 'audited');
    const files = old ? changedSince(root, old.worktree_hash, hash) : null;
    const why = !old ? '' : files?.length ? `；复核后改过 ${fileList(files)}，需要重新复核` : '；复核后代码有改动，需要重新复核';
    return { ...r('applying', `${v2 ? '任务与验收证据齐全' : '任务已完成'}，等待独立复核${why}`), stage: 'audit' };
  }
  if (audit.verdict === 'fail') return { ...r('needs_fix', `独立复核未通过：${audit.summary}`), stage: 'audit' };
  return r('ready_to_archive', `独立复核已通过（${audit.reviewer}），可以归档`);
}

/**
 * 批准后、开工前有提交改动了影响路径：按仓库给出基线和被改的文件（仓库内路径）。
 * 本仓库用 base_commit，代码仓库用批准时记下的 base_commits（旧批准没有记，跳过）。基线已不在历史中时给 problem。
 */
export function movedSinceApproval(root: string, id: string, ok: Of<'approved'>): { moved: { rel: string; base: string; files: string[] }[]; problem?: string } {
  const moved: { rel: string; base: string; files: string[] }[] = [];
  for (const [rel, globs] of splitPaths(root, loadChangeMeta(root, id)?.affected_paths ?? [])) {
    const base = rel === '.' ? ok.base_commit : ok.base_commits?.[rel];
    if (!base) continue;
    try {
      // 批准时已在工作区、提交内容与当时一致的文件不算批准后的改动
      const files = changedPaths(resolve(root, rel), base, globs).filter((f) => !(`${rel}/${f}` in (ok.worktree_base ?? {})) || ok.worktree_base![`${rel}/${f}`] !== blobAt(resolve(root, rel), f));
      if (files.length) moved.push({ rel, base, files });
    } catch {
      return { moved, problem: `批准时的基线提交 ${base.slice(0, 7)} 已不在${rel === '.' ? '当前' : ` ${rel} 的`}历史中` };
    }
  }
  return { moved };
}

/** 已批准或已开工的变更距最后一条事件的小时数；没超过 stale_hours（默认 24）或不适用时为 null */
export function staleHours(root: string, id: string, st: ChangeStatus): number | null {
  const last = readEvents(root, id).at(-1)?.at;
  if (!last || !['approved', 'applying', 'needs_fix'].includes(st.status)) return null;
  const hours = (Date.now() - Date.parse(last)) / 3_600_000;
  return hours > staleLimit(root) ? Math.floor(hours) : null;
}
export const staleText = (hours: number): string => (hours < 48 ? `停滞 ${hours} 小时` : `停滞 ${Math.floor(hours / 24)} 天`);

/** 这个变更现在轮到人做什么；不需要人时为 null。status 与审查台首页共用。归档由 Agent 在复核通过后做 */
export function humanTodo(root: string, id: string, st: ChangeStatus): string | null {
  if (st.status === 'draft' || st.status === 'rebase_required') return '待你批准';
  return idle(root, id, st) ? `Agent 已停下：回到对话让它${st.status === 'approved' ? '开工' : '归档'}` : null;
}

/** 已批准待开工、复核通过待归档时 Agent 是否已停下：没有 tenon wait 在等，最后一条记录超过 30 分钟（与 wait 默认超时一致） */
function idle(root: string, id: string, st: ChangeStatus): boolean {
  if (st.status !== 'approved' && st.status !== 'ready_to_archive') return false;
  const last = readEvents(root, id).at(-1)?.at;
  return !!last && Date.now() - Date.parse(last) > 30 * 60_000 && !isWaiting(root, id);
}

/** 审查台首页的工作节点：流程走到哪一步；human 为真表示轮到人操作 */
export function workNode(root: string, id: string, st: ChangeStatus): { label: string; human: boolean } {
  const agent = (label: string) => ({ label, human: false });
  const progress = `实现中（任务 ${st.tasks.done}/${st.tasks.total}）`;
  switch (st.status) {
    case 'draft': return validateChange(root, id, true).some((i) => i.level === 'error') ? agent('写方案中') : { label: '待你批准', human: true };
    case 'rebase_required': return { label: '待你批准', human: true };
    case 'approved': return idle(root, id, st) ? { label: '等你叫 Agent 开工', human: true } : agent('待开工');
    case 'applying':
      if (st.stage === 'audit') return agent('复核中');
      return agent(st.tasks.implemented !== undefined && st.tasks.implemented === st.tasks.total ? '补证据中' : progress);
    case 'needs_fix': return agent('修复中');
    // 复核已通过：Agent 更新知识页后归档
    case 'ready_to_archive': return idle(root, id, st) ? { label: '等你叫 Agent 归档', human: true } : agent('归档准备中');
    default: return agent('已归档');
  }
}

/** HEAD 里这个文件的 blob 哈希；不存在时为 null */
function blobAt(repo: string, file: string): string | null {
  try { return git(repo, ['rev-parse', `HEAD:${file}`]).trim(); } catch { return null; }
}

/** 批准时影响路径内未提交的改动：键为「仓库/路径」，值为工作区内容的 blob 哈希（已删除为 null） */
function dirtyAffected(root: string, id: string): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [rel, globs] of splitPaths(root, loadChangeMeta(root, id)?.affected_paths ?? [])) {
    if (!globs.length) continue;
    const repo = resolve(root, rel);
    const spec = globs.map((g) => `:(glob)${g}`);
    const files = [...git(repo, ['diff', '--name-only', 'HEAD', '--', ...spec]).split('\n'), ...git(repo, ['ls-files', '--others', '--exclude-standard', '--', ...spec]).split('\n')].filter(Boolean);
    for (const f of files) out[`${rel}/${f}`] = existsSync(join(repo, f)) ? git(repo, ['hash-object', '--', f]).trim() : null;
  }
  return out;
}

/** 计算批准事件（不写入）。CLI 先展示给人确认，确认后再调用 approve */
export function prepareApproval(root: string, id: string): Of<'approved'> {
  requireInit(root);
  requireChange(root, id);
  const errors = validateChange(root, id, true).filter((i) => i.level === 'error');
  if (errors.length) throw new DevflowError(`变更校验有 ${errors.length} 个错误，不能批准`, `运行 tenon validate ${id} 查看`);
  const st = deriveStatus(root, id);
  if (st.status !== 'draft' && st.status !== 'rebase_required') {
    throw new DevflowError(`当前状态为 ${st.status}，不需要批准`, st.reason);
  }
  let actor = '';
  try {
    actor = git(root, ['config', 'user.name']).trim();
  } catch { /* 未配置 */ }
  if (!actor) throw new DevflowError('未配置 git user.name，无法记录批准人', 'git config user.name "<你的名字>"');
  const roots = codeRoots(root);
  return {
    type: 'approved',
    at: new Date().toISOString(),
    actor,
    hash: hashFiles(root, reviewedFiles(root, id)),
    base_commit: headCommit(root),
    // 没有提交的代码仓库在这里报错：没有基线就无法发现批准后的改动
    ...(roots ? { base_commits: Object.fromEntries(roots.map((r) => [r.replace(/\/+$/, ''), headCommit(resolve(root, r))])) } : {}),
    spec_base: Object.fromEntries(specCaps(root, id).map((c) => [c, currentSpecHash(root, c)])),
    worktree_base: dirtyAffected(root, id),
  };
}

/** 写入批准；expectHash 用于确认"人看到的"与"写入的"是同一份内容 */
export function approve(root: string, id: string, expectHash?: string, decisions?: { question: string; answer: string; reason?: string }[], via?: 'review' | 'cli'): Of<'approved'> {
  const ev = prepareApproval(root, id);
  if (decisions?.length) ev.decisions = decisions;
  // 记下从哪条路径批准，事后查拍板为何是这个结论时用
  if (via) ev.via = via;
  if (expectHash && ev.hash !== expectHash) {
    throw new DevflowError('确认期间被审文件发生了变化，已取消批准', `重新运行 tenon approve ${id}`);
  }
  {
    const approvalId = randomUUID();
    const files = reviewedFiles(root, id).sort().map((path) => ({ path, content: readFileSync(join(root, path)).toString('base64') }));
    const captured = createHash('sha256');
    for (const f of files) captured.update(f.path + '\0').update(Buffer.from(f.content, 'base64')).update('\0');
    if ('sha256:' + captured.digest('hex') !== ev.hash) throw new DevflowError('保存快照期间被审文件发生变化，请重新批准');
    const snapshot = JSON.stringify({ schema_version: 1, files });
    if (hashFiles(root, reviewedFiles(root, id)) !== ev.hash) throw new DevflowError('保存快照期间被审文件发生变化，请重新批准');
    const target = snapshotFile(root, id, approvalId);
    const temporary = `${dirname(target)}.tmp-${randomUUID()}`;
    mkdirSync(temporary, { recursive: true });
    try {
      writeFileSync(join(temporary, 'snapshot.json'), snapshot);
      mkdirSync(dirname(dirname(target)), { recursive: true });
      renameSync(temporary, dirname(target));
    } finally { rmSync(temporary, { recursive: true, force: true }); }
    ev.approval_id = approvalId;
    ev.snapshot_hash = sha256(snapshot);
    if (hashFiles(root, reviewedFiles(root, id)) !== ev.hash) throw new DevflowError('保存快照期间被审文件发生变化，请重新批准');
  }
  appendEvent(root, id, ev);
  return ev;
}

/** 每个待拍板事项的结论：人在审查台选的（可带理由），或未作答时的推荐项 */
export function decisionAnswers(root: string, id: string): { question: string; answer: string; by: 'human' | 'recommend'; reason?: string }[] {
  const picked = approvalCycle(root, id).approved?.decisions ?? [];
  return (loadChangeMeta(root, id)?.decisions ?? []).map((d) => {
    const hit = picked.find((p) => p.question === d.question && d.options.includes(p.answer));
    return hit ? { question: d.question, answer: hit.answer, by: 'human' as const, ...(hit.reason ? { reason: hit.reason } : {}) } : { question: d.question, answer: d.recommend, by: 'recommend' as const };
  });
}

interface SnapshotFile { path: string; content: string }
const snapshotFile = (root: string, id: string, approvalId: string) => join(root, dfOf(root), 'reviews', id, approvalId, 'snapshot.json');

function readSnapshot(root: string, id: string): SnapshotFile[] | null {
  const approved = approvalCycle(root, id).approved;
  if (!approved) return null;
  if (!approved.approval_id || !/^[0-9a-f-]{36}$/.test(approved.approval_id) || !approved.snapshot_hash) {
    if (changeSchema(root, id) === 2) throw new Error('缺少批准快照记录');
    return null;
  }
  const text = readFileSync(snapshotFile(root, id, approved.approval_id), 'utf8');
  if (sha256(text) !== approved.snapshot_hash) throw new Error('批准快照哈希不一致');
  const snapshot = JSON.parse(text);
  if (snapshot.schema_version !== 1 || !Array.isArray(snapshot.files)) throw new Error('批准快照格式错误');
  const seen = new Set<string>();
  const hash = createHash('sha256');
  const files: SnapshotFile[] = snapshot.files;
  for (const f of files) {
    if (!f || typeof f.path !== 'string' || f.path.startsWith('/') || f.path.split('/').includes('..') || seen.has(f.path) || typeof f.content !== 'string') throw new Error('批准快照文件清单无效');
    seen.add(f.path);
    const data = Buffer.from(f.content, 'base64');
    if (data.toString('base64') !== f.content) throw new Error('批准快照内容编码无效');
    hash.update(f.path + '\0').update(data).update('\0');
  }
  if ('sha256:' + hash.digest('hex') !== approved.hash) throw new Error('批准快照与批准内容不一致');
  return files;
}

export function snapshotIssues(root: string, id: string): string[] {
  try { readSnapshot(root, id); return []; }
  catch (e) { return [`批准快照缺失或损坏，请从 Git 恢复：${e instanceof Error ? e.message : String(e)}`]; }
}

export function approvalDiff(root: string, id: string): { available: boolean; reason?: string; files: { path: string; before: string | null; after: string | null }[] } {
  let old: SnapshotFile[] | null;
  try { old = readSnapshot(root, id); }
  catch (e) { return { available: false, reason: String(e), files: [] }; }
  if (!old) return { available: false, reason: '没有上次批准快照，无法还原批准全文', files: [] };
  const before = new Map(old.map((f) => [f.path, Buffer.from(f.content, 'base64').toString('utf8')]));
  const current = reviewedFiles(root, id);
  const files = [...new Set([...before.keys(), ...current])].sort().map((path) => ({
    path, before: before.get(path) ?? null,
    after: current.includes(path) ? readFileSync(join(root, path), 'utf8') : null,
  })).filter((f) => f.before !== f.after);
  return { available: true, files };
}
