// 阶段表：每个阶段的会话用哪个模型和档位。tenon session 据此给出开会话要用的参数
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse } from 'yaml';
import { AGENTS, type Agent } from './agents.ts';
import { changeRequirements, dfOf, DevflowError, REQUIREMENT_DIR, requireChange, requirementsRel } from './core.ts';

export const STAGES = ['intake', 'propose', 'apply', 'audit', 'scan', 'rescue'] as const;
export type Stage = (typeof STAGES)[number];
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export interface ModelChoice { model: string; effort: string }
export type StageModels = Record<Agent, Record<Stage, ModelChoice>>;

const LABEL: Record<Stage, string> = { intake: '需求转换', propose: '提方案', apply: '实现', audit: '复核', scan: '扫描', rescue: '救援' };
const SKILL: Record<Stage, string> = { intake: 'tenon-intake', propose: 'tenon-propose', apply: 'tenon-apply', audit: 'tenon-audit', scan: 'tenon-scan', rescue: 'tenon-apply' };

// 换模型只能靠开新会话（会话中途换会让提示词缓存失效），所以按阶段定，不按技能定
// 复核默认用与实现不同的模型：同一个模型容易带着同样的错误假设
export const DEFAULT_MODELS: StageModels = {
  claude: {
    intake: { model: 'claude-opus-5-5', effort: 'medium' },
    propose: { model: 'claude-opus-5-5', effort: 'high' },
    apply: { model: 'claude-sonnet-5-5', effort: 'medium' },
    audit: { model: 'claude-opus-5-5', effort: 'medium' },
    scan: { model: 'claude-sonnet-5-5', effort: 'medium' },
    rescue: { model: 'claude-opus-5-5', effort: 'high' },
  },
  codex: {
    intake: { model: 'gpt-6.1-sol', effort: 'medium' },
    propose: { model: 'gpt-6.1-sol', effort: 'high' },
    apply: { model: 'gpt-6.1-sol', effort: 'medium' },
    audit: { model: 'gpt-6-astra', effort: 'medium' },
    scan: { model: 'gpt-6.1-sol', effort: 'medium' },
    rescue: { model: 'gpt-6-astra', effort: 'high' },
  },
};

const USAGE = `用法：tenon session <${STAGES.join('|')}> [目标]`;
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 内置默认值叠加 <数据目录>/models.yaml。该文件不在 reviewedFiles 里：改模型不应让在途的批准失效 */
export function stageModels(root: string): StageModels {
  const out = structuredClone(DEFAULT_MODELS);
  const rel = `${dfOf(root)}/models.yaml`;
  if (!existsSync(join(root, rel))) return out;
  const bad = (what: string): never => {
    throw new DevflowError(`${rel}：${what}`, `写法：<${AGENTS.join('|')}>.<${STAGES.join('|')}>: { model: <名称>, effort: <${EFFORTS.join('|')}> }`);
  };
  let raw: unknown;
  try { raw = parse(readFileSync(join(root, rel), 'utf8')); } catch (e) { bad(`不是合法的 YAML（${(e as Error).message.split('\n')[0]}）`); }
  if (raw == null) return out;
  if (!isMap(raw)) return bad('顶层要写成映射');
  for (const [agent, stages] of Object.entries(raw)) {
    if (!(AGENTS as readonly string[]).includes(agent)) bad(`未知的 Agent「${agent}」`);
    if (!isMap(stages)) return bad(`${agent} 要写成映射`);
    for (const [stage, value] of Object.entries(stages)) {
      const item = `${agent}.${stage}`;
      if (!(STAGES as readonly string[]).includes(stage)) bad(`未知的阶段「${item}」`);
      if (!isMap(value)) return bad(`${item} 要写成映射`);
      const { model, effort, ...rest } = value;
      if (Object.keys(rest).length) bad(`${item} 有未知的项「${Object.keys(rest)[0]}」`);
      const cur = out[agent as Agent][stage as Stage];
      if (model !== undefined) {
        if (typeof model !== 'string' || !/^\S+$/.test(model)) return bad(`${item}.model 要是不含空白的非空字符串`);
        cur.model = model;
      }
      if (effort !== undefined) {
        if (typeof effort !== 'string' || !(EFFORTS as readonly string[]).includes(effort)) return bad(`${item}.effort 是「${String(effort)}」，不在允许值里`);
        cur.effort = effort;
      }
    }
  }
  return out;
}

export interface StageSession { stage: Stage; skill: string; title: string; group: string | null; prompt: string; claude: ModelChoice; codex: ModelChoice }

export function stageSession(root: string, stage: string | undefined, target: string | undefined): StageSession {
  if (!stage || !(STAGES as readonly string[]).includes(stage)) throw new DevflowError(`未知的阶段：${stage ?? '（空）'}`, USAGE);
  const s = stage as Stage;
  let group: string | null = null;
  let prompt = '用 tenon-scan 更新知识页';
  if (s === 'scan') {
    if (target) throw new DevflowError('scan 不带目标', USAGE);
  } else if (s === 'apply' || s === 'audit' || s === 'rescue') {
    let id: string;
    try { id = requireChange(root, target); } catch (e) { throw new DevflowError((e as Error).message, `${USAGE}；${s} 的目标是已有的变更 ID`); }
    // 分组按需求：关联了需求文档就用需求目录名，否则用变更 ID
    const req = changeRequirements(root, id)[0];
    group = req ? basename(dirname(req)) : id;
    prompt = s === 'apply' ? `用 tenon-apply 实现变更 ${id}`
      : s === 'audit' ? `用 tenon-audit 独立复核变更 ${id}`
      : `变更 ${id} 连续验证不通过。用 tenon-apply 接手：先运行 tenon resume ${id}，再读变更目录里 execution.md 记下的已试做法`;
  } else {
    if (!target || !REQUIREMENT_DIR.test(target)) throw new DevflowError(`目标不合法：${target ?? '（空）'}`, `${USAGE}；${s} 的目标只用小写字母、数字、. 和 -`);
    group = target;
    const md = `${requirementsRel(root)}/${target}/requirement.md`;
    prompt = s === 'intake'
      ? `用 tenon-intake 转换需求，需求目录名用 ${target}`
      : existsSync(join(root, md)) ? `用 tenon-propose 提出变更方案，需求来源是 ${md}` : `用 tenon-propose 提出变更方案：${target}`;
  }
  const models = stageModels(root);
  const title = s === 'scan' ? '知识页扫描' : group === target ? `${target} · ${LABEL[s]}` : `${group} · ${target} · ${LABEL[s]}`;
  return { stage: s, skill: SKILL[s], title, group, prompt, claude: models.claude[s], codex: models.codex[s] };
}

export function formatStageSession(r: StageSession): string {
  return [
    `阶段：${LABEL[r.stage]}（${r.skill}）`,
    `会话标题：${r.title}`,
    `分组：${r.group ?? '（不分组）'}`,
    `Claude：${r.claude.model}，档位 ${r.claude.effort}`,
    `Codex：${r.codex.model}，档位 ${r.codex.effort}`,
    `首条消息：${r.prompt}`,
  ].join('\n');
}
