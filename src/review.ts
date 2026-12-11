// tenon review：本地审查台。由人在终端启动，之后在浏览器里拍板、批注、批准，复核通过后也可以在这里归档。
// 只监听 127.0.0.1；所有地址都带启动时生成的随机令牌，令牌只打印在人的终端里。
// 与 requireHuman 一样，这不是防篡改，只防 Agent 越级。
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { commitArchive, pendingTx, stageArchive } from './archive.ts';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from 'yaml';
import { dfOf, CHANGE_ID, DevflowError, hashFiles, listChanges, readEvents, requireChange, requireInit, reviewedFiles, withWorktreeLock } from './core.ts';
import { isWaiting, listFeedback, saveFeedback } from './feedback.ts';
import { archivedStyle, caret, foldStyle, masthead, overviewStyle, paperStyle, shellStyle, sideBrand, workbenchStyle } from './review-style.ts';
import { renderArchived, renderHtml, todoText, when } from './render.ts';
import { approve, deriveStatus, listArchived, prepareApproval, staleHours, staleText, workNode, type Status } from './status.ts';
import { finishUsage, startUsage } from './usage.ts';
import { loadChangeMeta } from './validate.ts';
import { listProjects, projectKey } from './resident.ts';

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MAX_BODY = 64 * 1024;

const statusLabels: Record<Status, string> = {
  draft: '待批准', rebase_required: '需重新批准', approved: '已批准', applying: '开发中',
  needs_fix: '待修复', ready_to_archive: '待归档', archived: '已归档',
};

function ago(at: string | undefined): string {
  if (!at) return '—';
  const min = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
  return min < 60 ? `${min} 分钟前` : min < 48 * 60 ? `${Math.round(min / 60)} 小时前` : `${Math.round(min / 1440)} 天前`;
}

/** 事件时间 → 「2026-12-09 21:14」 */

// base 是项目页面的路径前缀（见 handleProject）；第一段是令牌，标志链接回令牌首页：常驻审查台的首页是全部项目
const top = (base: string) => base.split('/')[0];
const SEP = '<span aria-hidden="true">/</span>';
const crumbs = (base: string, last: string) => `<nav class="df-crumbs" aria-label="位置">${base.includes('/') ? `<a href="/${top(base)}/">全部项目</a>${SEP}` : ''}<a href="/${base}/">全部变更</a>${SEP}<span>${esc(last)}</span></nav>`;

const SHELL = (token: string, title: string, body: string, side: string, crumb = '') => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${paperStyle}${overviewStyle}${shellStyle}</style></head>
<body class="df-app">${side}<div class="df-main"><header class="df-bar">${masthead(top(token), crumb)}</header><main class="df-index">${body}</main></div></body></html>`;

// 侧栏：项目头像的底色按名字取，同一个项目每次颜色一样
const PAV = [['#e0e7ff', '#3730a3'], ['#dcfce7', '#166534'], ['#fce7f3', '#9d174d'], ['#fef3c7', '#92400e'], ['#e0f2fe', '#075985']];
const pav = (name: string) => {
  const [bg, fg] = PAV[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % PAV.length];
  return `<span class="df-pav" style="background:${bg};color:${fg}" aria-hidden="true">${esc((name[0] ?? '?').toLowerCase())}</span>`;
};
type SideAt = 'projects' | 'overview' | 'archived' | 'change' | '';

/** 待你处理的数量；项目打不开时为 null */
function humanCount(root: string): number | null {
  try { return indexRows(root).filter((r) => r.node.human).length; } catch { return null; }
}

/**
 * 左侧栏：标志、全部项目（常驻审查台）、项目及其「变更总览 / 已归档」。
 * root 为 null 表示常驻首页或不在某个项目里；base 是项目页面的路径前缀（同 handleProject），常驻审查台的形如「令牌/p/项目」
 */
function sidebar(root: string | null, base: string, at: SideAt): string {
  const token = top(base);
  const resident = base.includes('/') || root === null;
  const cur = (on: boolean) => (on ? ' aria-current="page"' : '');
  const count = (n: number | null) => (n ? `<small data-hot>${n}</small>` : '<small>—</small>');
  const sub = (r: string, b: string) => {
    let rows: ReturnType<typeof indexRows> = [];
    let archived = 0;
    try { rows = indexRows(r); archived = listArchived(r).length; } catch { /* 打不开：只显示链接 */ }
    return `<a class="df-nav df-sub" href="/${b}/"${cur(at === 'overview' || at === 'change')}><span>变更总览</span><small>${rows.length}</small></a>`
      + `<a class="df-nav df-sub" href="/${b}/#archived"${cur(at === 'archived')}><span>已归档</span><small>${archived}</small></a>`;
  };
  let projects = '';
  if (resident) {
    const all = listProjects();
    projects = all.map((p) => {
      const name = basename(p);
      const b = `${token}/p/${projectKey(p)}`;
      if (!existsSync(p)) return `<span class="df-nav">${pav(name)}<span>${esc(name)}</span><small>—</small></span>`;
      return `<a class="df-nav" href="/${b}/">${pav(name)}<span>${esc(name)}</span>${count(humanCount(p))}</a>${root === p ? sub(p, b) : ''}`;
    }).join('');
    // 当前项目不在登记表里：仍显示它自己
    if (root && !all.includes(root)) projects += `<span class="df-nav">${pav(basename(root))}<span>${esc(basename(root))}</span></span>${sub(root, base)}`;
  } else if (root) {
    projects = `<a class="df-nav" href="/${base}/">${pav(basename(root))}<span>${esc(basename(root))}</span>${count(humanCount(root))}</a>${sub(root, base)}`;
  }
  const home = resident ? `<a class="df-nav" href="/${token}/"${cur(at === 'projects')}><span>全部项目</span><small>${listProjects().length}</small></a>` : '';
  return `<nav class="df-side" aria-label="导航">${sideBrand(token)}${home}${projects ? `<p class="df-side-h">项目</p>${projects}` : ''}<p class="df-side-foot">${resident ? '常驻审查台' : '审查台 · 本项目'}</p></nav>`;
}

const fingerprint = (data: unknown): string => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);

function indexRows(root: string) {
  return listChanges(root).map((id) => {
    try {
      const st = deriveStatus(root, id);
      const meta = loadChangeMeta(root, id);
      return { id, title: meta?.title ?? '', decisions: meta?.decisions?.length ?? 0, reason: st.reason, tasks: st.tasks, node: workNode(root, id, st), last: readEvents(root, id).at(-1)?.at, stale: staleHours(root, id, st) };
    } catch (e) {
      return { id, title: '', decisions: 0, reason: e instanceof Error ? e.message : String(e), tasks: null, node: { label: '无法读取', human: false }, last: undefined, stale: null };
    }
  }).sort((a, b) => Number(b.node.human) - Number(a.node.human));
}

/** 已归档，最新归档的在前；没有归档时间的排最后 */
function archivedRows(root: string) {
  return listArchived(root).map((a) => {
    let title = '';
    try { title = String(parse(readFileSync(join(root, dfOf(root), 'changes', 'archive', a.id, 'change.yaml'), 'utf8'))?.title ?? ''); } catch { /* 读不到标题只显示 id */ }
    return { ...a, title };
  }).sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? ''));
}

/** 首页版本号：各行的节点、原因、任务数、最后活动与已归档列表，任何一个变了就提示刷新 */
const indexVersion = (root: string, rows = indexRows(root)): string =>
  fingerprint([rows.map((r) => [r.id, r.title, r.decisions, r.node.label, r.reason, r.tasks, r.last ?? null]), listArchived(root).map((a) => a.id)]);

/** 变更页版本号：状态、原因、节点、任务数、最后一条事件与被审内容哈希。等待进程起停太频繁，不算在内 */
function changeVersion(root: string, id: string): string {
  const st = deriveStatus(root, id);
  // 批注记录也算：发送或被 Agent 读取后提示刷新，记录面板才跟得上
  const notes = listFeedback(root, id).map((n) => [n.at, n.read]);
  return fingerprint([st.status, st.reason, workNode(root, id, st).label, st.tasks, readEvents(root, id).at(-1)?.at ?? null, hashFiles(root, reviewedFiles(root, id)), notes]);
}

function approvalHistory(root: string, id: string): string {
  const approvals = readEvents(root, id).filter((event) => event.type === 'approved');
  if (!approvals.length) return '';
  const asked = (loadChangeMeta(root, id)?.decisions?.length ?? 0) > 0;
  const items = approvals.slice().reverse().map((event) => {
    if (event.type !== 'approved') return '';
    const decisions = event.decisions?.length
      ? `<ul>${event.decisions.map((decision) => `<li><span>${esc(decision.question)}</span><b>${esc(decision.answer)}</b>${decision.reason ? `<small>理由：${esc(decision.reason)}</small>` : ''}</li>`).join('')}</ul>`
      : asked ? '<p>在终端批准：待拍板事项按推荐项记录。</p>' : '<p>本次批准没有待拍板事项。</p>';
    return `<li><time datetime="${esc(event.at)}">${esc(when(event.at))}</time> · 批准人 ${esc(event.actor)}<br><code title="${esc(event.hash)}">版本 ${esc(event.hash.slice(7, 19))}</code>${decisions}</li>`;
  }).join('');
  return `<details class="df-approval-history"><summary>批准记录（${approvals.length}）</summary><ol>${items}</ol></details>`;
}

/** 页边栏对话：已发批注与事件日志按时间合并，只用记录里有的，不编造 Agent 的话。人写的文字一律转义 */
function thread(root: string, id: string, total: number): string {
  const time = (at: string) => `<time datetime="${esc(at)}">${esc(when(at))}</time>`;
  const items: { at: string; html: string }[] = listFeedback(root, id).map((fb) => ({
    at: fb.at,
    html: `<li class="df-msg-me"><p class="df-who">你 · ${time(fb.at)}</p>${fb.items.map((it) => `<div class="df-bub">${it.quote ? `<blockquote><small>${esc(it.panel)}</small>${esc(it.quote)}</blockquote>` : ''}<p>${esc(it.note)}</p></div>`).join('')}<p class="df-receipt"${fb.read ? ' data-read' : ''}>${fb.read ? 'Agent 已读' : '未读'}</p></li>`,
  }));
  // 过程记录：图标 + 文字 + 右侧时间；通过的打勾，未通过的标红
  const line = (at: string, text: string, tone = '') => `<li class="df-event"${tone ? ` data-${tone}` : ''}><span>${esc(text)}</span>${time(at)}</li>`;
  const event = (at: string, text: string, tone = '') => items.push({ at, html: line(at, text, tone) });
  const asked = (loadChangeMeta(root, id)?.decisions?.length ?? 0) > 0;
  const done = new Set<string>();
  let run: { at: string; html: string } | null = null;
  for (const e of readEvents(root, id)) {
    // 只有对话里显示的事件才打断「完成任务」的合并；证据记录等不显示的事件跳过
    if (['approved', 'apply-started', 'verified', 'audited', 'archived'].includes(e.type)) run = null;
    if (e.type === 'approved') {
      done.clear(); // 重新批准后从这一轮重新数
      const picks = e.decisions?.length
        ? `<ul>${e.decisions.map((d) => `<li>${esc(d.question)} → <b>${esc(d.answer)}</b>${d.reason ? `<small>理由：${esc(d.reason)}</small>` : ''}</li>`).join('')}</ul>`
        : asked ? '<p>在终端批准：待拍板事项按推荐项记录。</p>' : '';
      // 批准卡收成的一行：谁、何时、批的哪一版，下面是拍板结论
      items.push({ at: e.at, html: `<li class="df-msg-seal"><section class="df-acard" data-resolved aria-label="批准记录"><header class="df-acard-h"><span class="df-tile" aria-hidden="true">${ICON_OK}</span><div><b>你批准了这一版</b><small>${time(e.at)} · ${esc(e.actor)} · <code title="${esc(e.hash)}">${esc(e.hash.slice(7, 19))}</code></small></div></header>${picks ? `<div class="df-picks">${picks}</div>` : ''}</section></li>` });
    } else if (e.type === 'apply-started') event(e.at, 'Agent 开工');
    else if (e.type === 'task-done') {
      // 连续的任务完成合并成一行，显示到这一段为止完成了几个
      done.add(e.task);
      const text = `Agent 完成任务 ${Math.min(done.size, total || done.size)}/${total || done.size}`;
      if (run) run.html = line(e.at, text, 'ok');
      else { event(e.at, text, 'ok'); run = items.at(-1)!; }
    } else if (e.type === 'verified') event(e.at, e.result === 'pass' ? '验证通过' : e.result === 'fail' ? '验证未通过' : '验证结果未知', e.result === 'pass' ? 'ok' : e.result === 'fail' ? 'bad' : '');
    else if (e.type === 'audited') event(e.at, e.verdict === 'pass' ? `独立复核通过（${e.reviewer}）` : `独立复核未通过（${e.reviewer}）`, e.verdict === 'pass' ? 'ok' : 'bad');
    else if (e.type === 'archived') event(e.at, '已归档', 'ok');
  }
  // 时间相同的保持原顺序：sort 是稳定的
  return items.sort((a, b) => a.at.localeCompare(b.at)).map((x) => x.html).join('');
}

const ICON_OK = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_DOC = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2h8v12H4zM6 6h4M6 9h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const ICON_BOX = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2.5 5L8 2.5 13.5 5v6L8 13.5 2.5 11zM2.5 5L8 7.5 13.5 5M8 7.5v6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const ARROW = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><path d="M1 7h11M8 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

/** 任务进度：每个任务一格，做完的涂黑；超过 12 个任务按比例画 12 格 */
function ticks(tasks: { done: number; total: number } | null): string {
  if (!tasks?.total) return '';
  const n = Math.min(tasks.total, 12);
  const on = Math.round((tasks.done / tasks.total) * n);
  return `<span class="ticks" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' data-on' : ''}></i>`).join('')}</span>`;
}

function index(root: string, token: string): string {
  const rows = indexRows(root);
  const human = rows.filter((r) => r.node.human);
  const agent = rows.filter((r) => !r.node.human);
  const archived = archivedRows(root);
  // 首屏先说事实：几个变更等你；总数放在副标题
  const heading = `<header data-v="${indexVersion(root, rows)}"><p class="df-kicker">变更总览</p><h1>${human.length ? `轮到你处理 <em>${human.length}</em> 个变更` : '没有要你处理的变更'}</h1><p class="lead">共 ${rows.length} 个进行中，Agent 在做 ${agent.length} 个；已归档 ${archived.length} 个。</p></header>`;
  const turn = human.length ? `<section aria-labelledby="df-turn"><h2 id="df-turn">${caret}轮到你 <small>${human.length}</small></h2>${human.map((r) => `<article class="df-slip"><div>
<a class="df-slip-title" href="/${token}/c/${r.id}">${esc(r.title || r.id)}</a>${r.title ? `<span class="change-id">${esc(r.id)}</span>` : ''}
<p class="df-slip-node"><b>${esc(r.node.label)}</b><span>${r.node.label === '待你批准' && r.decisions ? `审批前有 ${r.decisions} 项决定需要你确认` : esc(r.reason)}</span></p></div>
<a class="review-link" href="/${token}/c/${r.id}">进入审查${ARROW}</a></article>`).join('')}</section>` : '';
  const active = agent.length
    ? `<div class="df-card"><table class="active"><thead><tr><th>变更</th><th>工作节点</th><th>任务进度</th><th>最后活动</th></tr></thead><tbody>${agent.map((r) => `<tr>
<td><a class="id" href="/${token}/c/${r.id}">${esc(r.title || r.id)}</a>${r.title ? `<span class="change-id">${esc(r.id)}</span>` : ''}</td>
<td><span class="node">${esc(r.node.label)}</span><span class="reason">${esc(r.reason)}</span></td>
<td class="num">${r.tasks ? `${r.tasks.done} / ${r.tasks.total}` : '—'}${ticks(r.tasks)}</td>
<td class="num">${ago(r.last)}${r.stale === null ? '' : `<span class="stale">${staleText(r.stale)}</span>`}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="empty">${rows.length ? '没有 Agent 正在处理的变更。' : '没有进行中的变更。Agent 用 tenon-propose 写好方案后，会出现在这里。'}</p>`;
  const arch = archived.length
    ? `<div class="df-card"><table class="arch"><thead><tr><th>变更</th><th>归档时间</th></tr></thead><tbody>${archived.map((a) => `<tr>
<td><a class="id" href="/${token}/a/${esc(a.id)}">${esc(a.title || a.id)}</a>${a.title ? `<span class="change-id">${esc(a.id)}</span>` : ''}</td><td class="num">${ago(a.archived_at ?? undefined)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="empty">没有已归档的变更。</p>';
  return SHELL(token, 'Tenon 审查台', `${heading}${turn}
<section aria-labelledby="df-active"><h2 id="df-active">Agent 进行中 <small>${agent.length}</small></h2>${active}</section>
<details class="df-archived" id="archived"><summary><h2>已归档 <small>${archived.length}</small></h2></summary>${arch}</details>
<button type="button" class="df-new" hidden>有新进展，点此刷新</button>
<script>
(() => {
  const v = document.querySelector('[data-v]').dataset.v;
  // 已归档列表的展开状态跟着历史记录走：刷新后保持
  const archived = document.querySelector('.df-archived');
  archived.open = Boolean(history.state && history.state.reviewArchived) || location.hash === '#archived';
  archived.addEventListener('toggle', () => history.replaceState({ ...history.state, reviewArchived: archived.open }, ''));
  const tip = document.querySelector('.df-new');
  tip.addEventListener('click', () => location.reload());
  const timer = setInterval(async () => {
    try {
      const j = await (await fetch(location.pathname.replace(/\\/?$/, '/state'))).json();
      if (j.v !== v) { tip.hidden = false; clearInterval(timer); }
    } catch { /* 审查台停了：不提示 */ }
  }, 5000);
})();
</script>`, sidebar(root, token, 'overview'), `<nav class="df-crumbs" aria-label="位置">${token.includes('/') ? `<a href="/${top(token)}/">全部项目</a>${SEP}` : ''}<span>${esc(basename(root))}</span></nav>`);
}

/** 已归档变更的只读页：顶栏带返回路径，没有操作、批注和状态轮询 */
const ARCHIVED_BAR = (root: string, token: string) => `<style>${archivedStyle}${foldStyle}${shellStyle}</style>${sidebar(root, token, 'archived')}<header class="df-bar df-ro">${masthead(top(token), crumbs(token, '已归档，只读'))}</header>
<p class="df-ro-note">这是归档快照，只读。规范增量已合并进 specs/。</p>${WRAP_SCRIPT}`;

// 渲染器生成的页面（变更页、已归档页）套进外框：侧栏在左，顶栏与正文放进白色主面板
const WRAP_SCRIPT = `<script>
(() => {
  const main = document.createElement('div');
  main.className = 'df-main';
  const side = document.querySelector('.df-side');
  document.body.classList.add('df-app');
  document.body.prepend(side, main);
  main.append(document.querySelector('.df-bar'), document.querySelector('.df-desk') || document.querySelector('.am-doc'));
  const note = document.querySelector('.df-ro-note');
  if (note) document.querySelector('.am-head').append(note);
})();
</script>`;

// 版式：把顶栏、校样纸和页边栏排好；首个面板「进展与待办」拆开，进度行进页头、待拍板事项进页边栏；生成页内导航
const LAYOUT_SCRIPT = `<script>
(() => {
  const bar = document.querySelector('.df-bar');
  const desk = document.querySelector('.df-desk');
  const margin = desk.querySelector('.df-margin');
  const doc = document.querySelector('.am-doc');
  const head = doc.querySelector('.am-head');
  const nav = document.querySelector('.df-toc');
  // 套进外框：侧栏在左，顶栏和正文、对话栏放进白色主面板
  const main = document.createElement('div');
  main.className = 'df-main';
  document.body.classList.add('df-app');
  document.body.prepend(document.querySelector('.df-side'), main);
  main.append(bar, desk);
  desk.prepend(doc);
  head.append(document.querySelector('.df-headmeta'));
  const first = doc.querySelector('.am-panel');
  const stages = first.querySelector('.df-stages');
  if (stages) head.append(stages);
  // 拍板区只在批准卡里有；已批准的结论显示在对话里收起的那一行
  const decision = margin.querySelector('.df-decision');
  const h3 = first.querySelector('.am-md h3');
  // 没有待拍板也没有已拍板的事项时不搬，页边栏这一块因 :empty 隐藏
  if (decision && h3 && first.querySelector('fieldset.am-ask')) {
    const rest = [];
    for (let n = h3.nextElementSibling; n; n = n.nextElementSibling) rest.push(n);
    decision.append(h3, ...rest, ...first.querySelectorAll('fieldset.am-ask'));
  }
  // 待拍板事项默认选中：重新批准时选上次批准的结论并标「上次选的」，否则选推荐项
  let last = [];
  try { last = JSON.parse((decision && decision.dataset.last) || '[]'); } catch { /* 数据坏了：按推荐项 */ }
  const asks = decision ? [...decision.querySelectorAll('fieldset.am-ask')] : [];
  const warn = document.querySelector('.df-ask-warn');
  // 选了非推荐项：方案正文是按推荐项写的，提示人批准后多半要再批一次，并给出「发给 Agent 改方案」
  const review = () => {
    let n = 0;
    for (const ask of asks) {
      const picked = ask.querySelector('.am-ask-opt input:checked');
      const off = !!picked && !picked.hasAttribute('data-suggested');
      if (off) n++;
      const why = ask.querySelector('.df-ask-why');
      why.hidden = !off && !why.querySelector('input').value.trim();
    }
    if (!warn) return;
    warn.hidden = !n;
    const head = document.createElement('b');
    head.textContent = '你改选了 ' + n + ' 项拍板。';
    const more = document.createElement('span');
    more.textContent = '方案是按推荐项写的：规范或验收依赖这一项时，批准后 Agent 会停下来改方案，再请你批一次。也可以先发给 Agent 改好再批。';
    warn.querySelector('p').replaceChildren(head, more);
  };
  asks.forEach((ask, k) => {
    const options = [...ask.querySelectorAll('.am-ask-opt input')];
    const prev = last[k];
    const before = prev && options[prev.i];
    if (before) {
      // 标记不看当前选中哪项：浏览器刷新时会恢复人刚才点过的选项
      if (!ask.querySelector(':checked')) before.checked = true;
      const tag = document.createElement('span');
      tag.className = 'df-ask-last';
      tag.textContent = '上次选的';
      before.closest('.am-ask-opt').querySelector('.am-ask-label').append(tag);
    }
    const recommended = ask.querySelector('input[data-suggested]');
    if (recommended && !ask.querySelector(':checked')) recommended.checked = true;
    // 理由：选了非推荐项时出现，记进批准记录，之后问「为什么」能查到
    const why = document.createElement('label');
    why.className = 'df-ask-why';
    const cap = document.createElement('span');
    cap.textContent = '理由（选填，记进批准记录）';
    const box = document.createElement('input');
    box.type = 'text';
    box.maxLength = 200;
    box.setAttribute('aria-label', '理由');
    // 写了一半的理由存在本地：刷新、发给 Agent 后回来不丢；批准成功后清掉
    const whyKey = 'df-why:' + location.pathname + ':' + k;
    let saved = null;
    try { saved = localStorage.getItem(whyKey); } catch { /* 没有 localStorage：不保存 */ }
    box.value = saved !== null ? saved : (prev && prev.reason) || '';
    box.addEventListener('input', () => { try { localStorage.setItem(whyKey, box.value); } catch { /* 同上 */ } });
    why.append(cap, box);
    ask.append(why);
    ask.addEventListener('change', review);
    // 窄窗口里收成一行，点「改选」展开；没有选中项的一开始就展开
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'df-ask-edit';
    const flip = (open) => { ask.toggleAttribute('data-open', open); edit.textContent = open ? '收起' : '改选'; edit.setAttribute('aria-expanded', String(open)); };
    edit.addEventListener('click', () => flip(!ask.hasAttribute('data-open')));
    ask.append(edit);
    flip(!ask.querySelector(':checked'));
  });
  review();
  first.classList.add('df-moved');
  head.after(nav);
  const SHORT = { 方案要点与影响范围: '要点', 批准后的提交: '提交', 批注后的改动: '改动', 验收矩阵: '验收', 验收方式: '验收', 规范增量: '规范', 任务与依赖: '任务', 被审文件与内容哈希: '文件' };
  const panels = [...doc.querySelectorAll('.am-panel[id]')].filter((p) => !p.classList.contains('df-moved'));
  const links = panels.map((p) => {
    const h2 = p.querySelector('h2');
    const name = ((h2.firstChild || {}).textContent || '').trim();
    const full = ((p.querySelector('.am-panel-id:not(.df-noid)') || {}).textContent || '').trim() + ' ' + h2.textContent.trim();
    const a = document.createElement('a');
    a.href = '#' + p.id;
    a.textContent = SHORT[name] || name;
    a.title = full.trim();
    a.setAttribute('aria-label', full.trim());
    if (/与上次批准相同/.test(h2.textContent)) a.dataset.same = '';
    // 折叠的面板先展开再跳过去
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (p.classList.contains('df-closed')) p.querySelector('.am-panel-head').click();
      p.scrollIntoView({ block: 'start' });
      history.replaceState(null, '', '#' + p.id);
    });
    nav.append(a);
    return a;
  });
  // 当前面板：标题已经滚过导航下沿的最后一个；导航跟着把当前项滚进视野
  let queued = false;
  const mark = () => {
    queued = false;
    const line = nav.getBoundingClientRect().bottom + 24;
    let cur = 0;
    panels.forEach((p, i) => { if (p.getBoundingClientRect().top <= line) cur = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) cur = panels.length - 1;
    links.forEach((a, i) => {
      const on = i === cur;
      if (on && a.getAttribute('aria-current') !== 'true') nav.scrollTo({ left: a.offsetLeft - 40 });
      a.setAttribute('aria-current', String(on));
    });
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; setTimeout(mark, 60); } }, { passive: true });
  mark();
  // 对话打开时停在批准卡或归档卡的开头；没有卡片时停在最后
  const thread = margin.querySelector('.df-thread');
  const card = thread.querySelector('.df-card-li');
  thread.scrollTop = card ? card.offsetTop - thread.offsetTop - 12 : thread.scrollHeight;
})();
</script>`;

const BAR_SCRIPT = `<script>
(() => {
  const bar = document.querySelector('.df-bar');
  // 批准、归档的消息写在卡片里；其余写在输入框上方
  const line = document.querySelector('.df-dock .df-msg');
  const msg = document.querySelector('#df-card .df-msg') || line;
  const base = location.pathname.replace(/\\/$/, '');
  // 刷新前记下滚动位置和展开的面板，刷新后恢复：折叠脚本在前面已把 A–E 收起
  const viewKey = 'df-view:' + base;
  const panels = () => [...document.querySelectorAll('.am-panel[id]')];
  const reload = () => {
    try { sessionStorage.setItem(viewKey, JSON.stringify({ y: scrollY, open: panels().filter((p) => !p.classList.contains('df-closed')).map((p) => p.id) })); } catch { /* 没有 sessionStorage：照常刷新 */ }
    location.reload();
  };
  try {
    const view = JSON.parse(sessionStorage.getItem(viewKey) || 'null');
    sessionStorage.removeItem(viewKey);
    if (view) {
      for (const p of panels()) if (view.open.includes(p.id) && p.classList.contains('df-closed')) p.querySelector('.am-panel-head').click();
      requestAnimationFrame(() => scrollTo(0, view.y));
    }
  } catch { /* 记录损坏：按默认折叠显示 */ }
  const tell = (el, text, err) => { if (err) el.dataset.tone = 'err'; else delete el.dataset.tone; el.textContent = text; };
  const say = (text, err) => tell(msg, text, err);
  // 批准成功后刷新页面：把刚记录的结论带过来显示一次
  const flashKey = 'df-flash:' + base;
  try { const flash = sessionStorage.getItem(flashKey); sessionStorage.removeItem(flashKey); if (flash) tell(line, flash); } catch { /* 没有 sessionStorage：不回显 */ }
  const post = async (action, body, done) => {
    const btns = [...document.querySelectorAll('button[data-df]')];
    const fail = (text) => { btns.forEach((x) => { x.disabled = false; }); say(text, true); };
    btns.forEach((x) => { x.disabled = true; });
    say('处理中…');
    try {
      const r = await fetch(base + '/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.ok) return fail(j.error + (j.hint ? '（' + j.hint + '）' : ''));
      done ? done() : reload();
    } catch { fail('审查台没有响应：tenon review 还在运行吗？'); }
  };
  // 不定时整页刷新：后台查状态，变了只在顶栏提示，人点了才刷新
  const tip = document.querySelector('.df-new');
  const wait = document.querySelector('.df-wait');
  tip.addEventListener('click', () => {
    // 有没发送的批注或批注框开着时不刷新：刷新会打断人正在写的东西
    if (document.documentElement.dataset.dfHold) return tell(line, '先发送或删除没发送的批注、关掉批注框，再刷新', true);
    reload();
  });
  const timer = setInterval(async () => {
    try {
      const j = await (await fetch(base + '/state')).json();
      if (j.waiting !== wait.hasAttribute('data-on')) {
        if (j.waiting) wait.dataset.on = ''; else delete wait.dataset.on;
        wait.textContent = j.waiting ? 'Agent 正在等待' : '没有 Agent 在等待';
      }
      if (j.v !== bar.dataset.v) { tip.hidden = false; clearInterval(timer); }
      // 被审文件变了：这一页批不了，批准按钮先变灰，不等人点了才报「页面已过期」
      if (j.hash && j.hash !== bar.dataset.hash) for (const b of document.querySelectorAll('[data-df="approve"]')) {
        b.disabled = true; b.dataset.stale = ''; b.textContent = '方案已更新，刷新后再批准';
      }
    } catch { /* 审查台停了：不提示 */ }
  }, 5000);
  // 确认批准之前又改了拍板或理由：按钮复原，重新核对
  const disarm = (e) => {
    const b = document.querySelector('[data-df="approve"][data-armed]');
    if (!b || !(e.target.closest && e.target.closest('.df-decision'))) return;
    delete b.dataset.armed;
    b.innerHTML = b.dataset.label || '批准此版本';
    say('');
  };
  document.addEventListener('change', disarm);
  document.addEventListener('input', disarm);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-df]');
    if (!b) return;
    const a = b.dataset.df;
    if (a === 'approve' && 'stale' in b.dataset) return say('方案已更新：刷新页面，看过最新内容后再批准', true);
    if (a === 'approve' && Number(document.documentElement.dataset.dfNotes || 0) > 0) return say('还有没发送的批注：先发送或删除，再批准', true);
    // 待拍板事项按顺序提交选中项的序号（没选的用推荐项）和理由。
    // 有待拍板事项时点两次：第一次在消息栏写出将记录的结论和理由，人核对后再点一次才批准
    if (a === 'approve') {
      const asks = [...document.querySelectorAll('.df-decision fieldset.am-ask')];
      const picks = asks.map((f) => {
        const inputs = [...f.querySelectorAll('.am-ask-opt input')];
        const i = inputs.findIndex((x) => x.checked);
        return i >= 0 ? i : inputs.findIndex((x) => x.hasAttribute('data-suggested'));
      });
      const reasons = asks.map((f) => { const x = f.querySelector('.df-ask-why input'); return x ? x.value.trim() : ''; });
      const label = (f, i) => {
        const l = f.querySelectorAll('.am-ask-opt .am-ask-label')[i];
        return l ? [...l.childNodes].filter((n) => !(n.classList && n.classList.contains('df-ask-last'))).map((n) => n.textContent).join('').trim() : '';
      };
      const lines = asks.map((f, k) => f.querySelector('.am-ask-q').textContent.trim() + ' → ' + label(f, picks[k]) + (reasons[k] ? '（理由：' + reasons[k] + '）' : '（未写理由）'));
      if (asks.length && !b.dataset.armed) {
        b.dataset.armed = '1';
        b.dataset.label = b.innerHTML;
        b.textContent = '确认批准';
        return say('将记录：' + lines.join('；') + '。核对无误再点一次「确认批准」；要改就直接改选，按钮会复原');
      }
      const clear = () => {
        asks.forEach((f, k) => { try { localStorage.removeItem('df-why:' + location.pathname + ':' + k); } catch { /* 没有 localStorage */ } });
        try { sessionStorage.setItem(flashKey, '已批准' + (lines.length ? '，已记录：' + lines.join('；') : '')); } catch { /* 没有 sessionStorage：不回显 */ }
        reload();
      };
      post('approve', { hash: b.dataset.hash, answers: picks, reasons }, clear);
    }
    // 不用浏览器原生确认框：内嵌浏览器会屏蔽它，点了没有反应。改为同一个按钮点两次
    if (a === 'archive') {
      if (b.dataset.armed) post('archive', {}, () => { location.href = bar.dataset.home; });
      else { b.dataset.armed = '1'; b.textContent = '再点一次确认归档'; say('归档即认可验收矩阵里的全部证据：会先运行 project.yaml 的检查，通过后把规范增量合并进 specs/，变更目录移到 archive'); }
    }
  });
  // 键盘：焦点不在输入框时，⌘/Ctrl+Enter 等于点卡片里的主按钮；Esc 把光标移到输入框
  const typed = document.querySelector('.df-say textarea');
  const later = document.querySelector('[data-later]');
  if (later) later.addEventListener('click', () => typed.focus());
  document.addEventListener('keydown', (e) => {
    // 只让文字输入框留着 ⌘/Ctrl+Enter（那里是发送）；拍板的单选框不算，选完直接按 ⌘↵ 批准
    if (e.target.closest && e.target.closest('textarea,select,[contenteditable],.df-note,input:not([type=radio]):not([type=checkbox]):not([type=button]):not([type=submit])')) return;
    const main = document.querySelector('#df-card [data-df]');
    if (main && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!main.disabled) main.click(); }
    else if (e.key === 'Escape' && typed && !document.querySelector(':popover-open')) typed.focus();
  });
  // 窄窗口的「去批准」：滚到对话里的卡片
  const go = document.querySelector('.df-go');
  if (go) go.addEventListener('click', (e) => { e.preventDefault(); document.getElementById('df-card').scrollIntoView({ block: 'center', behavior: 'smooth' }); });
})();
</script>`;

// 选中文字批注：只在审查台注入。批注列在页边栏，正文里用红线标出原文，悬停批注时画引线连回原文。
// 所有人写的文字都用 textContent 显示，不拼进 HTML
const FEEDBACK_SCRIPT = `<script>
(() => {
  const root = document.documentElement;
  const bar = document.querySelector('.df-bar');
  const base = location.pathname.replace(/\\/$/, '');
  const key = 'df-notes:' + base;
  let mem = [];
  const load = () => { try { return JSON.parse(sessionStorage.getItem(key) || '[]'); } catch { return mem; } };
  const save = (list) => { mem = list; try { sessionStorage.setItem(key, JSON.stringify(list)); } catch { /* 没有 sessionStorage 时只存在内存里 */ } };
  const bytes = (s) => new TextEncoder().encode(s).length;
  const cut = (s, n) => {
    if (bytes(s) <= n) return s;
    let text = '';
    let size = bytes('…');
    for (const char of s) {
      size += bytes(char);
      if (size > n) break;
      text += char;
    }
    return text + '…';
  };
  const note = document.querySelector('.df-note');
  const box = document.querySelector('.df-notes');
  const list = box.querySelector('ol');
  const count = box.querySelector('h2 small');
  const send = document.querySelector('[data-fb=send]');
  const typed = document.querySelector('.df-say textarea');
  const msg = document.querySelector('.df-dock .df-msg');
  const wait = document.querySelector('.df-wait');
  const leader = document.querySelector('.df-leader');
  const doc = document.querySelector('.am-doc');
  const say = (text, err) => { if (err) msg.dataset.tone = 'err'; else delete msg.dataset.tone; msg.textContent = text; };
  // 在正文里找回引用的原文：空白压成一个空格后逐字比对（引用本身也是这样压过的）
  let text = null;
  let map = [];
  const locate = (quote) => {
    const q = quote.replace(/…$/, '');
    if (!q) return null;
    if (text === null) {
      text = '';
      const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        for (let i = 0; i < n.data.length; i++) {
          const space = /\\s/.test(n.data[i]);
          if (space && (!text || text.endsWith(' '))) continue;
          text += space ? ' ' : n.data[i];
          map.push([n, i]);
        }
      }
    }
    const at = text.indexOf(q);
    if (at < 0) return null;
    const range = document.createRange();
    range.setStart(map[at][0], map[at][1]);
    range.setEnd(map[at + q.length - 1][0], map[at + q.length - 1][1] + 1);
    return range;
  };
  let ranges = [];
  let active = null;
  const hide = () => {
    delete leader.dataset.on;
    if (active) delete active.dataset.on;
    active = null;
    CSS.highlights?.delete('df-marked-on');
  };
  // 引线：从页边批注的左沿画到正文里那段原文的末尾；窄窗口不画
  const draw = (li) => {
    hide();
    active = li;
    li.dataset.on = '';
    const range = ranges[Number(li.dataset.i)];
    if (!range) return;
    CSS.highlights?.set('df-marked-on', new Highlight(range));
    if (innerWidth < 1100) return;
    const end = [...range.getClientRects()].filter((r) => r.width).at(-1);
    const card = li.getBoundingClientRect();
    if (!end || end.bottom < bar.getBoundingClientRect().bottom || end.top > innerHeight) return;
    // 直角引线：卡片 → 纸与页边栏之间的空隙 → 原文所在行的高度 → 停在纸的右边白里，原文本身由加深的红底标出。
    // 引线不进正文：校样上红线划字是删除，划在字下又像下划线
    const sheet = document.querySelector('.am-doc').getBoundingClientRect();
    const gx = Math.round((sheet.right + card.left) / 2);
    const y1 = Math.round(card.top + 20);
    const x2 = Math.round(sheet.right - 20);
    const gy = Math.round((end.top + end.bottom) / 2);
    leader.querySelector('path').setAttribute('d', 'M' + card.left + ' ' + y1 + 'H' + gx + 'V' + gy + 'H' + x2);
    leader.querySelector('circle').setAttribute('cx', String(x2));
    leader.querySelector('circle').setAttribute('cy', String(gy));
    leader.dataset.on = '';
  };
  const sync = () => {
    const n = load().length;
    root.dataset.dfNotes = String(n);
    const t = typed.value.trim();
    if (n || t || note.matches(':popover-open')) root.dataset.dfHold = '1'; else delete root.dataset.dfHold;
    send.disabled = !n && !t;
    send.textContent = n ? '发送（含 ' + n + ' 条批注）' : '发送';
    count.textContent = n ? n + ' 条' : '';
  };
  const render = () => {
    hide();
    const items = load();
    list.replaceChildren(...items.map((it, i) => {
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.dataset.i = String(i);
      const where = document.createElement('small'); where.textContent = it.panel || '正文';
      const quote = document.createElement('q'); quote.textContent = it.quote;
      const body = document.createElement('p'); body.textContent = it.note;
      const del = document.createElement('button'); del.type = 'button'; del.dataset.fb = 'del'; del.dataset.i = String(i); del.textContent = '删除';
      del.setAttribute('aria-label', '删除这条批注');
      li.append(where, quote, body, del);
      return li;
    }));
    ranges = items.map((it) => locate(it.quote));
    if (CSS.highlights) CSS.highlights.set('df-marked', new Highlight(...ranges.filter(Boolean)));
    sync();
  };
  list.addEventListener('pointerover', (e) => { const li = e.target.closest('li'); if (li && li !== active) draw(li); });
  list.addEventListener('pointerleave', () => { if (!list.contains(document.activeElement)) hide(); });
  list.addEventListener('focusin', (e) => { const li = e.target.closest('li'); if (li) draw(li); });
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget)) hide(); });
  addEventListener('scroll', () => { if (active) draw(active); }, { capture: true, passive: true });
  addEventListener('resize', () => { if (active) draw(active); });
  // 点批注：跳回正文里的原文（在折叠的面板里就先展开）
  const jump = (li) => {
    const range = ranges[Number(li.dataset.i)];
    if (!range) return say('正文里找不到这段原文：可能跨了多段，或者被审文件已经改过', true);
    const el = range.startContainer.parentElement;
    const panel = el.closest('.am-panel.df-closed');
    if (panel) panel.querySelector('.am-panel-head').click();
    el.scrollIntoView({ block: 'center' });
    requestAnimationFrame(() => draw(li));
  };
  list.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && !e.target.closest('button')) jump(li); });
  list.addEventListener('keydown', (e) => { const li = e.target.closest('li'); if (li && e.target === li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); jump(li); } });
  // 写批注：选中正文或待拍板事项里的文字，弹出批注框
  let draft = null;
  let anchor = null;
  const elementOf = (node) => node && (node.nodeType === 1 ? node : node.parentElement);
  const where = (node) => {
    const el = elementOf(node);
    const panel = el && el.closest('.am-panel');
    if (panel) return [panel.querySelector('.am-panel-id:not(.df-noid)'), panel.querySelector('h2')].filter(Boolean).map((x) => x.textContent.trim()).join(' ');
    return el && el.closest('.df-decision') ? '待拍板事项' : '标题';
  };
  const position = () => {
    if (!anchor || !note.matches(':popover-open')) return;
    const r = anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0;
    const top = viewport?.offsetTop || 0;
    const width = viewport?.width || innerWidth;
    const height = viewport?.height || innerHeight;
    const above = r.top - note.offsetHeight - 12;
    note.style.left = Math.max(left + 8, Math.min(left + width - note.offsetWidth - 8, r.left)) + 'px';
    note.style.top = Math.max(top + 8, Math.min(top + height - note.offsetHeight - 8, above >= top + 8 ? above : r.bottom + 12)) + 'px';
  };
  const place = () => {
    if (note.contains(document.activeElement)) return;
    const sel = getSelection();
    const quote = sel && sel.rangeCount ? sel.toString().replace(/\\s+/g, ' ').trim() : '';
    if (!quote) return;
    const range = sel.getRangeAt(0);
    const ends = [range.startContainer, range.endContainer].map(elementOf);
    if (ends.some((el) => !el || !el.closest('.am-doc,.df-decision') || el.closest('.df-note,.df-toc,input,textarea,select,button,[contenteditable]'))) return;
    draft = { panel: cut([...new Set([range.startContainer, range.endContainer].map(where))].join(' → '), 200), quote: cut(quote, 400) };
    anchor = range.cloneRange();
    note.querySelector('blockquote').textContent = draft.quote;
    note.querySelector('textarea').value = '';
    note.querySelector('.df-err').textContent = '';
    if (CSS.highlights) CSS.highlights.set('df-quote', new Highlight(anchor));
    note.showPopover();
    position();
    note.querySelector('textarea').focus({ preventScroll: true });
    sync();
  };
  note.addEventListener('toggle', () => {
    if (!note.matches(':popover-open')) { CSS.highlights?.delete('df-quote'); anchor = null; }
    sync();
  });
  note.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); note.querySelector('[data-fb=note-save]').click(); } });
  document.addEventListener('pointerup', (e) => { if (!e.target.closest('.df-note,.df-notes')) setTimeout(place, 0); });
  document.addEventListener('keyup', (e) => { if (e.key === 'Shift') place(); });
  // 输入框：不引用原文直接写给 Agent，和没发送的批注一起发
  typed.addEventListener('input', sync);
  typed.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!send.disabled) send.click(); } });
  addEventListener('scroll', position, { capture: true, passive: true });
  addEventListener('resize', position);
  new ResizeObserver(position).observe(note);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  const err = (t) => { note.querySelector('.df-err').textContent = t; };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-fb]');
    if (!b) return;
    const a = b.dataset.fb;
    if (a === 'note-cancel') { note.hidePopover(); sync(); }
    if (a === 'note-save') {
      const text = note.querySelector('textarea').value.trim();
      if (!text) return err('写点意见再保存');
      if (bytes(text) > 2000) return err('意见超过 2000 字节，请精简');
      save([...load(), { ...draft, note: text }]);
      note.hidePopover(); getSelection().removeAllRanges(); render();
      // 宽窗口：页边栏滚到新批注，引线连回原文停一会儿；窄窗口不跳走，只在底栏提示
      const li = list.lastElementChild;
      if (innerWidth >= 1100) {
        li.scrollIntoView({ block: 'nearest' });
        requestAnimationFrame(() => draw(li));
        setTimeout(() => { if (active === li && !li.matches(':hover,:focus')) hide(); }, 1800);
      } else say('批注已保存，共 ' + load().length + ' 条未发送');
    }
    if (a === 'del') { const l = load(); l.splice(Number(b.dataset.i), 1); save(l); render(); }
    // 改选了拍板项：连同没发送的批注一起发给 Agent，请它按人选的项改方案，改完再批
    const optionText = (input) => {
      const label = input && input.closest('.am-ask-opt').querySelector('.am-ask-label');
      return label ? [...label.childNodes].filter((n) => !(n.classList && n.classList.contains('df-ask-last'))).map((n) => n.textContent).join('').trim() : '';
    };
    const changed = () => [...document.querySelectorAll('.df-decision fieldset.am-ask')].flatMap((f) => {
      const on = f.querySelector('.am-ask-opt input:checked');
      if (!on || on.hasAttribute('data-suggested')) return [];
      const pick = optionText(on);
      const why = (f.querySelector('.df-ask-why input') || {}).value || '';
      return [{ panel: '待拍板事项', quote: cut(f.querySelector('.am-ask-q').textContent.trim(), 400), note: cut('改选「' + pick + '」（方案按推荐项「' + optionText(f.querySelector('input[data-suggested]')) + '」写）。请把这一项的推荐改成「' + pick + '」，按它改规范、验收和设计，改完再请我批准。' + (why.trim() ? '\\n理由：' + why.trim() : ''), 2000) }];
    });
    if (a === 'send' || a === 'decide') {
      const t = typed.value.trim();
      if (bytes(t) > 2000) return say('写给 Agent 的话超过 2000 字节，请精简', true);
      const items = [...(a === 'decide' ? changed() : []), ...load(), ...(t ? [{ panel: '留言', quote: '', note: t }] : [])];
      if (!items.length) return;
      b.disabled = true;
      try {
        const r = await fetch(base + '/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hash: bar.dataset.hash, items }) });
        const j = await r.json();
        if (!j.ok) return say(j.error + (j.hint ? '（' + j.hint + '）' : ''), true);
        save([]); typed.value = ''; render();
        say(j.message);
        // 发出去的话要进对话：没有别的没写完的东西时，像点「有新进展」一样刷新
        if (!root.dataset.dfHold) document.querySelector('.df-new').click();
        if (j.waiting) wait.dataset.on = ''; else delete wait.dataset.on;
        wait.textContent = j.waiting ? 'Agent 正在等待' : '没有 Agent 在等待';
      } catch { say('审查台没有响应：tenon review 还在运行吗？', true); }
      finally { b.disabled = false; }
    }
  });
  render();
})();
</script>`;

function actionBar(root: string, id: string, token: string, hash: string): string {
  const st = deriveStatus(root, id);
  const node = workNode(root, id, st);
  const meta = loadChangeMeta(root, id);
  const asks = meta?.decisions?.length ?? 0;
  const notes = listFeedback(root, id);
  // 对话末尾的卡片：待批准时是批准卡，待归档时是归档卡；Agent 的那句话按状态生成，不是 Agent 的回复
  const agent = (text: string) => `<div class="df-agent"><span class="df-av" aria-hidden="true">✦</span><p class="df-pill">${esc(text)}</p></div>`;
  const head = (icon: string, title: string, sub: string, badge: string) => `<header class="df-acard-h"><span class="df-tile" aria-hidden="true">${icon}</span><div><b>${esc(title)}</b><small>${sub}</small></div>${badge}</header>`;
  let card = '';
  let go = '';
  if (st.status === 'draft' || st.status === 'rebase_required') {
    const again = st.status === 'rebase_required';
    const top = agent(again ? '批准后影响路径被改过，请重新看一遍再批准这一版。' : `方案写好了，看完正文后请批准这一版。${asks ? `有 ${asks} 项需要你拍板。` : ''}`);
    const kv = `<dl class="df-kv"><dt>版本</dt><dd><code title="${esc(hash)}">${esc(hash.slice(7, 19))}</code></dd><dt>改动</dt><dd>${meta?.affected_paths.length ?? 0} 个影响路径${st.tasks?.total ? ` · ${st.tasks.total} 项任务` : ''}</dd><dt>批注</dt><dd>${notes.length ? `${notes.length} 次已发送，${notes.filter((n) => n.read).length} 次已读` : '还没有发过'}</dd></dl>`;
    const badge = asks ? `<span class="df-badge" data-tone="amber">需拍板 ${asks}</span>` : '';
    let body: string;
    try {
      prepareApproval(root, id);
      const warn = asks ? '<div class="df-ask-warn" hidden><p></p><button type="button" data-fb="decide">发给 Agent 改方案</button></div>' : '';
      body = `<section class="df-decision" aria-label="拍板事项"${lastPicks(root, id)}></section>${warn}<p class="df-msg" role="status"></p><div class="df-tray"><button type="button" class="df-btn" data-ghost data-later>先提意见 <kbd>Esc</kbd></button><button type="button" class="df-btn" data-primary data-df="approve" data-hash="${esc(hash)}">批准此版本 <kbd>⌘↵</kbd></button></div>`;
      go = `<a class="df-go" href="#df-card"><span>${again ? '待你重新批准' : '待你批准'}${asks ? ` · ${asks} 项拍板` : ''}</span><b>去批准</b></a>`;
    } catch (e) {
      if (!(e instanceof DevflowError)) throw e;
      body = `<section class="df-decision" aria-label="拍板事项"${lastPicks(root, id)}></section><p class="df-note-line">现在不能批准：${esc(e.message)}${e.hint ? `。${esc(e.hint.replace(/\n/g, '；'))}` : ''}</p><p class="df-msg" role="status"></p>`;
    }
    card = `<li class="df-card-li">${top}<section class="df-acard" id="df-card" aria-label="批准请求">${head(ICON_DOC, again ? '重新批准这一版' : '批准方案，让 Agent 开工', esc(id), badge)}${kv}${body}</section></li>`;
  } else if (st.status === 'ready_to_archive') {
    const tasks = st.tasks?.total ? `<dl class="df-kv"><dt>任务</dt><dd>${st.tasks.done} / ${st.tasks.total} 完成</dd></dl>` : '';
    card = `<li class="df-card-li">${agent('复核通过了。确认没问题就归档，规范增量会合并进 specs/。')}<section class="df-acard" id="df-card" aria-label="归档请求">${head(ICON_BOX, '验收并归档', '先运行 project.yaml 的检查，通过后合并规范增量', '<span class="df-badge" data-tone="green">复核通过</span>')}${tasks}<p class="df-note-line">独立复核已通过，可以验收并归档。</p><p class="df-msg" role="status"></p><div class="df-tray"><button type="button" class="df-btn" data-primary data-df="archive">验收并归档 <kbd>⌘↵</kbd></button></div></section></li>`;
    go = '<a class="df-go" href="#df-card"><span>待你归档</span><b>去归档</b></a>';
  }
  // 对话最后一行：要你做什么，或 Agent 在做什么
  const state = `<li class="df-state"${node.human ? ' data-human' : ''}>${node.human ? `<b>${caret}轮到你：</b>` : ''}${esc(todoText(node, asks))}</li>`;
  const waiting = isWaiting(root, id);
  const human = node.human ? ' data-human' : '';
  const end = `<span class="df-wait"${waiting ? ' data-on' : ''}>${waiting ? 'Agent 正在等待' : '没有 Agent 在等待'}</span><button type="button" class="df-new" hidden>有新进展，点此刷新</button>`;
  return `<style>${workbenchStyle}${foldStyle}${shellStyle}</style>${sidebar(root, token, 'change')}
<header class="df-bar" data-home="/${token}/" data-hash="${esc(hash)}" data-v="${changeVersion(root, id)}">${masthead(top(token), crumbs(token, meta?.title || id), end)}</header>
<div class="df-headmeta"><code>${esc(id)}</code><b${human}>${statusLabels[st.status]}</b><span>${esc(st.reason)}</span></div>
<nav class="df-toc" aria-label="页内导航"></nav>
<div class="df-desk"><aside class="df-margin" aria-label="与 Agent 的对话">
<header class="df-chat-head"><h2>对话</h2>${approvalHistory(root, id)}</header>
<ol class="df-thread" aria-label="对话记录">${thread(root, id, st.tasks?.total ?? 0)}${card}${state}</ol>
<div class="df-dock"><p class="df-msg" role="status"></p><section class="df-notes" aria-labelledby="df-notes-h"><h2 id="df-notes-h">没发送的批注 <small></small></h2><ol></ol>
<div class="df-say"><textarea maxlength="2000" aria-label="写给 Agent" placeholder="写给 Agent…"></textarea><p class="df-hint"><button type="button" data-fb="send">发送</button>选中正文可引用 · ⌘↵ 发送</p></div></section></div>
</aside></div>${go}
<section class="df-note" popover="auto" role="dialog" aria-labelledby="df-note-h"><h2 id="df-note-h">${caret}写批注</h2><blockquote></blockquote><textarea maxlength="2000" aria-label="批注内容" placeholder="写下你对这段的意见（⌘/Ctrl + Enter 保存）"></textarea><p class="df-err" role="alert"></p><menu><button type="button" data-fb="note-cancel">取消</button><button type="button" data-fb="note-save">保存批注</button></menu></section>
<svg class="df-leader" aria-hidden="true" focusable="false"><path pathLength="1"/><circle r="3"/></svg>
${LAYOUT_SCRIPT}${BAR_SCRIPT}${FEEDBACK_SCRIPT}`;
}

/** 重新批准时页面要预选的上次结论：每个待拍板事项一项，{选项序号, 理由} 或 null；没有上次批准时为空 */
function lastPicks(root: string, id: string): string {
  const defs = loadChangeMeta(root, id)?.decisions ?? [];
  const prev = readEvents(root, id).findLast((e) => e.type === 'approved');
  if (!defs.length || prev?.type !== 'approved' || !prev.decisions?.length) return '';
  const picks = defs.map((d) => {
    const hit = prev.decisions!.find((p) => p.question === d.question);
    const i = hit ? d.options.indexOf(hit.answer) : -1;
    return i >= 0 ? { i, reason: hit!.reason ?? '' } : null;
  });
  return ` data-last="${esc(JSON.stringify(picks))}"`;
}

/** 页面提交的选项序号和理由 → 写进批准事件的结论；序号无效、数量对不上或理由太长时拒绝 */
function pickDecisions(root: string, id: string, answers: unknown, reasons?: unknown): { question: string; answer: string; reason?: string }[] {
  const defs = loadChangeMeta(root, id)?.decisions ?? [];
  if (!defs.length) return [];
  if (!Array.isArray(answers) || answers.length !== defs.length) throw new DevflowError('待拍板事项与页面不一致，未批准', '刷新页面后重试');
  if (reasons !== undefined && (!Array.isArray(reasons) || reasons.length !== defs.length || reasons.some((r) => typeof r !== 'string'))) throw new DevflowError('待拍板事项与页面不一致，未批准', '刷新页面后重试');
  return defs.map((d, i) => {
    const n = answers[i];
    if (!Number.isInteger(n) || n < 0 || n >= d.options.length) throw new DevflowError(`还没有选择：${d.question}`, '在页边栏选好后再批准');
    const reason = String((reasons as string[] | undefined)?.[i] ?? '').trim();
    if ([...reason].length > 200) throw new DevflowError(`理由超过 200 字：${d.question}`, '精简后再批准');
    return { question: d.question, answer: d.options[n], ...(reason ? { reason } : {}) };
  });
}

function run(root: string, id: string, action: string, body: Record<string, unknown>): string {
  switch (action) {
    case 'approve': {
      // 页面上的哈希必须等于此刻的内容哈希：人看到的就是被批准的
      if (prepareApproval(root, id).hash !== body.hash) throw new DevflowError('页面已过期：打开页面后被审文件又有改动，未批准', '刷新页面，看过最新内容后再批准');
      approve(root, id, String(body.hash), pickDecisions(root, id, body.answers, body.reasons), 'review');
      return '已批准';
    }
    case 'archive': {
      if (!pendingTx(root, id)) stageArchive(root, id);
      return `已归档到 ${commitArchive(root, id).target}`;
    }
    default:
      throw new DevflowError(`未知操作：${action}`);
  }
}

/** 执行一次人的操作：与 CLI 的同名命令一样持工作树锁、记使用记录 */
function act(root: string, id: string, action: string, body: Record<string, unknown>, version: string): string {
  const status = () => { try { return deriveStatus(root, id).status; } catch { return undefined; } };
  const handle = startUsage(root, { tool_version: version, command: action, change_id: id, status_before: status() });
  try {
    const message = withWorktreeLock(root, () => run(root, id, action, body));
    finishUsage(handle, { outcome: 'success', status_after: status(), reason_code: 'completed' });
    return message;
  } catch (e) {
    finishUsage(handle, { outcome: 'failure', status_after: status(), error_code: e instanceof DevflowError ? 'DEVFLOW_ERROR' : 'UNEXPECTED_ERROR', reason_code: 'command-failed' });
    throw e;
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new DevflowError('请求必须是 application/json');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new DevflowError('请求体过大');
    chunks.push(chunk);
  }
  let value: unknown;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new DevflowError('请求体不是合法的 JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DevflowError('请求体必须是 JSON 对象');
  return value as Record<string, unknown>;
}

const send = (res: ServerResponse, status: number, type: string, body: string) => {
  res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
};

/** 一个项目的请求。base 是该项目页面的路径前缀：前台审查台是令牌，常驻审查台是「令牌/p/项目」；parts 是前缀之后的路径段 */
async function handleProject(root: string, base: string, version: string, parts: string[], req: IncomingMessage, res: ServerResponse): Promise<void> {
  const post = req.method === 'POST';
  if (req.method === 'GET' && !parts.length) return send(res, 200, 'text/html', index(root, base));
  // 状态接口只读：页面拿它判断要不要提示刷新
  if (req.method === 'GET' && parts.length === 1 && parts[0] === 'state') return send(res, 200, 'application/json', JSON.stringify({ v: indexVersion(root) }));
  const id = parts[1] ?? '';
  if (parts[0] === 'a' && req.method === 'GET' && parts.length === 2 && CHANGE_ID.test(id) && listArchived(root).some((a) => a.id === id)) {
    return send(res, 200, 'text/html', renderArchived(root, id, ARCHIVED_BAR(root, base)));
  }
  if (parts[0] !== 'c' || !CHANGE_ID.test(id)) return send(res, 404, 'text/plain', 'not found');
  if (req.method === 'GET' && parts.length === 2) {
    requireChange(root, id);
    return send(res, 200, 'text/html', renderHtml(root, id, (hash) => actionBar(root, id, base, hash)).html);
  }
  if (req.method === 'GET' && parts.length === 3 && parts[2] === 'state') {
    requireChange(root, id);
    return send(res, 200, 'application/json', JSON.stringify({ v: changeVersion(root, id), waiting: isWaiting(root, id), hash: hashFiles(root, reviewedFiles(root, id)) }));
  }
  if (post && parts.length === 3 && parts[2] === 'feedback') {
    requireChange(root, id);
    // 批注不是批准材料：不持工作树锁、不写事件日志
    const n = saveFeedback(root, id, await readJson(req));
    const waiting = isWaiting(root, id);
    return send(res, 200, 'application/json', JSON.stringify({ ok: true, waiting, message: `已发送 ${n} 条批注${waiting ? '，Agent 会马上收到' : '；Agent 下次运行 tenon wait 时收到'}` }));
  }
  if (post && parts.length === 3) {
    requireChange(root, id);
    return send(res, 200, 'application/json', JSON.stringify({ ok: true, message: act(root, id, parts[2], await readJson(req), version) }));
  }
  return send(res, 404, 'text/plain', 'not found');
}

/** 本机服务：Host 必须是本机地址（防 DNS 重绑定），第一段必须是令牌，否则一律 404、不提示原因；route 处理令牌之后的部分 */
function localServer(token: string, route: (parts: string[], req: IncomingMessage, res: ServerResponse) => Promise<void>, sideOf: (parts: string[]) => string): Server {
  const server = createServer(async (req, res) => {
    const post = req.method === 'POST';
    let parts: string[] = [];
    try {
      const port = (server.address() as AddressInfo).port;
      parts = new URL(req.url ?? '/', 'http://x').pathname.split('/').filter(Boolean);
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '') || parts.shift() !== token) return send(res, 404, 'text/plain', 'not found');
      await route(parts, req, res);
    } catch (e) {
      if (!(e instanceof DevflowError)) {
        console.error(e);
        return send(res, 500, post ? 'application/json' : 'text/plain', post ? JSON.stringify({ ok: false, error: '内部错误，详见运行 tenon review 的终端' }) : '内部错误，详见运行 tenon review 的终端');
      }
      if (post) return send(res, 400, 'application/json', JSON.stringify({ ok: false, error: e.message, hint: e.hint }));
      return send(res, 400, 'text/html', SHELL(token, '无法显示', `<div class="df-error"><p><a href="/${token}/">← 首页</a></p><h1>${esc(e.message)}</h1><pre>${esc(e.hint ?? '')}</pre></div>`, sideOf(parts)));
    }
  });
  return server;
}

/** 前台审查台：一个项目，令牌每次启动重新生成 */
export function reviewServer(root: string, token: string, version: string): Server {
  requireInit(root);
  return localServer(token, (parts, req, res) => handleProject(root, token, version, parts, req, res), () => sidebar(root, token, ''));
}

/** 常驻审查台首页：每个已登记项目一块，写出待你处理的数量；目录不在了或打不开的标出原因 */
function projectsPage(token: string, projects: string[], stale: string | null): string {
  const blocks = projects.map((root) => {
    const name = esc(basename(root));
    const path = `<span class="change-id">${esc(root)}</span>`;
    if (!existsSync(root)) return `<tr><td>${pav(basename(root))}<span>${name}${path}</span></td><td colspan="2"><span class="reason" data-bad>找不到这个目录（已移动或删除）</span></td></tr>`;
    try {
      requireInit(root);
      const rows = indexRows(root);
      const human = rows.filter((r) => r.node.human).length;
      return `<tr><td>${pav(basename(root))}<span><a class="id" href="/${token}/p/${projectKey(root)}/">${name}</a>${path}</span></td><td class="num">${human ? `<span class="node" data-human><b>${human}</b> 个待你处理</span>` : '—'}</td><td class="num">${rows.length} 个进行中</td></tr>`;
    } catch (e) {
      if (!(e instanceof DevflowError)) throw e;
      return `<tr><td>${pav(basename(root))}<span>${name}${path}</span></td><td colspan="2"><span class="reason" data-bad>打不开：${esc(e.message)}</span></td></tr>`;
    }
  });
  const total = projects.length;
  const warn = stale ? `<p class="df-error">${esc(stale)}</p>` : '';
  return SHELL(token, 'Tenon 审查台', `${warn}<header><p class="df-kicker">常驻审查台</p><h1>${total ? `${total} 个项目` : '还没有登记的项目'}</h1><p class="lead">项目在运行 tenon init、update、render 时登记到这里。</p></header>
${total ? `<div class="df-card"><table class="active df-proj"><thead><tr><th>项目</th><th>待你处理</th><th>变更</th></tr></thead><tbody>${blocks.join('')}</tbody></table></div>` : ''}`, sidebar(null, token, 'projects'), '<nav class="df-crumbs" aria-label="位置"><span>全部项目</span></nav>');
}

/**
 * 常驻审查台：本机所有已登记项目，路径为 令牌/p/项目key/…，项目内的页面与前台审查台相同。
 * installed 返回此刻安装的 tenon 版本：升级后与运行中的 version 不同，首页提示重启
 */
export function residentServer(token: string, version: string, installed: () => string): Server {
  return localServer(token, async (parts, req, res) => {
    if (!parts.length && req.method === 'GET') {
      const now = installed();
      const stale = now !== version ? `常驻审查台运行的是 ${version}，已安装 ${now}：运行 tenon review --stop 再 tenon review --daemon 用上新版本` : null;
      return send(res, 200, 'text/html', projectsPage(token, listProjects(), stale));
    }
    const root = parts[0] === 'p' ? listProjects().find((p) => projectKey(p) === parts[1]) : undefined;
    if (!root || !existsSync(root)) return send(res, 404, 'text/plain', 'not found');
    requireInit(root);
    return handleProject(root, `${token}/p/${parts[1]}`, version, parts.slice(2), req, res);
  }, (parts) => {
    const root = parts[0] === 'p' ? listProjects().find((p) => projectKey(p) === parts[1]) : undefined;
    return sidebar(root ?? null, root ? `${token}/p/${parts[1]}` : token, '');
  });
}
