// 本地审查台：令牌与 Host 校验、批准（绑定页面哈希、记录拍板结论）、批量确认人工证据、归档
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { readEvents } from '../src/core.ts';
import { recordEvidence } from '../src/evidence.ts';
import { applyStart, taskDone } from '../src/exec.ts';
import { buildDraft } from '../src/render.ts';
import { reviewServer } from '../src/review.ts';
import { decisionAnswers, deriveStatus } from '../src/status.ts';
import { append, audit, cli, commit, makeRepo, write, writeChange } from './fixture.ts';

const ID = 'role-access';
const TOKEN = 'secret-token';

function v2Repo(): string {
  const dir = makeRepo();
  writeChange(dir, ID);
  const base = `.tenon/changes/${ID}`;
  write(dir, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: unit\n    run: echo ok\nexclude: []\nenforce: warn\n');
  write(dir, `${base}/change.yaml`, 'schema_version: 2\nmin_cli_version: 0.2.0\ntitle: 新格式\naffected_paths: [backend/**]\nsummary: [要点]\ndecisions:\n  - question: 返回什么？\n    options: [返回 403, 返回空列表]\n    recommend: 返回 403\n');
  write(dir, `${base}/tasks.yaml`, 'schema_version: 2\ntasks:\n  - id: T1\n    title: 人工验收\n    acceptance:\n      - id: AC1\n        text: 已检查管理员页面\n        method: manual\n      - id: AC2\n        text: 已检查普通用户页面\n        method: manual\n');
  commit(dir, 'change', true);
  return dir;
}

async function start(dir: string) {
  const server = reviewServer(dir, TOKEN, 'test');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
    fetch(`${origin}/${TOKEN}/c/${ID}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json() as any }));
  return { server, origin, post };
}

test('审查台：令牌或 Host 不对一律 404；首页列出轮到人的变更；页面带批准按钮和已登记哈希的脚本', async () => {
  const dir = v2Repo();
  const { server, origin } = await start(dir);
  try {
    assert.equal((await fetch(`${origin}/wrong/`)).status, 404);
    assert.equal((await fetch(`${origin}/`)).status, 404);
    // fetch 不允许改 Host，用 node:http 发一个 Host 被换掉的请求（DNS 重绑定的形态）
    const rebound = await new Promise<number>((done) => get({ host: '127.0.0.1', port: new URL(origin).port, path: `/${TOKEN}/`, headers: { host: 'evil.example' } }, (r) => { r.resume(); done(r.statusCode!); }));
    assert.equal(rebound, 404);
    const home = await (await fetch(`${origin}/${TOKEN}/`)).text();
    assert.match(home, /role-access[\s\S]*待你批准/);
    const page = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    assert.match(page, /data-df="approve" data-hash="sha256:[0-9a-f]{64}"/);
    assert.doesNotMatch(page, /df-hash|df-version/);
    // 注入了四段脚本（折叠、目录、操作栏、批注），内容安全策略里相应多出四个哈希
    const csp = /Content-Security-Policy" content="([^"]*)"/.exec(page)![1];
    assert.equal(csp.match(/'sha256-/g)!.length, 6);
    assert.doesNotMatch(page, /\son[a-z]+="/); // 没有行内事件处理器：会被策略拦掉
    assert.equal((await fetch(`${origin}/${TOKEN}/c/no-such-change`)).status, 400);
  } finally { server.close(); }
});

test('审查台批准：页面哈希过期被拒；未选项按序号校验；批准后记录拍板结论', async () => {
  const dir = v2Repo();
  const { server, origin, post } = await start(dir);
  try {
    const stale = buildDraft(dir, ID).hash;
    append(dir, `.tenon/changes/${ID}/proposal.md`, '打开页面后又改了。\n');
    const rejected = await post('approve', { hash: stale, answers: [0] });
    assert.equal(rejected.status, 400);
    assert.match(rejected.json.error, /页面已过期/);
    assert.equal(deriveStatus(dir, ID).status, 'draft');

    const hash = buildDraft(dir, ID).hash;
    assert.match((await post('approve', { hash, answers: [-1] })).json.error, /还没有选择：返回什么？/);
    assert.match((await post('approve', { hash, answers: [] })).json.error, /与页面不一致/);
    assert.equal((await post('approve', { hash, answers: [1] }, { 'content-type': 'text/plain' })).status, 400);
    assert.equal(readEvents(dir, ID).length, 0);

    const ok = await post('approve', { hash, answers: [1] });
    assert.deepEqual(ok.json, { ok: true, message: '已批准' });
    assert.equal(deriveStatus(dir, ID).status, 'approved');
    assert.deepEqual(decisionAnswers(dir, ID), [{ question: '返回什么？', answer: '返回空列表', by: 'human' }]);
    assert.match(buildDraft(dir, ID).draft, /### 已拍板（1 项）\n\n- 返回什么？ → \*\*返回空列表\*\*/);
    const page = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    assert.match(page, /df-approval-history[\s\S]*批准记录（1）[\s\S]*返回什么？[\s\S]*返回空列表/);
    assert.match(page, /批准人 tester/);
    assert.match((await post('approve', { hash, answers: [1] })).json.error, /不需要批准/);
  } finally { server.close(); }
});

test('拍板：批准时记下理由；重新批准时页面带上次的结论；改选提示与「发给 Agent 改方案」在签章前；理由格式不对拒绝', async () => {
  const dir = v2Repo();
  const { server, origin, post } = await start(dir);
  try {
    const hash = buildDraft(dir, ID).hash;
    assert.match((await post('approve', { hash, answers: [1], reasons: ['长'.repeat(201)] })).json.error, /理由超过 200 字：返回什么？/);
    assert.match((await post('approve', { hash, answers: [1], reasons: [1] })).json.error, /与页面不一致/);
    assert.match((await post('approve', { hash, answers: [1], reasons: [] })).json.error, /与页面不一致/);
    assert.equal(readEvents(dir, ID).length, 0);
    const fresh = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    assert.doesNotMatch(fresh, /data-last=/); // 没批准过：按推荐项预选
    assert.match(fresh, /<div class="df-ask-warn" hidden><p><\/p><button type="button" data-fb="decide">发给 Agent 改方案<\/button><\/div>/);
    assert.doesNotMatch(fresh, /class="df-stamp"|class="df-sign"/);
    assert.match(buildDraft(dir, ID).draft, /或在终端运行面板 E 里的批准命令（终端批准按推荐项记录）[\s\S]*- 终端：复制下面的命令运行。待拍板事项按推荐项记录，要选其他项请用审查台。/);

    assert.deepEqual((await post('approve', { hash, answers: [1], reasons: ['  空列表对前端更友好  '] })).json, { ok: true, message: '已批准' });
    assert.deepEqual(decisionAnswers(dir, ID), [{ question: '返回什么？', answer: '返回空列表', by: 'human', reason: '空列表对前端更友好' }]);
    assert.match(buildDraft(dir, ID).draft, /- 返回什么？ → \*\*返回空列表\*\*（理由：空列表对前端更友好）/);
    assert.match(cli(dir, 'resume', ID).stdout, /拍板：返回什么？ → 返回空列表（理由：空列表对前端更友好）/);

    // 方案改了要重新批准：页面带上次的选项序号和理由，批准记录里能看到理由
    append(dir, `.tenon/changes/${ID}/proposal.md`, '批准后又改了。\n');
    const again = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    assert.match(again, /data-last="\[\{&#34;i&#34;:1,&#34;reason&#34;:&#34;空列表对前端更友好&#34;\}\]"/);
    assert.match(again, /<b>返回空列表<\/b><small>理由：空列表对前端更友好<\/small>/);
    // 没填理由就不写 reason；旧页面不提交 reasons 也照常批准
    await post('approve', { hash: buildDraft(dir, ID).hash, answers: [0], reasons: [''] });
    const last = readEvents(dir, ID).findLast((e) => e.type === 'approved');
    assert.deepEqual(last?.type === 'approved' && last.decisions, [{ question: '返回什么？', answer: '返回 403' }]);
    assert.equal(last?.type === 'approved' && last.via, 'review');
  } finally { server.close(); }
});

test('审查台：人工证据不单独确认，复核通过后人也可以一键归档', async () => {
  const dir = v2Repo();
  const { server, origin, post } = await start(dir);
  try {
    await post('approve', { hash: buildDraft(dir, ID).hash, answers: [0] });
    assert.deepEqual(decisionAnswers(dir, ID), [{ question: '返回什么？', answer: '返回 403', by: 'human' }]);
    applyStart(dir, ID);
    const manual = (acceptance: string) => recordEvidence(dir, ID, { task: 'T1', acceptance, kind: 'manual', summary: '看过页面', procedure: '登录后查看', expected: '按钮隐藏', observed: '按钮隐藏' }).evidence_id;
    manual('AC1'); manual('AC2');
    assert.match((await post('confirm', { evidence_ids: [] })).json.error, /未知操作：confirm/);
    assert.match((await post('archive', {})).json.error, /不能归档/);
    // 证据记完、任务标记完成之前轮到 Agent：页面要说清楚，而且没有按钮
    const waiting = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    assert.match(waiting, /<li class="df-state">现在不需要你操作：Agent 当前在/);
    assert.doesNotMatch(waiting, /<button type="button" data-df="(approve|open|archive)"/);
    assert.doesNotMatch(waiting, /确认人工证据/);
    taskDone(dir, ID, 'T1');
    audit(dir, ID);
    assert.equal(deriveStatus(dir, ID).status, 'ready_to_archive');
    const ready = await (await fetch(`${origin}/${TOKEN}/c/${ID}`)).text();
    // 对话末尾是归档卡，卡里有归档按钮，后面是状态行
    assert.match(ready, /<section class="df-acard" id="df-card" aria-label="归档请求">[\s\S]*data-df="archive">验收并归档 <kbd>[\s\S]*<\/section><\/li><li class="df-state"/);
    assert.match(ready, /人工：按钮隐藏/);
    assert.doesNotMatch(ready, /confirm\('/); // 不依赖浏览器原生确认框
    assert.match((await post('archive', {})).json.message, /已归档到 \.tenon\/changes\/archive\//);
    assert.ok(!existsSync(join(dir, `.tenon/changes/${ID}`)));
  } finally { server.close(); }
});

test('审查页首屏说明由 Agent 归档；矩阵在没有证据时也显示，并标出记录后代码改动；审查台归档时检查不通过就不归档', async () => {
  const dir = v2Repo();
  write(dir, '.tenon/project.yaml', 'schema_version: 1\nverify:\n  - name: unit\n    run: test ! -f fail.flag\nexclude: []\nenforce: warn\n');
  append(dir, '.gitignore', 'fail.flag\n'); // 让开关文件不算代码改动，复核结论不失效
  commit(dir, 'check', true);
  const { server, post } = await start(dir);
  try {
    await post('approve', { hash: buildDraft(dir, ID).hash, answers: [0] });
    applyStart(dir, ID);
    assert.match(buildDraft(dir, ID).draft, /## 验收矩阵\n证据齐全 0\/2。[\s\S]*\| T1 \/ AC1 已检查管理员页面 \| 缺证据 \|/);
    for (const acceptance of ['AC1', 'AC2']) recordEvidence(dir, ID, { task: 'T1', acceptance, kind: 'manual', summary: 's', procedure: 'p', expected: 'e', observed: '看过' });
    taskDone(dir, ID, 'T1');
    audit(dir, ID);
    write(dir, 'backend/src/Late.java', 'class Late {}\n');
    assert.equal(deriveStatus(dir, ID).status, 'applying'); // 复核后又改了代码：要重新复核
    audit(dir, ID);
    const draft = buildDraft(dir, ID).draft;
    assert.match(draft, /\*\*要你做什么\*\*：现在不需要你操作：Agent 当前在「归档准备中」/);
    assert.match(draft, /证据齐全 2\/2，其中 2 条记录后代码有改动。/);

    write(dir, 'fail.flag', '');
    const r = await post('archive', {});
    assert.equal(r.status, 400);
    assert.match(r.json.error, /归档前的项目检查没有通过，未归档/);
    assert.match(r.json.hint, /unit/);
    assert.equal(deriveStatus(dir, ID).status, 'ready_to_archive');
    assert.ok(existsSync(join(dir, `.tenon/changes/${ID}`)));
  } finally { server.close(); }
});

test('tenon wait：没有人工操作时超时退出码 1；批准后退出码 0 并给出下一步', async () => {
  const { spawn } = await import('node:child_process');
  const { setTimeout: sleep } = await import('node:timers/promises');
  const { approve } = await import('../src/status.ts');
  const { CLI, cli } = await import('./fixture.ts');
  const dir = v2Repo();
  const timedOut = cli(dir, 'wait', ID, '--timeout', '1');
  assert.equal(timedOut.status, 1);
  assert.match(timedOut.stdout, /等待超时/);
  assert.match(timedOut.stdout, /（批准、归档或批注）/);
  assert.doesNotMatch(timedOut.stdout, /确认证据/);

  const child = spawn(process.execPath, [CLI, 'wait', ID, '--timeout', '60'], { cwd: dir });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  await sleep(1500);
  approve(dir, ID);
  assert.equal(await new Promise((done) => child.on('exit', done)), 0);
  assert.match(out, /approved[\s\S]*tenon resume/);
});
