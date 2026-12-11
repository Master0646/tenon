// 审查台变更页布局：首屏进展与待办、页内导航与页边栏、批注记录
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { saveFeedback, takeFeedback } from '../src/feedback.ts';
import { applyStart } from '../src/exec.ts';
import { buildDraft, progressRow, renderHtml, when } from '../src/render.ts';
import { reviewServer } from '../src/review.ts';
import { approve } from '../src/status.ts';
import { audit, commit, g, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'layout-case';
const TOKEN = 'tok-layout';

function repo(): string {
  const dir = makeRepo();
  writeChange(dir, ID);
  const base = `.tenon/changes/${ID}`;
  write(dir, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: unit\n    run: echo ok\nexclude: []\nenforce: warn\n');
  write(dir, `${base}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 布局\naffected_paths: [backend/**]\nsummary: [要点甲, 要点乙]\ndecisions:\n  - question: 返回什么？\n    options: [返回 403, 返回空列表]\n    recommend: 返回 403\n  - question: 记日志吗？\n    options: [记, 不记]\n    recommend: 记\n');
  write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 甲\n    acceptance:\n      - id: AC1\n        text: 看过甲\n        method: manual\n');
  commit(dir, 'change', true);
  return dir;
}

/** 草稿按「## 」切成面板 */
const panels = (draft: string) => draft.split(/\n(?=## )/).slice(1);

async function page(dir: string): Promise<string> {
  const server = reviewServer(dir, TOKEN, 'test');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    return await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${TOKEN}/c/${ID}`)).text();
  } finally { server.close(); }
}

test('AC1 首屏是进展与待办：5 段进度条、工作节点、要你做什么、待拍板事项；方案要点在下一个面板；离线页同样', () => {
  const dir = repo();
  const [first, second] = panels(buildDraft(dir, ID).draft);
  assert.match(first, /^## 进展与待办\n/);
  assert.match(first, /\| ✓ 方案 \| \*\*批准\*\* \| 实现 \| 验证与证据 \| 归档 \|/);
  assert.match(first, /\*\*待你批准\*\*/);
  assert.match(first, /\*\*要你做什么\*\*：选好 2 个待拍板事项后批准：在审查台（tenon review）里点「批准此版本」，或在终端运行面板 E 里的批准命令/); // 这段只在离线页上看得到
  assert.match(first, /### 待你拍板（2 项）[\s\S]*```+ask\n返回什么？[\s\S]*记日志吗？/);
  assert.doesNotMatch(first, /方案要点|影响范围/);
  assert.match(second, /^## 方案要点与影响范围\n### 方案要点\n\n- 要点甲\n- 要点乙\n\n### 影响范围\n\n- `backend\/\*\*`/);

  approve(dir, ID);
  applyStart(dir, ID);
  const [now] = panels(buildDraft(dir, ID).draft);
  assert.match(now, /\| ✓ 方案 \| ✓ 批准 \| \*\*实现\*\* \| 验证与证据 \| 归档 \|\n\| --- \| --- \| --- \| --- \| --- \|\n\|   \|   \| \*\*实现中（任务 0\/1）\*\* \|/);
  assert.match(now, /现在不需要你操作：Agent 当前在「实现中（任务 0\/1）」/);
  assert.match(now, /### 已拍板（2 项）/);
  // 离线页用同一份草稿：首屏结构一样
  assert.match(renderHtml(dir, ID).html, /进展与待办[\s\S]*方案要点与影响范围/);

  for (const [label, stage] of [['写方案中', '方案'], ['补证据中', '验证与证据'], ['复核中', '验证与证据'], ['修复中', '验证与证据'], ['归档准备中', '归档']]) {
    assert.match(progressRow(label), new RegExp(`\\*\\*${stage}\\*\\*`), label);
  }
});

test('AC2 审查台：侧栏 + 主面板，顶栏与页内导航吸顶；正文与对话栏分栏，批准在对话里的批准卡；窄窗口排成一列、底部吸「去批准」；脚本哈希已登记且离线页没有这些', async () => {
  const dir = repo();
  const html = await page(dir);
  assert.match(html, /<nav class="df-side" aria-label="导航">/);
  assert.match(html, /\.df-bar\{position:sticky;top:0;/);
  assert.match(html, /<nav class="df-toc" aria-label="页内导航">/);
  assert.match(html, /\.df-toc\{position:sticky;top:var\(--bar-h\);/);
  assert.match(html, /\.am-toolbar,\.am-toc,[^{]*\{display:none!important\}/);
  assert.match(html, /\.df-desk\{display:grid;grid-template-columns:minmax\(0,1fr\) 392px;/);
  // 页边栏是对话：栏头（批准记录）→ 对话记录 → 批准卡（拍板、批准按钮）→ 状态行 → 批注草稿与输入框；没有单独的批准区
  assert.match(html, /<aside class="df-margin" aria-label="与 Agent 的对话">[\s\S]*class="df-chat-head"[\s\S]*class="df-thread"[\s\S]*<section class="df-acard" id="df-card" aria-label="批准请求">[\s\S]*class="df-decision"[\s\S]*data-df="approve"[\s\S]*class="df-state" data-human[\s\S]*class="df-notes"[\s\S]*<textarea[^>]*aria-label="写给 Agent"[\s\S]*<\/aside>/);
  assert.doesNotMatch(html, /class="df-sign"|class="df-stamp"/);
  assert.match(html, /\.df-margin\{position:sticky;/);
  // 窄窗口：一列，对话在正文后面，底部吸「去批准」
  assert.match(html, /@media\(max-width:1099px\)\{\.df-desk\{display:flex;flex-direction:column;align-items:stretch\}/);
  assert.match(html, /\.df-go\{position:fixed;/);
  assert.match(html, /<a class="df-go" href="#df-card"><span>待你批准 · 2 项拍板<\/span><b>去批准<\/b><\/a>/);
  const layout = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('.df-toc'));
  assert.ok(layout, '没有布局脚本');
  assert.match(layout, /document\.body\.classList\.add\('df-app'\)/); // 套进外框
  assert.match(layout, /first\.classList\.add\('df-moved'\)/); // 进展与待办面板拆进页头和批准卡
  assert.doesNotMatch(layout, /recommended\.checked = true/); // #75 首次批准不预选推荐项
  assert.match(layout, /df-closed[\s\S]*\.am-panel-head'\)\.click\(\)[\s\S]*scrollIntoView/); // 折叠的面板先展开再跳
  assert.match(layout, /与上次批准相同[\s\S]*dataset\.same/);
  const bar = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("data-later"));
  assert.ok(bar, '没有批准脚本');
  // 键盘：焦点在输入框里时不抢 ⌘/Ctrl+Enter（那里是发送）；否则点卡片的主按钮
  const skip = /closest\('([^']*)'\)\) return;[\s\S]*e\.key === 'Enter' && \(e\.metaKey \|\| e\.ctrlKey\)[\s\S]*main\.click\(\)/.exec(bar)?.[1];
  assert.ok(skip, '没有键盘批准');
  // 文字输入框里不批准；拍板单选框上要能批准（选完就按 ⌘↵）
  for (const sel of ['textarea', '[contenteditable]', '.df-note']) assert.ok(skip.split(',').includes(sel), sel);
  assert.match(skip, /input:not\(\[type=radio\]\)/);
  assert.ok(!skip.split(',').includes('input'), '单选框也被排除了');
  const csp = /Content-Security-Policy" content="([^"]*)"/.exec(html)![1];
  for (const s of [layout, bar]) assert.ok(csp.includes(`'sha256-${createHash('sha256').update(s).digest('base64')}'`));
  assert.doesNotMatch(html, /\son[a-z]+="/);
  const offline = renderHtml(dir, ID).html;
  assert.doesNotMatch(offline, /<nav class="df-toc"|<header class="df-bar"|<aside class="df-margin"|<nav class="df-side"/);
  assert.doesNotMatch(offline, /<link |<img |src="http|url\(http/); // 离线页不加载外部资源
  // 前台审查台的侧栏：只有本项目的变更总览（标为当前）与已归档，没有「全部项目」
  const side = /<nav class="df-side"[\s\S]*?<\/nav>/.exec(html)![0];
  assert.doesNotMatch(side, /全部项目/);
  assert.match(side, /<a class="df-nav df-sub" href="\/tok-layout\/" aria-current="page"><span>变更总览<\/span>[\s\S]*<a class="df-nav df-sub" href="\/tok-layout\/#archived"><span>已归档<\/span>/);
  // 不能批准时：批准卡写明原因，没有批准按钮，也没有「去批准」
  g(dir, 'config', 'user.name', '');
  const blocked = await page(dir);
  assert.match(blocked, /id="df-card" aria-label="批准请求">[\s\S]*<p class="df-note-line">现在不能批准：未配置 git user\.name/);
  assert.doesNotMatch(blocked, /<button[^>]*data-df="approve"|<a class="df-go"/);
});

/** 页边栏对话记录那一段 */
const threadOf = (html: string) => /<ol class="df-thread"[^>]*>([\s\S]*?)<\/ol>\n/.exec(html)![1];

test('AC3 对话：已发批注标已读与未读，HTML 与 Markdown 原样显示为文字；正文不再有批注记录面板；离线页没有', async () => {
  const dir = repo();
  assert.doesNotMatch(threadOf(await page(dir)), /df-msg-me|df-event/); // 只有批准卡和状态行

  saveFeedback(dir, ID, { hash: 'sha256:aa', items: [{ panel: 'C 设计', quote: '第一句', note: '第一次的意见' }] });
  takeFeedback(dir, ID); // Agent 读了第一次
  await new Promise((r) => setTimeout(r, 5));
  saveFeedback(dir, ID, { hash: 'sha256:aa', items: [
    { panel: 'A 提案', quote: '第二句', note: '<script>alert(1)</script> 和 [链接](javascript:alert(1)) 以及 `代码` | 竖线' },
  ] });
  await new Promise((r) => setTimeout(r, 5)); // 同一毫秒的两次发送顺序不定，隔开
  saveFeedback(dir, ID, { hash: 'sha256:aa', items: [{ panel: '留言', quote: '', note: '不引用原文' }] });

  const html = await page(dir);
  assert.doesNotMatch(html, /批注记录/);
  const thread = threadOf(html);
  assert.match(thread, /第一句[\s\S]*?第一次的意见[\s\S]*?Agent 已读[\s\S]*?&#60;script&#62;alert\(1\)&#60;\/script&#62;[\s\S]*?未读[\s\S]*?不引用原文/);
  assert.doesNotMatch(thread, /<blockquote><small>留言/); // 没有引用就不画引用块
  assert.doesNotMatch(html, /<script>alert\(1\)/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /\[链接\]\(javascript:alert\(1\)\)/); // 原样显示，不变成链接
  assert.match(html, /`代码` \| 竖线/);
  assert.doesNotMatch(renderHtml(dir, ID).html, /批注记录|df-thread/);
});

test('AC4 对话按时间列出批准盖章、开工与合并后的任务完成；待批准时拍板提问在对话后面', async () => {
  const dir = repo();
  write(dir, `.tenon/changes/${ID}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 甲\n    acceptance:\n      - id: AC1\n        text: 看过甲\n        method: manual\n  - id: T2\n    title: 乙\n    acceptance:\n      - id: AC2\n        text: 看过乙\n        method: manual\n  - id: T3\n    title: 丙\n    acceptance:\n      - id: AC3\n        text: 看过丙\n        method: manual\n');
  commit(dir, 'tasks', true);
  const draft = await page(dir);
  assert.match(draft, /class="df-thread"[\s\S]*class="df-acard"[\s\S]*class="df-decision"[\s\S]*class="df-state" data-human>[\s\S]*轮到你/);
  saveFeedback(dir, ID, { hash: 'sha256:aa', items: [{ panel: 'C 设计', quote: '第一句', note: '批准前的意见' }] });
  await new Promise((r) => setTimeout(r, 5));
  approve(dir, ID, undefined, [{ question: '返回什么？', answer: '返回 403' }, { question: '记日志吗？', answer: '记' }]);
  applyStart(dir, ID);
  const events = join(dir, `.tenon/changes/${ID}/events.jsonl`);
  const at = (s: number) => new Date(Date.now() + s * 1000).toISOString();
  const add = (e: object) => appendFileSync(events, JSON.stringify(e) + '\n');
  add({ type: 'task-done', at: at(1), task: 'T1' });
  // 对话里不显示的事件（证据确认）不打断合并
  add({ type: 'evidence-confirmed-batch', at: at(2), approval_id: 'x', worktree_hash: 'sha256:00', actor: 'tester', evidence_ids: ['E1'] });
  add({ type: 'task-done', at: at(3), task: 'T2' });
  const thread = threadOf(await page(dir));
  assert.match(thread, /批准前的意见[\s\S]*?<section class="df-acard" data-resolved aria-label="批准记录">[\s\S]*?你批准了这一版[\s\S]*?返回什么？ → <b>返回 403<\/b>[\s\S]*?Agent 开工[\s\S]*?Agent 完成任务 2\/3/);
  assert.doesNotMatch(thread, /df-seal|id="df-card"/); // 没有印章；已批准就没有批准卡
  assert.equal(thread.match(/完成任务/g)!.length, 1); // 两次完成合并成一行

  // 重新批准后从这一轮重新数：再完成 T3 是 1/3，不是 3/3
  const approved = readFileSync(events, 'utf8').split('\n').find((l) => l.includes('"type":"approved"'))!;
  add({ ...JSON.parse(approved), at: at(4) });
  add({ type: 'apply-started', at: at(5), head: 'x' });
  add({ type: 'task-done', at: at(6), task: 'T3' });
  const again = threadOf(await page(dir));
  assert.match(again, /Agent 完成任务 2\/3[\s\S]*?你批准了这一版[\s\S]*?Agent 开工[\s\S]*?Agent 完成任务 1\/3/);
});

test('事件时间按本机时区显示到分钟；解析不了的原样显示', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Asia/Shanghai';
  try {
    assert.equal(when('2026-11-15T08:03:03.185Z'), '2026-11-15 16:03');
    assert.equal(when('2026-12-31T23:59:00Z'), '2027-01-01 07:59');
    assert.equal(when('不是时间'), '不是时间');
  } finally {
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
  }
});
