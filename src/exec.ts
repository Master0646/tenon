// 执行阶段：apply --start、task done（§5.3）。项目检查在归档时运行（archive.ts）
import { DevflowError, approvalCycle, changeSchema, doneTasks, implementedTasks, listChanges, sha256, appendEvent, headCommit, readEvents, requireChange, requireInit, worktreeHash, type DevflowEvent } from './core.ts';
import { evidenceIssues } from './evidence.ts';
import { deriveStatus, type Status } from './status.ts';
import { loadTasks } from './validate.ts';

function requireStatus(root: string, id: string, allowed: Status[], action: string) {
  const st = deriveStatus(root, id);
  if (!allowed.includes(st.status)) {
    throw new DevflowError(`当前状态为 ${st.status}，不能${action}`, st.reason);
  }
  return st;
}

export function applyStart(root: string, id: string): DevflowEvent {
  requireInit(root);
  requireChange(root, id);
  requireStatus(root, id, ['approved'], '开工');
  if (changeSchema(root, id) === 2) {
    const other = listChanges(root).filter((c) => c !== id).find((c) => ['applying', 'needs_fix', 'ready_to_archive'].includes(deriveStatus(root, c).status));
    if (other) throw new DevflowError(`变更 ${other} 已占用当前工作树`, '先完成该变更，或使用独立 Git worktree');
  }
  const ev: DevflowEvent = { type: 'apply-started', at: new Date().toISOString(), head: headCommit(root), approval_id: approvalCycle(root, id).approval_id };
  appendEvent(root, id, ev);
  return ev;
}

export function taskDone(root: string, id: string, task: string | undefined): DevflowEvent {
  requireInit(root);
  requireChange(root, id);
  if (!task) throw new DevflowError('缺少任务 ID', `用法：tenon task done ${id} <任务ID>`);
  requireStatus(root, id, ['applying', 'needs_fix'], '标记任务完成');
  const tasks = loadTasks(root, id);
  const t = tasks.find((x) => x.id === task);
  if (!t) throw new DevflowError(`任务不存在：${task}`, `可选：${tasks.map((x) => x.id).join(', ')}`);
  const currentHash = worktreeHash(root, id);
  const v2 = changeSchema(root, id) === 2;
  const done = v2 ? implementedTasks(root, id, currentHash) : doneTasks(root, id);
  if (v2) {
    const contract = taskContractHash(root, id, t);
    const existing = readEvents(root, id).findLast((e) => e.type === 'task-done' && e.task === task && e.completion_version === 2 && e.task_contract_hash === contract);
    if (existing?.type === 'task-done' && done.has(task)) return existing;
  } else if (done.has(task)) throw new DevflowError(`任务 ${task} 已标记完成`);
  const pending = (t.depends_on ?? []).filter((d) => !done.has(d));
  if (pending.length) throw new DevflowError(`任务 ${task} 依赖的任务尚未完成：${pending.join(', ')}`);
  if (v2) {
    const issues = evidenceIssues(root, id, task);
    if (issues.length) throw new DevflowError('验收证据不完整', issues.join('\n'));
  }
  const ev: DevflowEvent = {
    type: 'task-done', at: new Date().toISOString(), task, approval_id: approvalCycle(root, id).approval_id,
    ...(v2 ? { worktree_hash: currentHash, completion_version: 2 as const, task_contract_hash: taskContractHash(root, id, t), task_scope_hash: taskScopeHash(root, id, t) } : {}),
  };
  appendEvent(root, id, ev);
  return ev;
}

function taskContractHash(root: string, id: string, task: any): string {
  const acceptance = (task.acceptance ?? []).map((a: any) => typeof a === 'string' ? a : {
    id: a?.id, text: a?.text, method: a?.method, check: a?.check ?? null,
  });
  return sha256(JSON.stringify({
    id: task.id,
    title: task.title,
    depends_on: [...(task.depends_on ?? [])].sort(),
    acceptance,
    feature: task.feature ?? null,
    evidence_scope: task.evidence_scope ?? null,
  }));
}

function taskScopeHash(root: string, id: string, task: any): string {
  return sha256(JSON.stringify(task.evidence_scope ?? { paths: [], reason: '未声明范围，按全量代码回退' }));
}
