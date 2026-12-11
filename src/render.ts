// tenon render：把被审文件确定性地拼成 am 草稿，再交给随包附带的 am 渲染为离线 HTML
import { evidenceMatrix } from './evidence.ts';
import { feedbackVersion, listFeedback } from './feedback.ts';
import { approvalDiff, decisionAnswers, movedSinceApproval } from './status.ts';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { dfOf, DevflowError, approvalCycle, changeRel, changeSchema, git, hashFiles, parseEvents, reviewedFiles, sha256, specCaps, type DevflowEvent, type Issue } from './core.ts';
import { parseDelta } from './spec.ts';
import { deriveStatus, workNode } from './status.ts';
import { offlineBar, paperStyle } from './review-style.ts';
import { loadChangeMeta, loadTasks, validateChange } from './validate.ts';

const AM = fileURLToPath(new URL('../vendor/answer-me-with-html/am.mjs', import.meta.url));
// 允许透传给 am 的代码块：图形组件与不带属性的普通代码块
const DIAGRAMS = new Set(['flow', 'sequence', 'tree', 'er']);

export interface Problem { file: string; line: number; message: string }

/**
 * 把一个 Markdown 文件变成 am 面板正文：标题降两级、转义原始 HTML、拦截不安全的块。
 * 首个一级标题（文件自身的标题）去掉，面板标题已表达它。
 */
export function toPanelBody(text: string, file: string, problems: Problem[]): string {
  const out: string[] = [];
  let fence: string | null = null;
  let droppedTitle = false;
  text.split('\n').forEach((line, i) => {
    const bad = (message: string) => problems.push({ file, line: i + 1, message });
    const open = /^\s*(```+|~~~+)\s*(.*)$/.exec(line);
    if (fence) {
      if (open && open[1].startsWith(fence) && !open[2]) fence = null;
      out.push(line);
      return;
    }
    if (open) {
      const info = open[2].trim();
      const lang = info.split(/\s+/)[0] ?? '';
      if (lang === 'html' || lang === 'svg') bad(`审查页不允许原始 ${lang} 块`);
      else if (info && !(DIAGRAMS.has(lang) || /^[\w+#.-]+$/.test(info)) ) bad(`代码块不能带属性：${info}（只写语言名，或用 flow / sequence / tree / er）`);
      fence = open[1];
      out.push(line);
      return;
    }
    if (/^\s*:::/.test(line)) return bad('不支持 ::: 块，图请用 ```flow 等代码块');
    if (/!\[[^\]]*\]\(/.test(line)) return bad('审查页不支持图片');
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      if (h[1].length === 1 && !droppedTitle) {
        droppedTitle = true;
        return;
      }
      // 面板标题是 h2，文件里的 ## 降一级成 h3，不跳级；多出来的 # 也落到 h3，不会另起面板
      out.push(`${'#'.repeat(Math.min(Math.max(h[1].length + 1, 3), 6))} ${escapeInline(h[2])}`);
      return;
    }
    out.push(escapeInline(line));
  });
  if (fence) problems.push({ file, line: text.split('\n').length, message: '代码块没有闭合' });
  return out.join('\n').trim();
}

/** 转义行内的 < 与 >，行内代码（`...`）原样保留：由 Markdown 渲染器自己转义 */
function escapeInline(line: string): string {
  return line.split(/(`+[^`]*`+)/).map((part, i) => (i % 2 ? part : part.replace(/</g, '&lt;').replace(/>/g, '&gt;'))).join('');
}

const cell = (s: string) => escapeInline(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** 两份文本的行级差异，写成 diff 代码块；新增或删除的文件只说明，不贴全文 */
export function lineDiff(before: string | null, after: string | null): string {
  if (before === null) return `新增文件（${(after ?? '').split('\n').length} 行），全文见下方对应面板。`;
  if (after === null) return '文件已删除。';
  const tmp = mkdtempSync(join(tmpdir(), 'tenon-diff-'));
  try {
    writeFileSync(join(tmp, 'a'), before);
    writeFileSync(join(tmp, 'b'), after);
    let out = '';
    // git diff --no-index 在有差异时退出码为 1，输出在 stdout
    try {
      execFileSync('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', '-U2', 'a', 'b'], { cwd: tmp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e: any) {
      out = String(e.stdout ?? '');
    }
    const lines = out.split('\n');
    const body = lines.slice(Math.max(0, lines.findIndex((l) => l.startsWith('@@')))).filter((l) => !l.startsWith('\\ No newline')).join('\n').trim();
    if (!body) return '只有空白或换行符差异。';
    // 围栏比正文里最长的反引号串多一个，正文里的代码块不会把它截断
    const fence = '`'.repeat(Math.max(3, ...(body.match(/`+/g) ?? []).map((m) => m.length + 1)));
    return `${fence}diff\n${body}\n${fence}`;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** 批准后改动了影响路径的提交，以及被改文件从批准时的基线到 HEAD 的差异（最多 10 个文件） */
function commitsPanel(root: string, moved: { rel: string; base: string; files: string[] }[]): string {
  const commits: string[] = [];
  const diffs: string[] = [];
  for (const { rel, base, files } of moved) {
    const repo = resolve(root, rel);
    const show = (rev: string, file: string) => { try { return git(repo, ['show', `${rev}:${file}`]); } catch { return null; } };
    for (const line of git(repo, ['--literal-pathspecs', 'log', '--format=%h%x09%s', `${base}..HEAD`, '--', ...files]).split('\n').filter(Boolean)) {
      const [h, subject = ''] = line.split('\t');
      commits.push(`- \`${h}\`${rel === '.' ? '' : `（${cell(rel)}）`} ${cell(subject)}`);
    }
    for (const file of files) {
      if (diffs.length >= 10) break;
      diffs.push(`### ${cell(rel === '.' ? file : `${rel}/${file}`)}\n\n${lineDiff(show(base, file) ?? '', show('HEAD', file))}`);
    }
  }
  const total = moved.reduce((n, m) => n + m.files.length, 0);
  return `## 批准后的提交（${commits.length} 个提交改动了 ${total} 个影响路径内的文件）\n批准后这些提交改动了影响路径。看一下差异：方案仍然成立就重新批准；不成立请 Agent 改方案。\n\n${commits.join('\n')}\n\n${diffs.join('\n\n')}${total > diffs.length ? `\n\n另有 ${total - diffs.length} 个文件未列出差异。` : ''}`;
}

// 进度条的 5 段，每段包含哪些工作节点（workNode 的 label 前缀）
const STAGES: [stage: string, nodes: string[]][] = [
  ['方案', ['写方案中']],
  ['批准', ['待你批准']],
  ['实现', ['等你叫 Agent 开工', '待开工', '实现中']],
  ['验证与证据', ['补证据中', '复核中', '修复中']],
  ['归档', ['等你叫 Agent 归档', '归档准备中']],
];

/** 一行表格：之前的段打勾，当前段加粗并写出工作节点 */
export function progressRow(label: string, lite = false): string {
  const at = STAGES.findIndex(([, nodes]) => nodes.some((n) => label.startsWith(n)));
  // 轻量变更不录证据：第 4 站只叫「验证」
  const cells = STAGES.map(([s]) => (lite && s === '验证与证据' ? '验证' : s)).map((stage, i) => (i < at ? `✓ ${stage}` : i === at ? `**${stage}**` : stage));
  const marks = STAGES.map((_, i) => (i === at ? `**${cell(label)}**` : ' '));
  return `| ${cells.join(' | ')} |\n| ${STAGES.map(() => '---').join(' | ')} |\n| ${marks.join(' | ')} |`;
}

/** 事件时间按本机时区显示为 YYYY-MM-DD HH:MM（事件里存的是 UTC）；解析不了就原样返回 */
export function when(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return at;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function todoText(node: { label: string; human: boolean }, decisions: number): string {
  if (node.label === '待你批准') return decisions ? `选好 ${decisions} 个待拍板事项后点批准` : '看完方案后点批准';
  if (node.label === '等你叫 Agent 开工') return 'Agent 已停下：回到对话让它开工';
  if (node.label === '等你叫 Agent 归档') return 'Agent 已停下：回到对话让它归档，或点归档卡里的「验收并归档」';
  return `现在不需要你操作：Agent 当前在「${node.label}」`;
}

type TaskDef = ReturnType<typeof loadTasks>[number];
const taskCards = (tasks: TaskDef[]): string[] => {
  const groups = new Map<string, { title: string; tasks: TaskDef[] }>();
  for (const t of tasks) {
    const key = t.feature?.id ?? t.id;
    const title = t.feature?.title ?? t.title;
    const group = groups.get(key) ?? { title, tasks: [] };
    group.tasks.push(t);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    // 不属于功能分组的任务自成一组，组标题就是任务标题：只写一次，带上任务编号
    const solo = group.tasks.length === 1 && !group.tasks[0].feature;
    const cards = group.tasks.map((t) => {
  const deps = t.depends_on?.length ? `依赖：${t.depends_on.join(', ')}` : '';
  const head = solo ? deps : `**${t.id} ${escapeInline(t.title.replace(/\n/g, ' '))}**${deps ? `　${deps}` : ''}`;
  const acc = t.acceptance?.length ? t.acceptance.map((a) => `- ${escapeInline((typeof a === 'string' ? a : `${a.id}: ${a.text}`).replace(/\n/g, ' '))}`).join('\n') : '（未写验收条件）';
  return head ? `${head}\n\n${acc}` : acc;
    });
    return `### ${solo ? `${group.tasks[0].id} ` : ''}${escapeInline(group.title.replace(/\n/g, ' '))}\n\n${cards.join('\n\n')}`;
  });
};

/** 规范增量面板正文：按 ADDED / MODIFIED / REMOVED 分色 */
function specBody(caps: { cap: string; rel: string; text: string; isNew: boolean }[], problems: Problem[], count: { added: number; modified: number; removed: number }): string {
  const parts: string[] = [];
  for (const { cap, rel, text, isNew } of caps) {
    const { delta } = parseDelta(text);
    for (const k of ['added', 'modified', 'removed'] as const) count[k] += delta[k].length;
    parts.push(`### 能力 ${cap}${isNew ? '（新能力）' : ''}`);
    if (delta.purpose) parts.push(`目的：${escapeInline(delta.purpose)}`);
    const group = (kind: string, title: string, reqs: typeof delta.added) => {
      if (!reqs.length) return;
      // toPanelBody 总是调用：它负责拦截不安全写法；能识别场景结构时用表格版式
      const body = reqs.map((r) => {
        const raw = toPanelBody(r.text, rel, problems);
        return formatRequirement(r.text) ?? raw;
      }).join('\n\n');
      // 四个反引号：需求正文里可能有三反引号的代码块
      parts.push(`\`\`\`\`callout ${kind} ${title}（${reqs.length}）\n${body}\n\`\`\`\``);
    };
    group('ok', '新增需求', delta.added);
    group('warn', '修改需求（整条替换当前同名需求）', delta.modified);
    group('err', '删除需求', delta.removed);
  }
  return parts.join('\n\n');
}

export function buildDraft(root: string, id: string): { draft: string; hash: string; problems: Problem[] } {
  const base = changeRel(root, id);
  const problems: Problem[] = [];
  const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : '');
  const hash = hashFiles(root, reviewedFiles(root, id));
  const meta = loadChangeMeta(root, id);
  const st = deriveStatus(root, id);
  // 轻量变更（tenon new --lite）：v1 格式、不写 design、不录证据。这两块不出空面板
  const lite = changeSchema(root, id) === 1 && !existsSync(join(root, base, 'design.md'));

  const panels: string[] = [];
  const diff = approvalDiff(root, id);
  const matrix = evidenceMatrix(root, id);

  // 首屏：要人拍板的事项 + 方案要点。细节面板（A–E）在页面上默认折叠
  const decisions = meta?.decisions ?? [];
  // 当前内容已批准时不再让人选：列出批准时定下的结论
  const settled = !['draft', 'rebase_required'].includes(st.status);
  const asks = settled
    ? decisionAnswers(root, id).map((d) => `- ${escapeInline(d.question)} → **${escapeInline(d.answer)}**${d.by === 'human' ? '' : '（未作答，按推荐项）'}${d.reason ? `（理由：${escapeInline(d.reason.replace(/\n/g, ' '))}）` : ''}`)
    : decisions.map((d) => `\`\`\`\`ask\n${escapeInline(d.question)}\n${d.options.map((o) => `${o === d.recommend ? '*' : '-'} ${escapeInline(o)}`).join('\n')}\n\`\`\`\``);
  const points = meta?.summary?.length ? meta.summary.map((s) => `- ${escapeInline(s.replace(/\n/g, ' '))}`).join('\n') : `- ${cell(meta?.title ?? id)}\n- （change.yaml 没有填写 summary）`;
  // 首屏只放：现在到哪一步、要你做什么、待拍板事项（审查台的批准按钮从第一个面板里读选项）
  const node = workNode(root, id, st);
  // 这段只在离线页上看得到（审查台把它拆进页边栏），离线页没有批准按钮，写明两种批准方式
  const todo = node.label === '待你批准'
    ? `${decisions.length ? `选好 ${decisions.length} 个待拍板事项后批准` : '看完方案后批准'}：在审查台（tenon review）里点「批准此版本」，或在终端运行面板 E 里的批准命令${decisions.length ? '（终端批准按推荐项记录）' : ''}`
    : todoText(node, decisions.length);
  panels.push(`## 进展与待办\n${progressRow(node.label, lite)}\n\n**要你做什么**：${escapeInline(todo)}\n\n### ${settled ? '已拍板' : '待你拍板'}（${decisions.length} 项）\n\n${asks.join(settled ? '\n' : '\n\n') || '没有需要你拍板的事项。'}`);
  panels.push(`## 方案要点与影响范围\n### 方案要点\n\n${points}\n\n### 影响范围\n\n${meta?.affected_paths.map((p) => `- \`${p.replace(/`/g, '')}\``).join('\n') || '- 未填写'}`);

  // 批准后有提交改动了影响路径：列出这些提交和文件差异，人据此判断方案是否还成立
  const approved = st.status === 'rebase_required' ? approvalCycle(root, id).approved : undefined;
  const moved = approved ? movedSinceApproval(root, id, approved).moved : [];
  if (moved.length) panels.push(commitsPanel(root, moved));

  // 重新批准：只列改动的行；没改的面板在标题上注明，可以不再看
  let changed = diff.available ? diff.files : [];
  let sameText = ' · 与上次批准相同';
  if (changed.length) panels.push(`## 批准差异（${changed.length} 个文件，相对上次批准）\n${changed.map((f) => `### ${cell(f.path)}\n\n${lineDiff(f.before, f.after)}`).join('\n\n')}`);
  else {
    // 上次批准之后人发过批注、Agent 又改了方案：相对人发批注时看到的那一版列出改动，不用从头再读
    const last = listFeedback(root, id).at(-1);
    const approvedAt = approvalCycle(root, id).approved?.at ?? '';
    const seen = last && last.hash !== hash && last.at > approvedAt ? feedbackVersion(root, id, last.hash) : null;
    if (last && seen) {
      const now = reviewedFiles(root, id);
      changed = [...new Set([...Object.keys(seen), ...now])].sort()
        .map((path) => ({ path, before: seen[path] ?? null, after: now.includes(path) ? readFileSync(join(root, path), 'utf8') : null }))
        .filter((f) => f.before !== f.after);
      sameText = ' · 批注后未改';
      if (changed.length) panels.push(`## 批注后的改动（${changed.length} 个文件，相对你 ${when(last.at)} 发批注时的版本）\n${changed.map((f) => `### ${cell(f.path)}\n\n${lineDiff(f.before, f.after)}`).join('\n\n')}`);
    }
  }
  const same = (...match: string[]) => (changed.length && !changed.some((f) => match.some((m) => f.path.startsWith(`${base}/${m}`))) ? sameText : '');
  const valid = matrix.filter((e) => e.status === 'valid').length;
  const changedAfter = matrix.filter((e) => e.code_changed).length;
  const auto = matrix.filter((e) => e.method === 'automated').length;
  if (lite) panels.push('## 验收方式\n轻量变更不逐条登记证据：D 面板里的验收条件由 Agent 实现时自测，再由独立复核者逐条核对，复核通过才能归档。');
  else if (!matrix.length) panels.push('## 验收矩阵\n这个变更没有需要登记证据的验收条件。');
  // 批准前还没开工，缺证据是必然的：只说之后怎么登记，不列一片「缺证据」
  else if (!settled && !valid) panels.push(`## 验收矩阵（批准后登记）\n批准后 Agent 实现时逐条登记证据，现在不用看。共 ${matrix.length} 条：自动 ${auto} 条（测试与断言）、人工 ${matrix.length - auto} 条（Agent 实际操作后记录观察），都由独立复核者核对；条件原文见 D 面板。`);
  else panels.push(`## 验收矩阵\n证据齐全 ${valid}/${matrix.length}${changedAfter ? `，其中 ${changedAfter} 条记录后代码有改动` : ''}。人工证据不单独确认：归档即认可下表全部内容，请在归档前逐条核对依据\n\n| 验收条件 | 状态 | 依据 | 说明 |\n| --- | --- | --- | --- |\n${matrix.map((e) => `| ${cell(e.task + ' / ' + e.acceptance + ' ' + e.text)} | ${e.status === 'valid' && e.code_changed ? '待复核' : MATRIX_STATUS[e.status]} | ${cell(e.basis ?? (e.method === 'manual' ? '人工' : '自动'))} | ${cell(e.reason ?? '')} |`).join('\n')}`);

  const proposal = read(`${base}/proposal.md`);
  panels.push(`## A 提案（${proposal.split('\n').filter((l) => /^\s*[-*]\s/.test(l)).length} 条${same('proposal.md')}）\n${toPanelBody(proposal, `${base}/proposal.md`, problems) || '（空）'}`);

  const reqCount = { added: 0, modified: 0, removed: 0 };
  const specText = specBody(specCaps(root, id).map((cap) => {
    const rel = `${base}/specs/${cap}/spec.md`;
    return { cap, rel, text: read(rel), isNew: !existsSync(join(root, dfOf(root), 'specs', cap, 'spec.md')) };
  }), problems, reqCount);
  panels.push(`## B 规范增量（新增 ${reqCount.added} · 修改 ${reqCount.modified} · 删除 ${reqCount.removed}${same('specs/')}）\n${specText || '本变更不修改任何行为规范。'}`);

  const design = read(`${base}/design.md`);
  const sections = design.split('\n').filter((l) => /^##\s/.test(l)).length;
  const diagrams = diagramBlocks(design, '').length;
  // 字母 C 必须占住：渲染器会把空出的字母分给后面不带字母的面板（如「进展与待办」），那块就被当成细节面板折叠
  panels.push(lite ? `## C 设计（轻量变更不写）\n轻量变更不写设计文档：要点见上方「方案要点」，做法见 D 任务。`
    : `## C 设计（${sections} 节 · ${diagrams} 张图${same('design.md')}）\n${toPanelBody(design, `${base}/design.md`, problems) || '（无设计文档）'}`);

  // 任务：每个任务一段（验收条件逐条列出）+ 由 depends_on 生成的依赖图
  const tasks = loadTasks(root, id);
  // flow 语法字符（箭头、括号、冒号等）从节点名中去掉
  const label = (t: { id: string; title: string }) => `[${t.id} ${t.title.replace(/-+>|[[\]{}():&*|]/g, ' ').replace(/\s+/g, ' ').trim()}]`;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const edges = tasks.flatMap((t) =>
    t.depends_on?.length ? t.depends_on.filter((d) => byId.has(d)).map((d) => `${label(byId.get(d)!)} -> ${label(t)}`) : [`(开始) -> ${label(t)}`]);
  const cards = taskCards(tasks);
  const accCount = tasks.reduce((n, t) => n + (t.acceptance?.length ?? 0), 0);
  panels.push(`## D 任务与依赖（${tasks.length} 个任务 · ${accCount} 条验收${same('tasks.yaml')}）\n${tasks.length ? `${cards.join('\n\n')}\n\n\`\`\`flow LR\n${edges.join('\n')}\n\`\`\`` : '（无任务）'}`);

  // 被审文件与哈希：人批准的就是这些文件的这份内容
  const files = reviewedFiles(root, id);
  panels.push(`## E 被审文件与内容哈希（${files.length} 个文件）\n批准时绑定的哈希：\`${hash}\`\n\n| 文件 | 内容 sha256 |\n| --- | --- |\n${files.map((f) => `| \`${f}\` | \`${sha256(readFileSync(join(root, f))).slice(7, 19)}…\` |`).join('\n')}\n\n批准方式二选一。哈希与本页不一致时都会拒绝批准：\n\n- 审查台：在你自己的终端运行一次 \`tenon review\`，之后都在浏览器里点「批准此版本」。\n- 终端：复制下面的命令运行。${meta?.decisions?.length ? '待拍板事项按推荐项记录，要选其他项请用审查台。' : ''}\n\n\`\`\`bash\ntenon approve ${id} --hash ${hash.slice(7, 19)}\n\`\`\``);

  const title = (meta?.title || id).replace(/\n/g, ' ');
  const draft = `---
template: doc
theme: paper
lang: zh
title: ${JSON.stringify(title)}
subtitle: ${JSON.stringify(`变更 ${id} · 当前状态 ${st.status}（${st.reason}）`)}
file: ${id}
---
${panels.join('\n\n')}
`;
  return { draft, hash, problems };
}

/**
 * 需求原文 → 需求名、约束与场景表。场景下出现 WHEN / THEN / AND 以外的内容、或约束中有代码块时返回 null（按原文展示）。
 */
export function formatRequirement(text: string): string | null {
  const lines = text.split('\n');
  const name = /^###\s+Requirement:\s*(.*)$/.exec(lines[0] ?? '')?.[1];
  if (name === undefined) return null;
  const intro: string[] = [];
  const rows: { name: string; when: string[]; then: string[] }[] = [];
  let last: string[] | null = null;
  for (const line of lines.slice(1)) {
    const sc = /^####\s+Scenario:\s*(.*)$/.exec(line);
    if (sc) {
      rows.push({ name: sc[1], when: [], then: [] });
      last = null;
      continue;
    }
    const cur = rows.at(-1);
    if (!cur) {
      if (/^\s*(```|~~~)/.test(line) || /^#{1,6}\s/.test(line)) return null;
      intro.push(line);
      continue;
    }
    if (!line.trim()) continue;
    const m = /^\s*-\s+(WHEN|THEN|AND)\s+(.*)$/.exec(line);
    if (!m) return null;
    if (m[1] !== 'AND') last = m[1] === 'WHEN' ? cur.when : cur.then;
    if (!last) return null; // AND 之前没有 WHEN / THEN
    last.push(m[2]);
  }
  const body = intro.map(escapeInline).join('\n').trim();
  const table = rows.length
    ? `\n\n| 场景 | WHEN | THEN |\n| --- | --- | --- |\n${rows.map((r) => `| ${cell(r.name)} | ${cell(r.when.join('；')) || '—'} | ${cell(r.then.join('；')) || '—'} |`).join('\n')}`
    : '';
  return `**${escapeInline(name)}**${body ? `\n\n${body}` : ''}${table}`;
}

export interface RenderResult { file: string; hash: string }

/** 用随包的 am 渲染草稿；成功返回 null，失败返回 am 的输出。themes：要装进本次 AM_HOME 的自定义主题（名称 → 主题 JSON） */
export function runAm(draft: string, out: string, themes: Record<string, unknown> = {}): string | null {
  // 用独立的 AM_HOME：不读写用户自己的 am 配置与页面目录
  const home = mkdtempSync(join(tmpdir(), 'tenon-am-'));
  try {
    for (const [name, theme] of Object.entries(themes)) {
      mkdirSync(join(home, 'themes'), { recursive: true });
      writeFileSync(join(home, 'themes', `${name}.json`), JSON.stringify(theme));
    }
    execFileSync(process.execPath, [AM, 'render', '-', '-o', out, '--no-open', '--style', 'off'], {
      input: draft, env: { ...process.env, AM_HOME: home }, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    });
    return null;
  } catch (e: any) {
    return String(e.stdout || e.stderr || e.message).trim();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

interface Block { file: string; line: number; lines: string[] }

const MAX_SENTENCES = 3;

/** 超过 3 句的段落（连续的普通文本行；标题、列表、表格、引用、缩进行、代码块不算） → warn */
export function longParagraphs(text: string, file: string): Issue[] {
  const issues: Issue[] = [];
  let fence: string | null = null;
  let start = 0;
  let buf: string[] = [];
  const flush = () => {
    const n = buf.join('').match(/[。！？]|[.!?](?=\s|$)/g)?.length ?? 0;
    if (n > MAX_SENTENCES) {
      issues.push({ level: 'warn', file: `${file}:${start}`, message: `段落有 ${n} 句，审查页建议每段不超过 ${MAX_SENTENCES} 句`, hint: '拆成列表，每条一句；能画图的用图表达' });
    }
    buf = [];
  };
  text.split('\n').forEach((line, i) => {
    const open = /^\s*(```+|~~~+)\s*(.*)$/.exec(line);
    if (fence) {
      if (open && open[1].startsWith(fence) && !open[2]) fence = null;
      return;
    }
    if (open) {
      flush();
      fence = open[1];
      return;
    }
    if (!line.trim() || /^(#{1,6}\s|\s*([-*+]|\d+\.)\s|\s*\||\s*>|\s{2,}\S)/.test(line)) return flush();
    if (!buf.length) start = i + 1;
    buf.push(line);
  });
  flush();
  return issues;
}

/** 抽出已闭合的图块（flow / sequence / tree / er），line 为开始围栏所在行（从 1 起） */
function diagramBlocks(text: string, file: string): Block[] {
  const blocks: Block[] = [];
  let cur: (Block & { fence: string; keep: boolean }) | null = null;
  text.split('\n').forEach((line, i) => {
    const m = /^\s*(```+|~~~+)\s*(.*)$/.exec(line);
    if (cur) {
      cur.lines.push(line);
      if (m && m[1].startsWith(cur.fence) && !m[2]) {
        if (cur.keep) blocks.push({ file, line: cur.line, lines: cur.lines });
        cur = null;
      }
    } else if (m) {
      cur = { file, line: i + 1, lines: [line], fence: m[1], keep: DIAGRAMS.has(m[2].trim().split(/\s+/)[0] ?? '') };
    }
  });
  return blocks;
}

/**
 * render 会拒绝的写法：toPanelBody 的规则 + 图块语法（交给 am 试渲染）。供 tenon validate 使用；
 * check 不调用，避免每次提交都起子进程。
 */
export function reviewIssues(root: string, id: string): Issue[] {
  const base = changeRel(root, id);
  const files = [`${base}/proposal.md`, `${base}/design.md`, ...specCaps(root, id).map((c) => `${base}/specs/${c}/spec.md`)]
    .filter((f) => existsSync(join(root, f)));
  const problems: Problem[] = [];
  const blocks: Block[] = [];
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8');
    toPanelBody(text, f, problems);
    blocks.push(...diagramBlocks(text, f));
  }
  const issues: Issue[] = problems.map((p) => ({ level: 'error', file: `${p.file}:${p.line}`, message: p.message }));
  for (const f of files.filter((f) => !f.includes('/specs/'))) issues.push(...longParagraphs(readFileSync(join(root, f), 'utf8'), f));
  if (!blocks.length) return issues;

  // 每个图块一个面板；记下每块在草稿中的起始行，用于把 am 的行号映射回源文件
  const draft = ['---', 'title: diagram check', '---', ''];
  const at: { start: number; block: Block }[] = [];
  blocks.forEach((b, i) => {
    draft.push(`## 图 ${i + 1}`);
    at.push({ start: draft.length + 1, block: b });
    draft.push(...b.lines, '');
  });
  const tmp = mkdtempSync(join(tmpdir(), 'tenon-check-'));
  let output: string | null;
  try {
    output = runAm(draft.join('\n'), join(tmp, 'check.html'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  if (output === null) return issues;

  let current: Issue | null = null;
  const found: Issue[] = [];
  for (const line of output.split('\n')) {
    const m = /^✗ L(\d+) (.*)$/.exec(line);
    if (m) {
      const n = Number(m[1]);
      const hit = at.findLast((a) => a.start <= n);
      const where = hit ? `${hit.block.file}:${hit.block.line + n - hit.start}` : base;
      current = { level: 'error', file: where, message: `图语法错误：${m[2]}`, hint: '' };
      found.push(current);
    } else if (line.startsWith('✗')) current = null;
    else if (current && line.startsWith('  ') && !line.startsWith('  draft:')) current.hint += `${current.hint ? '\n' : ''}${line.slice(2)}`;
  }
  for (const f of found) if (!f.hint) delete f.hint;
  return [...issues, ...(found.length ? found : [{ level: 'error' as const, file: base, message: '图块无法渲染', hint: output }])];
}

// 纸面样式（三类页面共用）；细节面板（A–E）默认折叠：点标题展开，从目录或锚点跳转时自动展开，打印时全部展开。
// 这段由 Tenon 自己注入，不来自被审文件；被审文件里的原始 HTML 仍由 toPanelBody 拦截。
const FOLD = `<style>${paperStyle}
.am-toolbar>:not(.am-btn--reply){display:none}
.am-panel-head[role=button]{cursor:pointer}
.am-panel-head[role=button]:hover h2{color:var(--blue)}
.am-panel-head[role=button]::after{content:"收起";order:1;margin-left:auto;align-self:center;font:500 13px/1 var(--sans);color:var(--ink-3);white-space:nowrap}
.am-panel-head[role=button]::before{content:"";order:2;align-self:center;width:7px;height:7px;margin:0 3px 0 -4px;border:solid var(--ink-3);border-width:0 1.5px 1.5px 0;transform:translateY(2px) rotate(-135deg);transition:transform .2s}
.am-panel.df-closed .am-panel-head::after{content:"展开"}
.am-panel.df-closed .am-panel-head::before{transform:translateY(-2px) rotate(45deg)}
.am-panel.df-closed .am-panel-body{display:none}
@media print{.am-panel.df-closed .am-panel-body{display:block}}
@media(prefers-reduced-motion:reduce){.am-panel-head[role=button]::before{transition:none}}
</style>
<script>
(() => {
  const set = (p, open) => { p.classList.toggle('df-closed', !open); p.querySelector('.am-panel-head').setAttribute('aria-expanded', String(open)); };
  // 面板标题括号里的计数与状态（如「与上次批准相同」）改小字；文字内容不变
  for (const h2 of document.querySelectorAll('.am-panel-head h2')) {
    const m = /^(.*?)（(.*)）$/.exec(h2.textContent.trim());
    if (!m) continue;
    const small = document.createElement('small');
    small.textContent = '（' + m[2] + '）';
    h2.textContent = m[1];
    h2.append(small);
  }
  // 只有 A–E 的字母有意义（被审文件和批注都用它指代面板），其余面板的自动编号不显示
  for (const p of document.querySelectorAll('.am-panel')) if (!/^panel-[A-E]$/.test(p.id)) p.querySelector('.am-panel-id')?.classList.add('df-noid');
  // 首屏进度表画成进度行：打勾的是走过的站
  const first = document.querySelector('.am-panel');
  const stages = first && /^进展与待办/.test(first.querySelector('h2')?.textContent || '') && first.querySelector('.am-table-wrap');
  if (stages) {
    stages.classList.add('df-stages');
    for (const th of stages.querySelectorAll('th')) {
      if (th.textContent.startsWith('✓ ')) { th.dataset.done = ''; th.textContent = th.textContent.slice(2); }
    }
    // 窄屏上「验证与证据」只留「验证」，五站排得下
    for (const el of stages.querySelectorAll('th, th strong')) for (const n of [...el.childNodes]) {
      if (n.nodeType !== 3 || !n.data.includes('验证与证据')) continue;
      n.data = n.data.replace('验证与证据', '验证');
      const rest = document.createElement('span');
      rest.className = 'df-long';
      rest.textContent = '与证据';
      n.after(rest);
    }
    // 只有轮到人（「待你…」）时当前一站用红色，Agent 在做时用墨色
    if (/^待你/.test(stages.querySelector('td strong')?.textContent || '')) stages.dataset.human = '';
  }
  // 验收矩阵的状态格按有效、缺证据、已过期、无效着色
  const EV = { 有效: 'valid', 待复核: 'stale', 缺证据: 'missing', 已过期: 'stale', 无效: 'invalid' };
  for (const td of document.querySelectorAll('.am-md td')) { const k = EV[td.textContent.trim()]; if (k) td.dataset.ev = k; }
  for (const p of document.querySelectorAll('.am-panel')) {
    if (!/^panel-[A-E]$/.test(p.id)) continue;
    const head = p.querySelector('.am-panel-head');
    head.tabIndex = 0;
    head.setAttribute('role', 'button');
    head.addEventListener('click', (e) => {
      const selection = getSelection();
      if (e.detail && selection?.toString().trim() && selection.getRangeAt(0).intersectsNode(head)) return;
      set(p, p.classList.contains('df-closed'));
    });
    head.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); head.click(); } });
    set(p, false);
  }
  const reveal = () => {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const p = el && el.closest('.am-panel.df-closed');
    if (p) { set(p, true); el.scrollIntoView(); }
  };
  addEventListener('hashchange', reveal);
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a[href^="#"]')) setTimeout(reveal); });
  reveal();
})();
</script>
`;

/** 在渲染好的页面末尾注入折叠脚本；extra 是审查台追加的操作栏 */
const MATRIX_STATUS: Record<string, string> = { valid: '有效', missing: '缺证据', stale: '已过期', invalid: '无效' };

/** 渲染器的「回复」按钮及其面板评论改叫「批注」：审查页上只有一种提意见的叫法（用户在审查台拍板） */
const relabel = (html: string): string =>
  html.replace(/<button class="am-btn am-btn--reply"[^>]*>回复<\/button>/, (m) => m.replaceAll('回复', '批注').replaceAll('&quot;评论&quot;', '&quot;批注&quot;'));

export function decorate(html: string, extra = ''): string {
  // 渲染器的署名行带着第三方仓库链接和「Star on GitHub」：审批页只写由 Tenon 生成和生成时间
  html = relabel(html).replace(/<p class="am-colophon">[\s\S]*?<\/p>/, (m) => {
    const at = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.exec(m)?.[0];
    return `<p class="am-colophon">由 Tenon 生成${at ? ` · ${at}` : ''}</p>`;
  });
  const i = html.lastIndexOf('</body>');
  if (i < 0) return html;
  const added = FOLD + extra;
  // 页面的内容安全策略只放行登记过哈希的脚本：把 Tenon 自己注入的脚本登记进去
  const hashes = [...added.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return (html.slice(0, i) + added + html.slice(i)).replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*script-src)/, `$1 ${hashes.join(' ')}`);
}

/** 校验并渲染为 HTML 字符串；审查台每次打开页面都调用，保证看到的是当前内容 */
export function renderHtml(root: string, id: string, extra?: (hash: string) => string): { html: string; hash: string } {
  const errors = validateChange(root, id, true).filter((i) => i.level === 'error');
  if (errors.length) throw new DevflowError(`变更校验有 ${errors.length} 个错误，先修正再渲染`, `运行 tenon validate ${id}`);
  const { draft, hash, problems } = buildDraft(root, id);
  if (problems.length) {
    throw new DevflowError(`审查页内容有 ${problems.length} 处不允许的写法`, problems.map((p) => `${p.file}:${p.line} ${p.message}`).join('\n'));
  }
  const html = amHtml(draft);
  if (hashFiles(root, reviewedFiles(root, id)) !== hash) {
    throw new DevflowError('渲染期间被审文件发生了变化', `重新运行 tenon render ${id}`);
  }
  return { html: decorate(html, extra?.(hash)), hash };
}

function amHtml(draft: string): string {
  const tmp = mkdtempSync(join(tmpdir(), 'tenon-render-'));
  try {
    const failed = runAm(draft, join(tmp, 'page.html'));
    if (failed !== null) throw new DevflowError('渲染失败', failed);
    return readFileSync(join(tmp, 'page.html'), 'utf8');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const EVENT_NAME: Record<string, string> = {
  approved: '批准', 'apply-started': '开工', verified: '验证', 'task-done': '完成任务', 'evidence-recorded': '记录证据',
  'evidence-confirmed': '确认证据', audited: '独立复核', archived: '归档',
};

/** 时间线的事件列：复核带结论，验证带结果 */
const eventText = (e: DevflowEvent): string => {
  const name = EVENT_NAME[e.type] ?? e.type;
  if (e.type === 'audited') return `${name}：${e.verdict === 'pass' ? '通过' : '不通过'}`;
  if (e.type === 'verified') return `${name}：${e.result === 'pass' ? '通过' : e.result === 'fail' ? '失败' : '未知'}`;
  return name;
};

/** 已归档变更的只读页：方案原文、拍板结论、事件时间线。不校验、不绑定哈希，extra 是审查台追加的样式 */
export function renderArchived(root: string, id: string, extra = ''): string {
  const base = `${dfOf(root)}/changes/archive/${id}`;
  const read = (rel: string) => (existsSync(join(root, base, rel)) ? readFileSync(join(root, base, rel), 'utf8') : '');
  const yaml = (rel: string) => { try { return parse(read(rel)) ?? {}; } catch { return {}; } };
  const meta = yaml('change.yaml');
  let events: DevflowEvent[] = [];
  try { events = parseEvents(read('events.jsonl'), id); } catch { /* 日志损坏：时间线留空 */ }
  const problems: Problem[] = [];
  const str = (v: unknown) => (typeof v === 'string' ? v : '');

  const picked = events.findLast((e) => e.type === 'approved')?.decisions ?? [];
  const decisions = (Array.isArray(meta.decisions) ? meta.decisions : []).map((d: any) => {
    const hit = picked.find((p) => p.question === d?.question);
    return `- ${escapeInline(str(d?.question))} → **${escapeInline(hit?.answer ?? str(d?.recommend))}**${hit ? '' : '（未作答，按推荐项）'}${hit?.reason ? `（理由：${escapeInline(str(hit.reason).replace(/\n/g, ' '))}）` : ''}`;
  });
  const summary = (Array.isArray(meta.summary) ? meta.summary : []).map((s: unknown) => `- ${escapeInline(str(s).replace(/\n/g, ' '))}`);
  const archivedEv = events.findLast((e) => e.type === 'archived');
  const archivedAt = archivedEv?.at;
  // 事后最想查的：复核结论（旧版归档还有当时跑过的检查）
  // 旧版归档时运行过检查命令才有这一行；现在归档不运行检查
  const checks = archivedEv?.checks?.length ? `\n\n归档检查：${escapeInline(archivedEv.checks.map((c) => `${c.exit === 0 ? '✓' : '✗'} ${c.name}`).join('　'))}` : '';
  const audit = events.findLast((e) => e.type === 'audited');
  const auditLine = audit ? `${audit.verdict === 'pass' ? '通过' : '不通过'}（${audit.reviewer}）：${audit.summary.replace(/\n/g, ' ')}` : '未记录';
  const panels = [`## 概要\n归档时间：${archivedAt ? when(archivedAt) : '未知'}${checks}\n\n独立复核：${escapeInline(auditLine)}\n\n### 拍板结论\n\n${decisions.join('\n') || '没有待拍板事项。'}\n\n### 方案要点\n\n${summary.join('\n') || '- （未填写）'}`];
  // 归档即认可的那些证据：每条验收用的是哪条记录、依据是什么
  const tasks = (Array.isArray(yaml('tasks.yaml').tasks) ? yaml('tasks.yaml').tasks : []).filter((t: any) => t && typeof t.id === 'string' && typeof t.title === 'string');
  const conds = tasks.flatMap((t: any) => (Array.isArray(t.acceptance) ? t.acceptance : []).filter((a: any) => a && typeof a.id === 'string').map((a: any) => ({ task: t.id as string, id: a.id as string, text: str(a.text) })));
  const proof = conds.map((c: { task: string; id: string; text: string }) => {
    const e = events.findLast((x) => x.type === 'evidence-recorded' && x.task === c.task && x.acceptance === c.id);
    if (e?.type !== 'evidence-recorded') return `| ${cell(`${c.task} / ${c.id} ${c.text}`)} | 无记录 | — |`;
    const basis = e.kind === 'automated'
      ? `自动：${e.test ?? ''}${e.log_quote ? `；日志「${e.log_quote}」` : ''}${e.fails_without_fix ? `；撤掉修复时失败「${e.fails_without_fix}」` : ''}`
      : `人工：${e.procedure ?? ''} → ${e.observed ?? ''}`;
    return `| ${cell(`${c.task} / ${c.id} ${c.text}`)} | ${cell(e.summary)} | ${cell(basis)} |`;
  });
  panels.push(conds.length
    ? `## 验收证据（${conds.length} 条）\n归档时认可的证据：\n\n| 验收条件 | 摘要 | 依据 |\n| --- | --- | --- |\n${proof.join('\n')}`
    : '## 验收证据\n这个变更不逐条登记证据（轻量或旧格式）：验收条件见 D 面板，复核结论见概要。');
  // 批注不进仓库（存在本机 runtime/ 下）：本机还留着就列出来，打回方案的意见事后也查得到
  const notes = listFeedback(root, id);
  if (notes.length) panels.push(`## 批注记录（${notes.reduce((n, f) => n + f.items.length, 0)} 条，只存在本机）\n${notes.map((f) => `### ${when(f.at)}${f.read ? '' : '（Agent 未读）'}\n\n${f.items.map((it) => `- ${it.quote ? `${cell(it.panel)}「${cell(it.quote)}」：` : ''}${cell(it.note)}`).join('\n')}`).join('\n\n')}`);
  panels.push(`## A 提案\n${toPanelBody(read('proposal.md'), `${base}/proposal.md`, problems) || '（空）'}`);
  const specDir = join(root, base, 'specs');
  const caps = existsSync(specDir) ? readdirSync(specDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];
  const count = { added: 0, modified: 0, removed: 0 };
  panels.push(`## B 规范增量\n${specBody(caps.map((cap) => ({ cap, rel: `${base}/specs/${cap}/spec.md`, text: read(`specs/${cap}/spec.md`), isNew: false })), problems, count) || '本变更不修改任何行为规范。'}`);
  const design = read('design.md');
  panels.push(design ? `## C 设计\n${toPanelBody(design, `${base}/design.md`, problems)}` : '## C 设计（没有设计文档）\n这个变更没写设计文档（轻量变更不写）。');
  panels.push(`## D 任务\n${taskCards(tasks).join('\n\n') || '（无任务）'}`);
  const notesMd = read('execution.md');
  if (notesMd.trim()) {
    // 实施笔记不经 validate：有审查页不允许的写法时按纯文本贴出，不让整页打不开
    const bad: Problem[] = [];
    const body = toPanelBody(notesMd, `${base}/execution.md`, bad);
    const fence = '`'.repeat(Math.max(3, ...(notesMd.match(/`+/g) ?? []).map((m) => m.length + 1)));
    panels.push(`## 实施笔记\n${bad.length ? `${fence}text\n${notesMd.trim()}\n${fence}` : body}`);
  }
  // 显式占用 E：渲染器给不带字母的面板顺延编号，概要因此落在 F，不被折叠脚本（只收起 A–E）收起
  panels.push(`## E 事件时间线（${events.length} 条）\n${events.length ? `| 时间 | 事件 | 操作人 |\n| --- | --- | --- |\n${events.map((e) => `| ${cell(when(e.at))} | ${cell(eventText(e))} | ${cell('actor' in e && typeof e.actor === 'string' ? e.actor : e.type === 'audited' ? e.reviewer : '—')} |`).join('\n')}` : '没有事件记录。'}`);
  // 与进行中的变更一样：有不允许的写法就不出页面，并指出位置
  if (problems.length) throw new DevflowError(`已归档变更的文件有 ${problems.length} 处审查页不允许的写法`, problems.map((p) => `${p.file}:${p.line} ${p.message}`).join('\n'));
  const title = str(meta.title) || id;
  const draft = `---\ntemplate: doc\ntheme: paper\nlang: zh\ntitle: ${JSON.stringify(title.replace(/\n/g, ' '))}\nsubtitle: ${JSON.stringify(`已归档变更 ${id} · 只读`)}\nfile: ${id}\n---\n${panels.join('\n\n')}\n`;
  return decorate(amHtml(draft), extra);
}

export function render(root: string, id: string, out?: string): RenderResult {
  const { html, hash } = renderHtml(root, id, () => offlineBar);
  const file = out ?? join(root, dfOf(root), 'runtime', 'rendered', `${id}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return { file, hash };
}
