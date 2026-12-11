// 常驻审查台：人用 tenon review --daemon 启动一次，后台进程服务本机所有已登记的 Tenon 项目。
// 状态放在 ~/.tenon（可用 TENON_HOME 覆盖，测试用临时目录）：
//   review.json   { port, token, pid, version }，权限 0600，重启后沿用同一令牌和端口，地址不变
//   projects.json 已登记项目的绝对路径；init、update、render 成功后登记
// 与前台审查台一样只防 Agent 越级：令牌存在文件里，能读本机文件的 Agent 读得到。
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const tenonHome = (): string => process.env.TENON_HOME || join(homedir(), '.tenon');
const stateFile = () => join(tenonHome(), 'review.json');
const projectsFile = () => join(tenonHome(), 'projects.json');
export const logFile = (): string => join(tenonHome(), 'review.log');

export interface ResidentState { port: number; token: string; pid: number; version: string }

export function readState(): ResidentState | null {
  try {
    const s = JSON.parse(readFileSync(stateFile(), 'utf8'));
    return s && Number.isInteger(s.port) && /^[0-9a-f]{32}$/.test(s.token) && Number.isInteger(s.pid) ? s : null;
  } catch { return null; }
}

export function writeState(s: ResidentState): void {
  mkdirSync(tenonHome(), { recursive: true });
  writeFileSync(stateFile(), JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
  chmodSync(stateFile(), 0o600); // 文件已存在时 mode 不生效
}

/** 进程是否还在：发 0 号信号只检查，不打扰进程 */
export function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

export const residentUrl = (s: ResidentState): string => `http://127.0.0.1:${s.port}/${s.token}/`;

/** 项目在常驻审查台里的路径段：绝对路径 sha256 的前 12 位 */
export const projectKey = (root: string): string => createHash('sha256').update(resolve(root)).digest('hex').slice(0, 12);

export function listProjects(): string[] {
  try {
    const v = JSON.parse(readFileSync(projectsFile(), 'utf8'));
    return Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string') : [];
  } catch { return []; }
}

/** 登记项目；已登记时不重复。写不了时返回警告文字，不抛错：登记失败不该让 init、render 失败 */
export function registerProject(root: string): string | null {
  const abs = resolve(root);
  try {
    const list = existsSync(projectsFile()) ? JSON.parse(readFileSync(projectsFile(), 'utf8')) : [];
    if (!Array.isArray(list)) throw new Error('不是 JSON 数组');
    if (list.includes(abs)) return null;
    mkdirSync(tenonHome(), { recursive: true });
    writeFileSync(projectsFile(), JSON.stringify([...list, abs], null, 2) + '\n');
    return null;
  } catch (e) {
    return `没能把项目登记到常驻审查台（${projectsFile()}：${e instanceof Error ? e.message : String(e)}）；不影响本次命令`;
  }
}
