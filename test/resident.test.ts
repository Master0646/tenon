// 常驻审查台：--daemon / --stop、多项目首页与路由、项目登记、版本提示
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readEvents } from '../src/core.ts';
import { listFeedback } from '../src/feedback.ts';
import { buildDraft } from '../src/render.ts';
import { alive, listProjects, projectKey, readState, registerProject } from '../src/resident.ts';
import { residentServer } from '../src/review.ts';
import { CLI, HUMAN_ENV, cli, g, makeRepo, writeChange } from './fixture.ts';

const ID = 'role-access';
const TOKEN = '0123456789abcdef0123456789abcdef';
// 每个测试用自己的 TENON_HOME，结束后还原成 fixture 的临时目录（不能删：之后的 CLI 子进程会落到人的 ~/.tenon）
const FIXTURE_HOME = process.env.TENON_HOME;
const tmpHome = () => mkdtempSync(join(tmpdir(), 'tenon-home-'));
const shq = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
/** 在伪终端里像人一样运行 CLI */
function tty(home: string, ...args: string[]) {
  const cmd = [process.execPath, CLI, ...args].map(shq).join(' ');
  const pty = process.platform === 'darwin' ? `script -q /dev/null ${cmd}` : `script -qec ${shq(cmd)} /dev/null`;
  return spawnSync('sh', ['-c', `(sleep 1) | ${pty}`], { cwd: tmpdir(), encoding: 'utf8', env: { ...HUMAN_ENV, TENON_HOME: home } });
}
const hasScript = spawnSync('sh', ['-c', 'command -v script']).status === 0 && ['darwin', 'linux'].includes(process.platform);
const reachable = (url: string) => fetch(url, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

test('AC1 AC2 AC3 --daemon 后台常驻、重复启动只打印地址、--stop 停止、重启地址不变、Agent 启动被拒', { skip: !hasScript && '没有 script 命令' }, async () => {
  const home = tmpHome();
  // AC3：Agent 环境里拒绝，不写状态文件
  const agent = spawnSync(process.execPath, [CLI, 'review', '--daemon'], { cwd: tmpdir(), encoding: 'utf8', env: { ...process.env, CLAUDECODE: '1', TENON_HOME: home } });
  assert.notEqual(agent.status, 0);
  assert.match(agent.stderr, /只能由人在交互终端中运行/);
  assert.equal(readState(), null);
  process.env.TENON_HOME = home;
  try {
    const first = tty(home, 'review', '--daemon');
    const url = first.stdout.match(/http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\//)?.[0];
    assert.ok(url, first.stdout + first.stderr);
    assert.ok(await reachable(url));
    const state = readState()!;
    assert.equal((statSync(join(home, 'review.json')).mode & 0o777).toString(8), '600');
    // 已在运行：打印同一地址，不起第二个进程
    const again = tty(home, 'review', '--daemon');
    assert.match(again.stdout, /已在运行/);
    assert.ok(again.stdout.includes(url));
    assert.equal(readState()!.pid, state.pid);
    // --stop 后地址打不开
    assert.match(tty(home, 'review', '--stop').stdout, /已停止/);
    assert.equal(alive(state.pid), false);
    assert.equal(await reachable(url), false);
    // AC2：再启动，令牌和端口不变
    const restart = tty(home, 'review', '--daemon');
    assert.ok(restart.stdout.includes(url), restart.stdout + restart.stderr);
    assert.notEqual(readState()!.pid, state.pid);
  } finally {
    const s = readState();
    if (s && alive(s.pid)) process.kill(s.pid, 'SIGTERM');
    process.env.TENON_HOME = FIXTURE_HOME;
  }
});

/** 两个项目，各有一个待批准的变更，起常驻审查台 */
async function twoProjects(version = 'test', installed = () => 'test') {
  process.env.TENON_HOME = tmpHome();
  const a = makeRepo();
  const b = makeRepo();
  for (const dir of [a, b]) { writeChange(dir, ID); registerProject(dir); }
  const server = residentServer(TOKEN, version, installed);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { a, b, server, origin };
}

test('AC4 常驻首页列出两个项目；按项目路由，批注和批准都落在对应项目', async () => {
  const { a, b, server, origin } = await twoProjects();
  try {
    const home = await (await fetch(`${origin}/${TOKEN}/`)).text();
    for (const dir of [a, b]) {
      assert.ok(home.includes(`href="/${TOKEN}/p/${projectKey(dir)}/"`), dir);
      assert.ok(home.includes(dir), dir);
    }
    assert.match(home, /2 个项目/);
    assert.equal(home.match(/<b>1<\/b> 个待你处理/g)?.length, 2);

    const base = `${TOKEN}/p/${projectKey(a)}`;
    const projectHome = await (await fetch(`${origin}/${base}/`)).text();
    assert.ok(projectHome.includes(`href="/${base}/c/${ID}"`));
    const page = await (await fetch(`${origin}/${base}/c/${ID}`)).text();
    assert.ok(page.includes(`<a href="/${TOKEN}/">全部项目</a>`));
    assert.ok(page.includes(`<a href="/${base}/">全部变更</a>`));
    assert.ok(page.includes(`data-home="/${base}/"`));
    // 常驻侧栏：全部项目 + 两个项目各带待你处理的数量，当前项目的变更总览标为当前
    const side = /<nav class="df-side"[\s\S]*?<\/nav>/.exec(page)![0];
    assert.ok(side.includes(`<a class="df-nav" href="/${TOKEN}/"><span>全部项目</span><small>2</small></a>`));
    for (const dir of [a, b]) assert.ok(side.includes(`href="/${TOKEN}/p/${projectKey(dir)}/">`), dir);
    assert.equal(side.match(/<small data-hot>1<\/small>/g)?.length, 2);
    assert.ok(side.includes(`<a class="df-nav df-sub" href="/${base}/" aria-current="page"><span>变更总览</span>`));
    assert.ok(home.includes(`<a class="df-nav" href="/${TOKEN}/" aria-current="page"><span>全部项目</span>`));

    const post = (dir: string, action: string, body: unknown) => fetch(`${origin}/${TOKEN}/p/${projectKey(dir)}/c/${ID}/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json() as Promise<any>);
    assert.equal((await post(a, 'feedback', { hash: buildDraft(a, ID).hash, items: [{ quote: '用户列表', note: '要分页' }] })).ok, true);
    assert.equal(listFeedback(a, ID).length, 1);
    assert.equal(listFeedback(b, ID).length, 0);
    assert.deepEqual(await post(b, 'approve', { hash: buildDraft(b, ID).hash, answers: [] }), { ok: true, message: '已批准' });
    assert.equal(readEvents(b, ID).filter((e) => e.type === 'approved').length, 1);
    assert.equal(readEvents(a, ID).filter((e) => e.type === 'approved').length, 0);
  } finally { server.close(); process.env.TENON_HOME = FIXTURE_HOME; }
});

test('AC5 登记的目录被删后首页标出找不到，其他项目照常；令牌或项目不对返回 404', async () => {
  const { a, b, server, origin } = await twoProjects();
  try {
    rmSync(a, { recursive: true, force: true });
    const home = await (await fetch(`${origin}/${TOKEN}/`)).text();
    assert.match(home, /找不到这个目录/);
    assert.ok(home.includes(`href="/${TOKEN}/p/${projectKey(b)}/"`));
    assert.equal((await fetch(`${origin}/${TOKEN}/p/${projectKey(a)}/`)).status, 404);
    assert.equal((await fetch(`${origin}/wrong/`)).status, 404);
    assert.equal((await fetch(`${origin}/wrong/p/${projectKey(b)}/`)).status, 404);
    assert.equal((await fetch(`${origin}/${TOKEN}/p/000000000000/`)).status, 404);
  } finally { server.close(); process.env.TENON_HOME = FIXTURE_HOME; }
});

test('AC9 运行中的版本与已安装版本不同时，首页提示先 --stop 再 --daemon', async () => {
  const { server, origin } = await twoProjects('1.0.0', () => '1.0.1');
  try {
    assert.match(await (await fetch(`${origin}/${TOKEN}/`)).text(), /运行的是 1\.0\.0，已安装 1\.0\.1：运行 tenon review --stop 再 tenon review --daemon/);
  } finally { server.close(); process.env.TENON_HOME = FIXTURE_HOME; }
  const same = await twoProjects('1.0.0', () => '1.0.0');
  try {
    assert.doesNotMatch(await (await fetch(`${same.origin}/${TOKEN}/`)).text(), /tenon review --stop/);
  } finally { same.server.close(); process.env.TENON_HOME = FIXTURE_HOME; }
});

test('AC8 init、update、render 成功后登记项目，不重复；登记文件写不了时命令照常成功并警告', () => {
  process.env.TENON_HOME = tmpHome();
  try {
    const dir = mkdtempSync(join(tmpdir(), 'tenon-test-'));
    g(dir, 'init', '-q');
    assert.equal(cli(dir, 'init', '--agents', 'claude').status, 0);
    assert.deepEqual(listProjects(), [realpathSync(dir)]);
    assert.equal(cli(dir, 'update').status, 0);
    writeChange(dir, ID);
    assert.equal(cli(dir, 'render', ID).status, 0);
    assert.equal(cli(dir, 'render', ID).status, 0);
    assert.equal(listProjects().length, 1);

    // TENON_HOME 是个普通文件：登记失败，render 仍成功
    const file = join(tmpHome(), 'not-a-dir');
    writeFileSync(file, '');
    process.env.TENON_HOME = file;
    const r = cli(dir, 'render', ID);
    assert.equal(r.status, 0);
    assert.match(r.stderr, /没能把项目登记到常驻审查台/);
  } finally { process.env.TENON_HOME = FIXTURE_HOME; }
});
