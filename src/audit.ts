// tenon audit：记录独立复核结论。复核由实现者以外的子代理或会话做（tenon-audit 技能），结论只对记录时的代码有效
import { DevflowError, appendEvent, requireChange, requireInit, worktreeHash, type DevflowEvent } from './core.ts';
import { deriveStatus } from './status.ts';

type Audit = Extract<DevflowEvent, { type: 'audited' }>;

const str = (v: unknown, name: string, max = 2000): string => {
  if (typeof v !== 'string' || !v.trim()) throw new DevflowError(`${name} 必须是非空字符串`);
  if (v.length > max) throw new DevflowError(`${name} 超过 ${max} 字`);
  return v.trim();
};

export function recordAudit(root: string, id: string, input: unknown): Audit {
  requireInit(root);
  requireChange(root, id);
  const st = deriveStatus(root, id);
  // 任务与证据齐了才复核；已通过的可以重新复核
  if (st.stage !== 'audit' && st.status !== 'ready_to_archive') throw new DevflowError(`当前状态为 ${st.status}，还不能记录复核`, st.reason);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DevflowError('复核输入必须是 JSON 对象');
  const v = input as Record<string, unknown>;
  for (const key of Object.keys(v)) if (!['verdict', 'reviewer', 'summary', 'findings'].includes(key)) throw new DevflowError(`未知复核字段：${key}`);
  if (v.verdict !== 'pass' && v.verdict !== 'fail') throw new DevflowError('verdict 只能是 pass 或 fail');
  if (v.findings !== undefined && !Array.isArray(v.findings)) throw new DevflowError('findings 必须是字符串数组');
  const findings = ((v.findings ?? []) as unknown[]).map((f) => str(f, 'findings 的每一项'));
  if (v.verdict === 'fail' && !findings.length) throw new DevflowError('复核不通过时 findings 至少写一条问题');
  const ev: Audit = {
    type: 'audited', at: new Date().toISOString(), worktree_hash: worktreeHash(root, id), verdict: v.verdict,
    reviewer: str(v.reviewer, 'reviewer', 128), summary: str(v.summary, 'summary', 500), findings,
  };
  appendEvent(root, id, ev);
  return ev;
}
