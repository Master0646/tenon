// 内核公共部分：git、文件哈希、变更目录、事件日志
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import type { Dirent } from 'node:fs';
import {
  openSync, closeSync, writeFileSync, appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, renameSync, fsyncSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path';

// 数据目录：新项目用 .tenon/，改名前初始化的项目沿用 .devflow/。两个都在时拒绝，免得写进错的那个
export const DF_NEW = '.tenon';
export const DF_OLD = '.devflow';
export function dfOf(root: string): string {
  const fresh = existsSync(join(root, DF_NEW));
  const old = existsSync(join(root, DF_OLD));
  if (fresh && old) throw new DevflowError('项目里同时有 .tenon/ 和 .devflow/，无法确定用哪个', '保留一个：旧项目删掉空的 .tenon/，或把 .devflow/ 改名为 .tenon/（不要两个都留）');
  return old ? DF_OLD : DF_NEW;
}

export class DevflowError extends Error {
  hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.hint = hint;
  }
}

export interface Issue {
  level: 'error' | 'warn';
  file: string;
  message: string;
  hint?: string;
}

export function git(root: string, args: string[], env?: NodeJS.ProcessEnv, input?: string): string {
  return execFileSync('git', args, {
    cwd: root, env, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024,
  });
}

export function repoRoot(cwd: string): string {
  try {
    return git(cwd, ['rev-parse', '--show-toplevel']).trim();
  } catch {
    throw new DevflowError('当前目录不在 Git 仓库中', '在项目根目录运行 git init 后再试');
  }
}

export function headCommit(root: string): string {
  try {
    return git(root, ['rev-parse', 'HEAD']).trim();
  } catch {
    throw new DevflowError('仓库还没有任何提交', '先提交一次代码，再批准变更');
  }
}

export function requireInit(root: string): void {
  if (!existsSync(join(root, dfOf(root), 'project.yaml'))) {
    throw new DevflowError('项目尚未初始化 Tenon', '运行 tenon init');
  }
}

/** 目录下全部文件的相对路径（/ 分隔、已排序）；目录不存在时为空 */
export function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return (readdirSync(dir, { recursive: true, withFileTypes: true }) as Dirent[])
    .filter((d) => d.isFile())
    .map((d) => relative(dir, join(d.parentPath, d.name)).split(sep).join('/'))
    .sort();
}

/**
 * 仓库内某目录下 git 会跟踪的文件：已跟踪的，加上未被 .gitignore 等规则忽略的新文件。
 * 返回相对 relDir 的路径（/ 分隔、已排序），格式同 listFiles；已从磁盘删除的文件不返回。
 */
export function repoFiles(root: string, relDir: string): string[] {
  const out = git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', relDir]);
  const prefix = `${relDir.replace(/\/$/, '')}/`;
  return [...new Set(out.split('\0').filter((f) => f.startsWith(prefix) && existsSync(join(root, f))))]
    .map((f) => f.slice(prefix.length))
    .sort();
}

export const sha256 =(data: string | Buffer): string =>
  'sha256:' + createHash('sha256').update(data).digest('hex');

/** 多个文件（相对 root）合成一个哈希；路径参与哈希，改名也会使哈希变化 */
export function hashFiles(root: string, files: string[]): string {
  const h = createHash('sha256');
  for (const f of [...files].sort()) h.update(f + '\0').update(readFileSync(join(root, f))).update('\0');
  return 'sha256:' + h.digest('hex');
}

// ---------- 变更目录 ----------

export const CHANGE_ID = /^[a-z0-9][a-z0-9-]*$/;

export const changeRel = (root: string, id: string): string => `${dfOf(root)}/changes/${id}`;
export const changeDir = (root: string, id: string): string => join(root, changeRel(root, id));

export function requireChange(root: string, id: string | undefined): string {
  if (!id) throw new DevflowError('缺少变更 ID', '用法：devflow <命令> <change-id>');
  if (!CHANGE_ID.test(id) || !existsSync(changeDir(root, id))) {
    throw new DevflowError(`变更不存在：${id}`, '运行 tenon status 查看现有变更');
  }
  return id;
}

/** 变更归档后的目录（相对仓库根）：id 已以日期开头时不再加日期 */
export const archiveTarget = (root: string, id: string, date = new Date()): string =>
  `${dfOf(root)}/changes/archive/${/^\d{4}-\d{2}-\d{2}-/.test(id) ? id : `${date.toISOString().slice(0, 10)}-${id}`}`;

/** 进行中的变更（不含 archive） */
export function listChanges(root: string): string[] {
  const dir = join(root, dfOf(root), 'changes');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'archive')
    .map((d) => d.name)
    .sort();
}

/** 被审文件：变更目录下除事件日志外的全部文件，加上 project.yaml（防止批准后改弱验证命令）与关联的需求 md */
export function reviewedFiles(root: string, id: string): string[] {
  return [
    ...repoFiles(root, changeRel(root, id)).filter((f) => f !== 'events.jsonl' && !(changeSchema(root, id) === 2 && f === 'execution.md')).map((f) => `${changeRel(root, id)}/${f}`),
    `${dfOf(root)}/project.yaml`,
    ...changeRequirements(root, id),
  ];
}

// ---------- 需求文档 ----------

/** 需求目录名：同变更 ID，另允许 . 以便写章节号 */
export const REQUIREMENT_DIR = /^[a-z0-9][a-z0-9.-]*$/;
export const requirementsRel = (root: string): string => `${dfOf(root)}/requirements`;

/** change.yaml 的 requirement 原值规整成数组：不写为 []，写了单个字符串也接受，类型不对为 null */
export function requirementList(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return [];
  const list = typeof raw === 'string' ? [raw] : raw;
  return Array.isArray(list) && list.every((p) => typeof p === 'string') ? list : null;
}

/** 一条需求路径的问题；合法时为 null。合法：<数据目录>/requirements/ 下、.md、无 ..、文件存在 */
export function requirementProblem(root: string, p: string): string | null {
  if (p.split('/').includes('..') || !p.startsWith(`${requirementsRel(root)}/`) || !p.endsWith('.md')) {
    return `requirement 路径无效：${JSON.stringify(p)}（须为 ${requirementsRel(root)}/ 下的 .md 文件，不能含 ..）`;
  }
  return existsSync(join(root, p)) ? null : `requirement 文件不存在：${p}`;
}

/** 变更关联的合法需求 md（相对仓库根）；非法项由 validate 报错，这里跳过 */
export function changeRequirements(root: string, id: string): string[] {
  let m: any;
  try { m = parse(readFileSync(join(changeDir(root, id), 'change.yaml'), 'utf8')); } catch { return []; }
  return [...new Set(requirementList(m?.requirement) ?? [])].filter((p) => !requirementProblem(root, p));
}

/** 变更要修改的能力：specs/<cap>/spec.md */
export function specCaps(root: string, id: string): string[] {
  return repoFiles(root, `${changeRel(root, id)}/specs`)
    .filter((f) => /^[^/]+\/spec\.md$/.test(f))
    .map((f) => f.split('/')[0]);
}

export function currentSpecHash(root: string, cap: string): string | null {
  const f = join(root, dfOf(root), 'specs', cap, 'spec.md');
  return existsSync(f) ? sha256(readFileSync(f)) : null;
}

// ---------- 事件日志 ----------

export interface EvidenceRecord {
  type: 'evidence-recorded'; at: string; evidence_id: string; approval_id: string; worktree_hash: string;
  task: string; acceptance: string; kind: 'automated' | 'manual'; summary: string;
  artifacts: { path: string; hash: string }[]; verify_run?: string; check?: string; test?: string; assertion?: string;
  procedure?: string; expected?: string; observed?: string;
  /** 日志里的一行原文；quote_checked 表示记录时已在该次验证的日志中核对到它 */
  log_quote?: string; quote_checked?: boolean;
  /** 修 bug 时：临时撤掉修复后这条测试失败的那一行输出（实现者自报，复核时核对） */
  fails_without_fix?: string;
  /** 记录时验收条件的指纹；重新批准后指纹没变，这条证据继续有效 */
  condition_hash?: string;
  /** v2 evidence protocol metadata. Older events omit these fields and remain readable. */
  evidence_version?: 2;
  content_hash?: string;
  scope_version?: 1;
  scope_paths?: string[];
  scope_hash?: string;
  scope_policy_hash?: string;
}

export type DevflowEvent =
  | { type: 'approved'; at: string; actor: string; hash: string; base_commit: string; spec_base: Record<string, string | null>; approval_id?: string; snapshot_hash?: string; base_commits?: Record<string, string>; decisions?: { question: string; answer: string; reason?: string }[]; via?: 'review' | 'cli'; worktree_base?: Record<string, string | null> }
  | { type: 'apply-started'; at: string; head: string; approval_id?: string }
  | { type: 'task-done'; at: string; task: string; approval_id?: string; worktree_hash?: string; completion_version?: 2; task_contract_hash?: string; task_scope_hash?: string }
  | { type: 'verified'; at: string; diff_hash: string; result: 'pass' | 'fail' | 'unknown'; checks: { name: string; exit: number | null; log_hash?: string; quiet?: boolean }[]; run_id?: string; approval_id?: string; inputs?: string[]; scope_version?: 1; scope_hash?: string; scope_policy_hash?: string; scope_reason?: string }
  | EvidenceRecord
  | { type: 'evidence-confirmed'; at: string; evidence_id: string; approval_id: string; worktree_hash: string; actor: string }
  | { type: 'evidence-confirmed-batch'; at: string; approval_id: string; worktree_hash: string; actor: string; evidence_ids: string[]; evidence?: { evidence_id: string; worktree_hash: string; content_hash?: string }[] }
  /** 独立复核：另一个会话或子代理拿需求、验收条件和改动复核的结论，只对记录时的代码有效 */
  | { type: 'audited'; at: string; worktree_hash: string; verdict: 'pass' | 'fail'; reviewer: string; summary: string; findings: string[] }
  /** checks：归档前运行的 project.yaml 检查；evidence_ids：归档时一并认可的验收证据 */
  | { type: 'archived'; at: string; actor: string; checks?: { name: string; exit: number | null; log_hash: string }[]; evidence_ids?: string[] };

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function eventError(ev: any): string | null {
  if (!ev || typeof ev !== 'object' || !isStr(ev.at)) return '缺少 type 或 at 字段';
  switch (ev.type) {
    case 'approved':
      return isStr(ev.actor) && isStr(ev.hash) && isStr(ev.base_commit) && ev.spec_base && typeof ev.spec_base === 'object'
        ? null : 'approved 事件字段不完整';
    case 'apply-started':
      return isStr(ev.head) ? null : 'apply-started 事件缺少 head';
    case 'task-done':
      return isStr(ev.task) ? null : 'task-done 事件缺少 task';
    case 'verified':
      return isStr(ev.diff_hash) && ['pass', 'fail', 'unknown'].includes(ev.result) && Array.isArray(ev.checks)
        ? null : 'verified 事件字段不完整';
    case 'evidence-recorded':
      return [ev.evidence_id, ev.approval_id, ev.worktree_hash, ev.task, ev.acceptance].every(isStr) && ['automated', 'manual'].includes(ev.kind) && isStr(ev.summary) && Array.isArray(ev.artifacts) && ev.artifacts.every((a: any) => a && isStr(a.path) && isStr(a.hash)) ? null : 'evidence-recorded 字段不完整';
    case 'evidence-confirmed':
      return [ev.evidence_id, ev.approval_id, ev.worktree_hash, ev.actor].every(isStr) ? null : 'evidence-confirmed 字段不完整';
    case 'evidence-confirmed-batch':
      return [ev.approval_id, ev.worktree_hash, ev.actor].every(isStr) && Array.isArray(ev.evidence_ids) && ev.evidence_ids.length > 0 &&
        ev.evidence_ids.every(isStr) && new Set(ev.evidence_ids).size === ev.evidence_ids.length ? null : 'evidence-confirmed-batch 字段不完整';
    case 'audited':
      return [ev.worktree_hash, ev.reviewer, ev.summary].every(isStr) && ['pass', 'fail'].includes(ev.verdict) && Array.isArray(ev.findings) && ev.findings.every(isStr)
        ? null : 'audited 事件字段不完整';
    case 'archived':
      return isStr(ev.actor) ? null : 'archived 事件缺少 actor';
    default:
      return `未知事件类型：${String(ev.type)}`;
  }
}

const EVENT_HINT = '事件日志只能由 tenon 命令追加，不要手改；用 git restore 恢复该文件';

export function parseEvents(text: string, label: string): DevflowEvent[] {
  const out: DevflowEvent[] = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let ev: unknown;
    try {
      ev = JSON.parse(line);
    } catch {
      throw new DevflowError(`${label}:${i + 1} 不是合法的 JSON`, EVENT_HINT);
    }
    const err = eventError(ev);
    if (err) throw new DevflowError(`${label}:${i + 1} ${err}`, EVENT_HINT);
    out.push(ev as DevflowEvent);
  });
  return out;
}

const eventsFile = (root: string, id: string): string => join(changeDir(root, id), 'events.jsonl');

export function readEvents(root: string, id: string): DevflowEvent[] {
  const f = eventsFile(root, id);
  return existsSync(f) ? parseEvents(readFileSync(f, 'utf8'), `${changeRel(root, id)}/events.jsonl`) : [];
}

export function appendEvent(root: string, id: string, ev: DevflowEvent): void {
  const err = eventError(ev);
  if (err) throw new DevflowError(`内部错误：${err}`);
  appendFileSync(eventsFile(root, id), JSON.stringify(ev) + '\n');
}

/** 原子追加事件。读者只会看到原文件或包含完整事件的新文件。 */
export function appendEventsAtomic(root: string, id: string, events: DevflowEvent[]): void {
  if (!events.length) return;
  for (const ev of events) {
    const err = eventError(ev);
    if (err) throw new DevflowError(`内部错误：${err}`);
  }
  const target = eventsFile(root, id);
  const before = existsSync(target) ? readFileSync(target) : Buffer.alloc(0);
  const payload = Buffer.concat([before, Buffer.from(events.map((ev) => JSON.stringify(ev) + '\n').join(''))]);
  const temporary = `${target}.tmp-${process.pid}-${Date.now()}`;
  let fd: number | undefined;
  try {
    fd = openSync(temporary, 'wx');
    writeFileSync(fd, payload);
    fsyncSync(fd);
    closeSync(fd); fd = undefined;
    renameSync(temporary, target);
  } catch (e) {
    if (fd !== undefined) closeSync(fd);
    rmSync(temporary, { force: true });
    throw e;
  }
}

// ---------- git 状态 ----------

/** base..HEAD 之间改动过、且落在 globs 内的文件 */
export function changedPaths(root: string, base: string, globs: string[]): string[] {
  if (!globs.length) return [];
  return git(root, ['diff', '--name-only', base, 'HEAD', '--', ...globs.map((g) => `:(glob)${g}`)])
    .split('\n').filter(Boolean);
}

/** project.yaml 的 code_roots：代码所在的 Git 仓库（相对本仓库根，可以是兄弟目录）。未声明时为 null */
export function codeRoots(root: string): string[] | null {
  let p: any;
  try { p = parse(readFileSync(join(root, dfOf(root), 'project.yaml'), 'utf8')); } catch { return null; }
  const list = p?.code_roots;
  return Array.isArray(list) && list.length && list.every((r: unknown) => typeof r === 'string' && r.trim()) ? list : null;
}

/** path 属于哪个 code_root（最长前缀）；不属于任何一个时为 null。rest 是去掉前缀后的仓库内路径 */
export function rootOf(root: string, path: string): { rel: string; rest: string } | null {
  const hit = (codeRoots(root) ?? []).map((r) => r.replace(/\/+$/, '')).filter((r) => path.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)[0];
  return hit ? { rel: hit, rest: path.slice(hit.length + 1) } : null;
}

/** 把影响路径按仓库分组：本仓库的键是 '.'，代码仓库的键是它在 code_roots 里的写法，值是仓库内的 glob */
export function splitPaths(root: string, globs: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of globs) {
    const hit = rootOf(root, g);
    const key = hit?.rel ?? '.';
    out.set(key, [...(out.get(key) ?? []), hit?.rest ?? g]);
  }
  return out;
}

/** project.yaml 的 stale_hours：已批准或已开工的变更多久没有新记录算停滞。默认 24 */
export function staleLimit(root: string): number {
  try {
    const n = parse(readFileSync(join(root, dfOf(root), 'project.yaml'), 'utf8'))?.stale_hours;
    return typeof n === 'number' && n > 0 ? n : 24;
  } catch { return 24; }
}

/** 变更 change.yaml 里的 affected_paths；读不到时为空 */
function affectedGlobs(root: string, id: string): string[] {
  try {
    const list = parse(readFileSync(join(changeDir(root, id), 'change.yaml'), 'utf8'))?.affected_paths;
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string' && p.trim() !== '') : [];
  } catch { return []; }
}

const globSpecs = (globs: string[]): string[] => globs.map((g) => `:(glob)${g}`);

/**
 * 代码内容哈希：已跟踪的文件，加上变更 id 的 affected_paths 内未跟踪的文件。
 * 影响路径以外的临时文件（如工具配置）不算，删掉它不会让复核与证据作废。
 * 未声明 code_roots 时是本仓库的工作树哈希；声明后只算列出的仓库：
 * 代码在兄弟仓库时改动能被发现，本仓库里的文档改动也不再让验证失效。
 */
export function worktreeHash(root: string, id?: string): string {
  const roots = codeRoots(root);
  const groups = splitPaths(root, id ? affectedGlobs(root, id) : []);
  if (!roots) return 'git-tree:' + treeHash(root, groups.get('.') ?? [], objectStore(root));
  const h = createHash('sha256');
  for (const rel of [...roots].sort()) {
    let tree: string;
    try { tree = treeHash(resolve(root, rel), groups.get(rel.replace(/\/+$/, '')) ?? [], objectStore(root)); }
    catch { throw new DevflowError(`code_roots 中的 ${rel} 不是可用的 Git 仓库`, `检查 ${dfOf(root)}/project.yaml；路径相对本仓库根目录`); }
    h.update(rel + '\0' + tree + '\0');
  }
  // shortcut: code_roots 下只存合成哈希，changedSince 列不出文件；需要时在 runtime 里记下每个仓库的树
  return 'git-trees:' + h.digest('hex');
}

/**
 * 算哈希时写出的树和文件对象留在数据目录的 runtime/objects（已 gitignore），之后能对比出改了哪些文件。
 * 原对象库只读引用：Codex 沙箱里 .git 不可写。
 * shortcut: 每个不同的工作树状态都会留下改动文件的对象，不做清理；占用变大时在归档后 prune
 */
function objectStore(root: string): string {
  const dir = join(root, dfOf(root), 'runtime', 'objects');
  mkdirSync(dir, { recursive: true });
  return dir;
}

function storeEnv(repo: string, store: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const objects = resolve(repo, git(repo, ['rev-parse', '--git-path', 'objects']).trim());
  return {
    ...process.env, ...extra, GIT_OBJECT_DIRECTORY: store,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: [objects, process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES].filter(Boolean).join(delimiter),
  };
}

/**
 * 一个仓库的代码内容哈希（排除数据目录，遵守 .gitignore）：已跟踪文件的当前内容，加上 globs 内的未跟踪文件。
 * 用临时索引 + write-tree 得到 git 树哈希：不受文件是否暂存、是否已提交影响。
 */
function treeHash(root: string, globs: string[], store: string): string {
  const tmp = mkdtempSync(join(tmpdir(), 'tenon-idx-'));
  const index = join(tmp, 'index');
  const real = resolve(root, git(root, ['rev-parse', '--git-path', 'index']).trim());
  if (existsSync(real)) copyFileSync(real, index); // 复用 stat 缓存，避免大仓库全量重算
  const env = storeEnv(root, store, { GIT_INDEX_FILE: index });
  try {
    git(root, ['add', '-u', '--', '.'], env);
    const untracked = globs.length ? git(root, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...globSpecs(globs)], env) : '';
    if (untracked) git(root, ['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'], env, untracked);
    git(root, ['rm', '-r', '--cached', '-q', '--ignore-unmatch', '--', dfOf(root)], env);
    return git(root, ['write-tree'], env).trim();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * 记录 recorded 哈希之后改动过的文件（仓库内路径）；给了 globs 时只列其中的。
 * 列不出来（code_roots 的合成哈希、旧版本记录的树已不在）时为 null。
 */
export function changedSince(root: string, recorded: string, current: string, globs: string[] = []): string[] | null {
  if (recorded === current) return [];
  const tree = (h: string) => (/^git-tree:[0-9a-f]+$/.test(h) ? h.slice('git-tree:'.length) : null);
  const [a, b] = [tree(recorded), tree(current)];
  if (!a || !b) return null;
  try {
    return git(root, ['diff-tree', '-r', '--name-only', '--no-renames', a, b, ...(globs.length ? ['--', ...globSpecs(globs)] : [])], storeEnv(root, objectStore(root)))
      .split('\n').filter(Boolean);
  } catch { return null; }
}

/** 文件清单的简短写法：最多 n 个，其余写"等 N 个" */
export function fileList(files: string[], n = 3): string {
  return files.length > n ? `${files.slice(0, n).join('、')} 等 ${files.length} 个文件` : files.join('、');
}

export function changeSchema(root: string, id: string): number {
  try { return parse(readFileSync(join(changeDir(root, id), 'change.yaml'), 'utf8'))?.schema_version ?? 1; }
  catch { return 1; }
}

/**
 * 已标记完成的任务。v2：本轮批准内标记的都算（之后改代码不作废）；更早批准下的记录在代码没变时沿用
 * （验收证据是否仍有效由调用方另查）。v1 只认本轮批准内的记录。
 */
export function doneTasks(root: string, id: string, hash?: string): Set<string> {
  const cycle = approvalCycle(root, id);
  if (changeSchema(root, id) === 2) {
    const current = hash ?? worktreeHash(root, id);
    return new Set(readEvents(root, id).flatMap((e) => (e.type === 'task-done' && (e.approval_id === cycle.approval_id || e.worktree_hash === current) ? [e.task] : [])));
  }
  return new Set(cycle.events.flatMap((e) => (e.type === 'task-done' && (!e.approval_id || e.approval_id === cycle.approval_id) ? [e.task] : [])));
}

/** v2 task-done records that mean implementation/self-check completion. */
export function implementedTasks(root: string, id: string, hash?: string): Set<string> {
  if (changeSchema(root, id) !== 2) return doneTasks(root, id, hash);
  const cycle = approvalCycle(root, id);
  const current = hash ?? worktreeHash(root, id);
  return new Set(readEvents(root, id).flatMap((e) =>
    e.type === 'task-done' && (e.approval_id === cycle.approval_id || e.worktree_hash === current) && (e.completion_version === 2 || e.completion_version === undefined) ? [e.task] : []));
}

/** 本轮批准后、针对当前代码的最近一次独立复核；记录后代码改过就没有 */
export function currentAudit(root: string, id: string, hash?: string): Extract<DevflowEvent, { type: 'audited' }> | undefined {
  const current = hash ?? worktreeHash(root, id);
  return approvalCycle(root, id).events.findLast((e): e is Extract<DevflowEvent, { type: 'audited' }> => e.type === 'audited' && e.worktree_hash === current);
}

export function approvalCycle(root: string, id: string) {
  const all = readEvents(root, id);
  const index = all.findLastIndex((e) => e.type === 'approved');
  const approved = index >= 0 ? all[index] as Extract<DevflowEvent, {type: 'approved'}> : undefined;
  return { approved, approval_id: approved?.approval_id ?? `legacy:${index}`, events: index < 0 ? [] : all.slice(index + 1) };
}

export function withWorktreeLock<T>(root: string, action: () => T): T {
  requireInit(root); // 未初始化的仓库里不要凭空建出数据目录
  // 锁放在数据目录的 runtime/（已 gitignore，每个 worktree 一份），不放 .git：Codex 沙箱里 .git 不可写
  const path = join(root, dfOf(root), 'runtime', 'tenon.lock');
  let fd: number;
  try { mkdirSync(dirname(path), { recursive: true }); fd = openSync(path, 'wx'); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw new DevflowError('无法创建工作树锁，请检查数据目录写权限', path);
    throw new DevflowError('当前工作树有状态改变命令持锁', `检查 ${path} 的进程信息；仅在确认进程已退出后删除锁文件`);
  }
  const release = () => { closeSync(fd); rmSync(path, { force: true }); };
  try {
    writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    const result = action();
    if (result instanceof Promise) return result.finally(release) as T;
    release();
    return result;
  } catch (e) { release(); throw e; }
}
