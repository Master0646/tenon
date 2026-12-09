// tenon review：本地审查台。由人在终端启动，之后在浏览器里批准、确认人工证据、归档。
// 只监听 127.0.0.1；所有地址都带启动时生成的随机令牌，令牌只打印在人的终端里。
// 与 requireHuman 一样，这不是防篡改，只防 Agent 越级。
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { commitArchive, pendingTx, stageArchive } from './archive.ts';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { dfOf, CHANGE_ID, DevflowError, hashFiles, listChanges, readEvents, requireChange, requireInit, reviewedFiles, withWorktreeLock } from './core.ts';
import { isWaiting, listFeedback, saveFeedback } from './feedback.ts';
import { documentStyle, joinery, masthead, overviewStyle, sharedStyle, workbenchStyle } from './review-style.ts';
import { renderArchived, renderHtml } from './render.ts';
import { approve, deriveStatus, listArchived, prepareApproval, staleHours, staleText, workNode, type Status } from './status.ts';
import { finishUsage, startUsage } from './usage.ts';
import { loadChangeMeta } from './validate.ts';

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

const SHELL = (token: string, title: string, body: string) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${sharedStyle}${overviewStyle}</style></head>
<body><header class="nav">${masthead(token)}</header><main>${body}</main></body></html>`;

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
  if (!approvals.length) return '<p class="df-approval-empty">尚无批准记录。</p>';
  const items = approvals.slice().reverse().map((event) => {
    if (event.type !== 'approved') return '';
    const decisions = event.decisions?.length
      ? `<ul>${event.decisions.map((decision) => `<li><span>${esc(decision.question)}</span><b>${esc(decision.answer)}</b></li>`).join('')}</ul>`
      : '<p>本次批准没有待拍板事项。</p>';
    return `<li><div class="df-approval-entry"><time datetime="${esc(event.at)}">${esc(event.at)}</time><span>批准人：${esc(event.actor)}</span></div><code title="${esc(event.hash)}">版本 ${esc(event.hash.slice(0, 12))}…</code>${decisions}</li>`;
  }).join('');
  return `<section class="df-approval-history"><h3>批准记录（${approvals.length}）</h3><ol>${items}</ol></section>`;
}

function index(root: string, token: string): string {
  const rows = indexRows(root);
  const human = rows.filter((r) => r.node.human);
  const first = human[0];
  const heading = `<h1>变更总览</h1><p class="lead">${rows.length} 个进行中的变更，其中 ${human.length} 个需要你处理。</p>`;
  const overview = first ? `${heading}<section class="focus">${joinery}<div class="focus-copy">
<span class="node">${esc(first.node.label)}</span><h2>${esc(first.title || first.id)}</h2>
<p>${first.node.label === '待你批准' && first.decisions ? `审批前有 ${first.decisions} 项决定需要你确认。` : esc(first.reason)}</p>
<a class="review-link" href="/${token}/c/${first.id}">进入审查 <span aria-hidden="true">→</span></a></div></section>`
    : `<header class="overview-idle"><div>${heading}</div>${joinery}</header>`;
  const body = rows.length
    ? `<table class="active"><thead><tr><th>变更</th><th>工作节点</th><th>任务进度</th><th>最后活动</th></tr></thead><tbody>${rows.map((r) => `<tr>
<td><a class="id" href="/${token}/c/${r.id}">${esc(r.title || r.id)}</a>${r.title ? `<span class="change-id">${esc(r.id)}</span>` : ''}</td>
<td><span class="node"${r.node.human ? ' data-human' : ''}>${esc(r.node.label)}</span><span class="reason">${esc(r.reason)}</span></td>
<td class="num">${r.tasks ? `${r.tasks.done} / ${r.tasks.total}` : '—'}${r.tasks?.total ? `<progress aria-label="任务进度" value="${r.tasks.done}" max="${r.tasks.total}"></progress>` : ''}</td>
<td class="num">${ago(r.last)}${r.stale === null ? '' : `<br><span class="stale">${staleText(r.stale)}</span>`}<span class="row-arrow" aria-hidden="true">→</span></td></tr>`).join('')}</tbody></table>`
    : '<p class="empty">没有进行中的变更。</p>';
  const archived = archivedRows(root);
  const arch = archived.length
    ? `<table class="arch"><thead><tr><th>变更</th><th>归档时间</th></tr></thead><tbody>${archived.map((a) => `<tr>
<td><a class="id" href="/${token}/a/${esc(a.id)}">${esc(a.title || a.id)}</a>${a.title ? `<span class="change-id">${esc(a.id)}</span>` : ''}</td><td class="num">${ago(a.archived_at ?? undefined)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="empty">没有已归档的变更。</p>';
  return SHELL(token, 'Tenon 审查台', `${overview}
<div class="change-tabs" role="tablist" aria-label="变更列表" data-v="${indexVersion(root, rows)}">
<button type="button" role="tab" id="tab-active" aria-controls="active" aria-selected="true">进行中 <small>${rows.length}</small></button>
<button type="button" role="tab" id="tab-archived" aria-controls="archived" aria-selected="false" tabindex="-1">已归档 <small>${archived.length}</small></button>
</div>
<section role="tabpanel" id="active" aria-labelledby="tab-active" tabindex="0">${body}</section>
<section role="tabpanel" id="archived" aria-labelledby="tab-archived" tabindex="0" hidden>${arch}</section>
<button type="button" class="df-new" hidden>有新进展，点此刷新</button>
<script>
(() => {
  const tablist = document.querySelector('.change-tabs');
  const v = tablist.dataset.v;
  const tabs = [...tablist.querySelectorAll('[role=tab]')];
  const select = (tab) => {
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
    }
  };
  const activate = (tab) => {
    select(tab);
    history.replaceState({ ...history.state, reviewTab: tab.id }, '');
  };
  select(tabs.find((tab) => tab.id === history.state?.reviewTab) || tabs[0]);
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (event) => {
      const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  }
  const tip = document.querySelector('.df-new');
  tip.addEventListener('click', () => location.reload());
  const timer = setInterval(async () => {
    try {
      const j = await (await fetch(location.pathname.replace(/\\/?$/, '/state'))).json();
      if (j.v !== v) { tip.hidden = false; clearInterval(timer); }
    } catch { /* 审查台停了：不提示 */ }
  }, 5000);
})();
</script>`);
}

/** 已归档变更的只读页：只有返回链接，没有操作栏、批注和状态轮询 */
const ARCHIVED_BAR = (token: string) => `<style>${sharedStyle}${documentStyle}</style><header class="df-ro">${masthead(token)}<p><a href="/${token}/">← 全部变更</a><span>已归档，只读</span></p></header>`;

const BAR_SCRIPT = `<script>
(() => {
  const bar = document.querySelector('.df-bar');
  const msg = document.querySelector('.df-msg');
  const dlg = document.querySelector('.df-dlg');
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
  const post = async (action, body, done) => {
    const btns = [...document.querySelectorAll('button[data-df]')];
    const fail = (text) => { btns.forEach((x) => { x.disabled = false; }); msg.dataset.tone = 'err'; msg.textContent = text; };
    btns.forEach((x) => { x.disabled = true; });
    delete msg.dataset.tone;
    msg.textContent = '处理中…';
    try {
      const r = await fetch(base + '/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.ok) return fail(j.error + (j.hint ? '（' + j.hint + '）' : ''));
      done ? done() : reload();
    } catch { fail('审查台没有响应：tenon review 还在运行吗？'); }
  };
  // 不定时整页刷新：后台查状态，变了只提示，人点了才刷新
  const tip = document.querySelector('.df-new');
  const wait = document.querySelector('.df-wait');
  tip.addEventListener('click', () => {
    // 有没发送的批注或对话框开着时不刷新：刷新会打断人正在写的东西
    if (dlg.open || document.documentElement.dataset.dfHold) { msg.dataset.tone = 'err'; msg.textContent = '先发送或删除没发送的批注、关掉对话框，再刷新'; return; }
    reload();
  });
  const timer = setInterval(async () => {
    try {
      const j = await (await fetch(base + '/state')).json();
      if (wait && j.waiting !== wait.hasAttribute('data-on')) {
        if (j.waiting) wait.dataset.on = ''; else delete wait.dataset.on;
        wait.textContent = j.waiting ? 'Agent 正在等待' : '没有 Agent 在等待：批注会在它下次运行 tenon wait 时送达';
      }
      if (j.v !== bar.dataset.v) { tip.hidden = false; clearInterval(timer); }
    } catch { /* 审查台停了：不提示 */ }
  }, 5000);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-df]');
    if (!b) return;
    const a = b.dataset.df;
    // 待拍板事项按顺序提交选中项的序号；没选的用建议项
    if (a === 'approve' && Number(document.documentElement.dataset.dfNotes || 0) > 0) { msg.dataset.tone = 'err'; msg.textContent = '还有没发送的批注：先发送或删除，再批准'; return; }
    if (a === 'approve') post('approve', { hash: b.dataset.hash, answers: [...document.querySelector('.am-panel').querySelectorAll('fieldset.am-ask')].map((f) => {
      const inputs = [...f.querySelectorAll('input')];
      const i = inputs.findIndex((x) => x.checked);
      return i >= 0 ? i : inputs.findIndex((x) => x.hasAttribute('data-suggested'));
    }) });
    // 不用浏览器原生确认框：内嵌浏览器会屏蔽它，点了没有反应。改为同一个按钮点两次
    if (a === 'archive') {
      if (b.dataset.armed) post('archive', {}, () => { location.href = bar.dataset.home; });
      else { b.dataset.armed = '1'; b.textContent = '再点一次确认归档'; msg.textContent = '归档即认可验收矩阵里的全部证据：会先运行 project.yaml 的检查，通过后把规范增量合并进 specs/，变更目录移到 archive'; }
    }
  });
})();
</script>`;

// 左侧目录：读每个面板的字母和标题生成链接，标题括号里的状态（如「与上次批准相同」）放第二行
const TOC_SCRIPT = `<script>
(() => {
  const root = document.documentElement;
  const bar = document.querySelector('.df-bar');
  const toc = document.querySelector('.df-toc');
  const toggle = toc.querySelector('button');
  const tocLinks = toc.querySelector('.df-toc-links');
  const tocPopovers = [];
  const hideTocPopovers = () => tocPopovers.forEach((popover) => {
    if (popover.matches(':popover-open')) popover.hidePopover();
  });
  const expandToc = (expanded) => {
    toc.dataset.expanded = String(expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? '收起审查目录' : '展开审查目录');
    toggle.title = expanded ? '收起审查目录' : '展开审查目录';
    if (expanded) hideTocPopovers();
  };
  toggle.addEventListener('click', () => expandToc(toc.dataset.expanded !== 'true'));
  toc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toc.dataset.expanded === 'true') {
      expandToc(false);
      toggle.focus();
    }
  });
  const approvalPanel = document.createElement('aside');
  approvalPanel.className = 'df-approval-panel';
  approvalPanel.setAttribute('aria-label', '批准信息');
  const approvalHeading = document.createElement('h2');
  approvalHeading.textContent = '批准信息';
  approvalPanel.append(approvalHeading, bar.querySelector('.df-meta'), bar.querySelector('.df-actions'), bar.querySelector('.df-msg'), bar.querySelector('.df-wait'), bar.querySelector('.df-approval-history'));
  document.body.prepend(bar, toc, approvalPanel);
  const barH = () => bar.offsetHeight;
  const setH = () => root.style.setProperty('--df-bar-h', barH() + 'px');
  const title = document.querySelector('.am-head h1');
  bar.querySelector('.df-title').prepend(title);
  const first = document.querySelector('.am-panel');
  first.querySelector('.am-table-wrap')?.classList.add('df-stages');
  const asks = first.querySelectorAll('fieldset.am-ask');
  if (asks.length) {
    const heading = first.querySelector('.am-md h3');
    const card = document.createElement('section');
    card.className = 'df-decision';
    asks[0].before(card);
    card.append(heading, ...asks);
    for (const ask of asks) {
      const recommended = ask.querySelector('input[data-suggested]');
      if (recommended && !ask.querySelector(':checked')) recommended.checked = true;
    }
  }
  setH();
  new ResizeObserver(setH).observe(bar);
  const panels = [...document.querySelectorAll('.am-panel[id]')];
  const links = panels.map((p) => {
    const letter = (p.querySelector('.am-panel-id') || {}).textContent || '';
    const full = ((p.querySelector('h2') || {}).textContent || '').trim();
    const m = /^(.*?)（(.*)）$/.exec(full);
    const a = document.createElement('a');
    a.href = '#' + p.id;
    const t = document.createElement('span');
    t.textContent = (/^[A-E]$/.test(letter.trim()) ? letter.trim() + ' ' : '') + (m ? m[1] : full);
    a.setAttribute('aria-label', t.textContent + (m ? '，' + m[2] : ''));
    a.append(t);
    if (m) { const s = document.createElement('small'); s.textContent = m[2]; a.append(s); }
    const popover = document.createElement('div');
    popover.className = 'df-toc-popover';
    popover.setAttribute('popover', 'manual');
    popover.id = 'df-toc-popover-' + p.id;
    popover.setAttribute('role', 'tooltip');
    popover.textContent = a.getAttribute('aria-label');
    a.setAttribute('aria-describedby', popover.id);
    const showTitle = () => {
      if (toc.dataset.expanded === 'true') return;
      hideTocPopovers();
      const rect = a.getBoundingClientRect();
      popover.style.left = String(rect.right + 12) + 'px';
      popover.style.top = String(rect.top + rect.height / 2) + 'px';
      popover.showPopover();
    };
    const hideTitle = () => {
      if (popover.matches(':popover-open')) popover.hidePopover();
    };
    a.addEventListener('mouseenter', showTitle);
    a.addEventListener('mouseleave', hideTitle);
    a.addEventListener('focus', showTitle);
    a.addEventListener('blur', hideTitle);
    tocPopovers.push(popover);
    document.body.append(popover);
    // 折叠的面板先展开再跳过去
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (p.classList.contains('df-closed')) p.querySelector('.am-panel-head').click();
      p.scrollIntoView({ block: 'start' });
      history.replaceState(null, '', '#' + p.id);
    });
    tocLinks.append(a);
    return a;
  });
  // 当前面板：标题已经滚过操作栏下沿的最后一个
  let queued = false;
  const mark = () => {
    queued = false;
    let cur = 0;
    panels.forEach((p, i) => { if (p.getBoundingClientRect().top <= barH() + 24) cur = i; });
    // 滚到底时最后几个面板的标题到不了顶部：直接标最后一个
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) cur = panels.length - 1;
    links.forEach((a, i) => a.setAttribute('aria-current', String(i === cur)));
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; setTimeout(mark, 60); } }, { passive: true });
  mark();
})();
</script>`;

// 选中文字批注：只在审查台注入。所有人写的文字都用 textContent 显示，不拼进 HTML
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
  const list = document.querySelector('.df-fbl');
  const open = document.querySelector('[data-fb=list]');
  const wait = document.querySelector('.df-wait');
  let draft = null;
  let anchor = null;
  const sync = () => {
    const n = load().length;
    root.dataset.dfNotes = String(n);
    if (n || note.matches(':popover-open') || list.open) root.dataset.dfHold = '1'; else delete root.dataset.dfHold;
    open.hidden = !n;
    open.textContent = '发送批注（' + n + ' 条）';
  };
  const panelOf = (node) => { const el = node && (node.nodeType === 1 ? node : node.parentElement); return el && el.closest('.am-panel'); };
  const label = (panel) => [panel.querySelector('.am-panel-id'), panel.querySelector('h2')].filter(Boolean).map((x) => x.textContent.trim()).join(' ');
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
    if (list.open || note.contains(document.activeElement)) return;
    const sel = getSelection();
    const text = sel && sel.rangeCount ? sel.toString().replace(/\\s+/g, ' ').trim() : '';
    if (!text) { note.hidePopover(); return; }
    const range = sel.getRangeAt(0);
    const elementOf = (node) => node.nodeType === 1 ? node : node.parentElement;
    if ([range.startContainer, range.endContainer].some((node) => elementOf(node)?.closest('.df-note,.df-dlg,input,textarea,select,[contenteditable]'))) return;
    const start = panelOf(range.startContainer);
    const end = panelOf(range.endContainer);
    const panels = [...new Set([start, end].filter(Boolean))];
    draft = { panel: cut(panels.map(label).join(' → '), 200), quote: cut(text, 400) };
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
  list.addEventListener('close', sync);
  document.addEventListener('pointerup', (e) => {
    if (!e.target.closest('.df-note,.df-dlg')) setTimeout(place, 0);
  });
  document.addEventListener('keyup', (e) => { if (e.key === 'Shift') place(); });
  addEventListener('scroll', position, { capture: true, passive: true });
  addEventListener('resize', position);
  new ResizeObserver(position).observe(note);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  const err = (box, t) => { box.querySelector('.df-err').textContent = t; };
  const renderList = () => {
    const ol = list.querySelector('ol');
    ol.replaceChildren(...load().map((it, i) => {
      const li = document.createElement('li');
      const small = document.createElement('small'); small.textContent = it.panel + ' · 「' + it.quote + '」';
      const p = document.createElement('p'); p.textContent = it.note;
      const del = document.createElement('button'); del.type = 'button'; del.dataset.fb = 'del'; del.dataset.i = String(i); del.textContent = '删除';
      li.append(small, p, del);
      return li;
    }));
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-fb]');
    if (!b) return;
    const a = b.dataset.fb;
    if (a === 'note-cancel') { note.hidePopover(); sync(); }
    if (a === 'note-save') {
      const text = note.querySelector('textarea').value.trim();
      if (!text) return err(note, '写点意见再保存');
      if (bytes(text) > 2000) return err(note, '意见超过 2000 字节，请精简');
      save([...load(), { ...draft, note: text }]);
      note.hidePopover(); getSelection().removeAllRanges(); sync();
    }
    if (a === 'list') { renderList(); err(list, ''); list.showModal(); sync(); }
    if (a === 'list-close') { list.close(); sync(); }
    if (a === 'del') { const l = load(); l.splice(Number(b.dataset.i), 1); save(l); renderList(); sync(); if (!l.length) { list.close(); sync(); } }
    if (a === 'send') {
      const items = load();
      if (!items.length) return;
      b.disabled = true;
      try {
        const r = await fetch(base + '/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hash: bar.dataset.hash, items }) });
        const j = await r.json();
        if (!j.ok) return err(list, j.error + (j.hint ? '（' + j.hint + '）' : ''));
        save([]); list.close(); sync();
        const msg = document.querySelector('.df-msg');
        delete msg.dataset.tone;
        msg.textContent = j.message;
        if (j.waiting) wait.dataset.on = ''; else delete wait.dataset.on;
        wait.textContent = j.waiting ? 'Agent 正在等待' : '没有 Agent 在等待：批注会在它下次运行 tenon wait 时送达';
      } catch { err(list, '审查台没有响应：tenon review 还在运行吗？'); }
      finally { b.disabled = false; }
    }
  });
  sync();
})();
</script>`;

function actionBar(root: string, id: string, token: string, hash: string): string {
  const st = deriveStatus(root, id);
  let action = '';
  if (st.status === 'draft' || st.status === 'rebase_required') {
    try {
      prepareApproval(root, id);
      action = `<div class="df-approval"><button type="button" data-df="approve" data-hash="${esc(hash)}">批准此版本</button></div>`;
    } catch (e) {
      if (!(e instanceof DevflowError)) throw e;
      action = `<span>现在不能批准：${esc(e.message)}${e.hint ? `。${esc(e.hint.replace(/\n/g, '；'))}` : ''}</span>`;
    }
  } else if (st.status === 'ready_to_archive') action = '<button type="button" data-df="archive">验收并归档</button>';
  if (!action) action = '<span>现在不需要你操作，等 Agent 继续；有新进展时这里会提示刷新</span>';
  const waiting = isWaiting(root, id);
  const feedback = `<button type="button" data-fb="list" hidden>发送批注</button><span class="df-wait"${waiting ? ' data-on' : ''}>${waiting ? 'Agent 正在等待' : '没有 Agent 在等待：批注会在它下次运行 tenon wait 时送达'}</span>`;
  const fbDialogs = `<section class="df-note" popover="auto" role="dialog" aria-label="选中文字批注" aria-describedby="df-note-quote"><blockquote id="df-note-quote"></blockquote><textarea maxlength="2000" aria-label="批注内容" placeholder="写下你的批注…"></textarea><p class="df-err" role="alert"></p><menu><button type="button" data-fb="note-cancel">取消</button><button type="button" data-fb="note-save">保存批注</button></menu></section>
<dialog class="df-dlg df-fbl"><h3>待发送的批注</h3><p>发送后直接交给正在等待的 Agent；没有 Agent 在等待时，留到它下次运行 tenon wait。</p><ol></ol><p class="df-err" role="alert"></p><menu><button type="button" data-fb="list-close">关闭</button><button type="button" data-fb="send">发送</button></menu></dialog>`;
  return `<style>${sharedStyle}${documentStyle}${workbenchStyle}</style>
<header class="df-bar" data-home="/${token}/" data-hash="${esc(hash)}" data-v="${changeVersion(root, id)}">${masthead(token)}
<div class="df-heading"><a href="/${token}/">← 全部变更</a>
<div class="df-title"><div class="df-meta"><code>${esc(id)}</code><span>${statusLabels[st.status]} · ${esc(st.reason)}</span></div></div>
<div class="df-actions">${action}${feedback}<button type="button" class="df-new" hidden>有新进展，点此刷新</button></div><span class="df-msg" role="status"></span>${approvalHistory(root, id)}</div></header><nav class="df-toc" aria-label="审查目录" data-expanded="false"><button type="button" class="df-toc-toggle" aria-expanded="false" aria-controls="df-toc-links" aria-label="展开审查目录" title="展开审查目录"><span class="df-toc-icon" aria-hidden="true"></span><span class="df-toc-label">审查目录</span></button><div class="df-toc-links" id="df-toc-links"></div></nav>${fbDialogs}${TOC_SCRIPT}${BAR_SCRIPT}${FEEDBACK_SCRIPT}`;
}

/** 页面提交的选项序号 → 写进批准事件的结论；序号无效或数量对不上时拒绝 */
function pickDecisions(root: string, id: string, answers: unknown): { question: string; answer: string }[] {
  const defs = loadChangeMeta(root, id)?.decisions ?? [];
  if (!defs.length) return [];
  if (!Array.isArray(answers) || answers.length !== defs.length) throw new DevflowError('待拍板事项与页面不一致，未批准', '刷新页面后重试');
  return defs.map((d, i) => {
    const n = answers[i];
    if (!Number.isInteger(n) || n < 0 || n >= d.options.length) throw new DevflowError(`还没有选择：${d.question}`, '在页面首屏选好后再批准');
    return { question: d.question, answer: d.options[n] };
  });
}

function run(root: string, id: string, action: string, body: Record<string, unknown>): string {
  switch (action) {
    case 'approve': {
      // 页面上的哈希必须等于此刻的内容哈希：人看到的就是被批准的
      if (prepareApproval(root, id).hash !== body.hash) throw new DevflowError('页面已过期：打开页面后被审文件又有改动，未批准', '刷新页面，看过最新内容后再批准');
      approve(root, id, String(body.hash), pickDecisions(root, id, body.answers));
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

export function reviewServer(root: string, token: string, version: string): Server {
  requireInit(root);
  const send = (res: ServerResponse, status: number, type: string, body: string) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(body);
  };
  const server = createServer(async (req, res) => {
    const post = req.method === 'POST';
    try {
      // Host 必须是本机地址（防 DNS 重绑定）；令牌不对一律 404，不提示原因
      const port = (server.address() as AddressInfo).port;
      const parts = new URL(req.url ?? '/', 'http://x').pathname.split('/').filter(Boolean);
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '') || parts.shift() !== token) return send(res, 404, 'text/plain', 'not found');
      if (req.method === 'GET' && !parts.length) return send(res, 200, 'text/html', index(root, token));
      // 状态接口只读：页面拿它判断要不要提示刷新
      if (req.method === 'GET' && parts.length === 1 && parts[0] === 'state') return send(res, 200, 'application/json', JSON.stringify({ v: indexVersion(root) }));
      const id = parts[1] ?? '';
      if (parts[0] === 'a' && req.method === 'GET' && parts.length === 2 && CHANGE_ID.test(id) && listArchived(root).some((a) => a.id === id)) {
        return send(res, 200, 'text/html', renderArchived(root, id, ARCHIVED_BAR(token)));
      }
      if (parts[0] !== 'c' || !CHANGE_ID.test(id)) return send(res, 404, 'text/plain', 'not found');
      if (req.method === 'GET' && parts.length === 2) {
        requireChange(root, id);
        return send(res, 200, 'text/html', renderHtml(root, id, (hash) => actionBar(root, id, token, hash), listFeedback(root, id)).html);
      }
      if (req.method === 'GET' && parts.length === 3 && parts[2] === 'state') {
        requireChange(root, id);
        return send(res, 200, 'application/json', JSON.stringify({ v: changeVersion(root, id), waiting: isWaiting(root, id) }));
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
    } catch (e) {
      if (!(e instanceof DevflowError)) {
        console.error(e);
        return send(res, 500, post ? 'application/json' : 'text/plain', post ? JSON.stringify({ ok: false, error: '内部错误，详见运行 tenon review 的终端' }) : '内部错误，详见运行 tenon review 的终端');
      }
      if (post) return send(res, 400, 'application/json', JSON.stringify({ ok: false, error: e.message, hint: e.hint }));
      return send(res, 400, 'text/html', SHELL(token, '无法显示', `<p><a href="/${token}/">← 全部变更</a></p><h1>${esc(e.message)}</h1><pre>${esc(e.hint ?? '')}</pre>`));
    }
  });
  return server;
}
