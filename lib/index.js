/**
 * dsh-github-studio — host half.
 *
 * A GitHub workbench for the DSH Web GUI. This half owns everything that needs
 * a real process or a real secret:
 *
 *   - the GitHub REST calls (`fetch`, optional token, optional proxy),
 *   - every `git` subprocess (status/diff/log/branch/commit/push/pull/clone),
 *   - the local repository scan under the user's configured roots,
 *   - the `/api/github-studio` route family the browser half talks to.
 *
 * The browser half never sees the token: `status` reports only whether one is
 * stored, and `config` reports `tokenSet` rather than the value.
 *
 * Route discipline: the whole family is one `prefix` registration, so it is
 * matched before DSH's own `/api` fence (the web server resolves the longest
 * prefix after an exact-table miss). That fence is therefore bypassed, which is
 * why every request is re-checked for a loopback peer here.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

/** Stable cordis plugin name (matches the cordis.patch.yml insert id). */
export const name = 'dsh-github-studio';

/** Services required before the routes can mount. */
export const inject = ['webServer'];

/** Route family root; also the prefix the dispatcher matches on. */
const API_ROOT = '/api/github-studio';

/** Order of the model-facing guidance section. */
const GUIDANCE_ORDER = 154;

/** Model-facing announcement: what this plugin is and how the user reaches it. */
const GUIDANCE = [
  '本机已安装 dsh-github-studio 插件（DSH Web GUI 的 GitHub 工作台）：入口在侧边栏「GitHub」图标，打开后是主面板。',
  '能力：用 GitHub token 登录并显示账号；列管自己的仓库（含私有）并可搜索、查看详情、查看 README 与文件；扫描本地 git 仓库；查看工作区状态/差异/提交历史/分支；暂存并提交版本；推送到 GitHub（push）、拉取（pull/fetch）；一键 clone 仓库到本地；把本机任意文件夹一键发布成新的 GitHub 仓库（「发布」页：选文件夹 → 自动 git init / 首次提交 / 建远端仓库 / push，可设公开或私有、所属组织、分支名、推送方式）；浏览与搜索开源项目（按星标/语言的 GitHub 搜索）；代码审查（列出仓库的 Pull Request、查看改动文件与 patch、提交评论/批准/请求修改）。',
  '配置与 token 保存在用户目录的 github-studio.json（仅本机，0600），路由仅回环可访问，token 不会返回给前端。',
  '用户提到「GitHub 插件 / 仓库管理 / 提交版本 / git push / 看开源项目 / 代码审查 / PR 审查 / 把文件夹发布成 GitHub 仓库 / 新建 GitHub 项目并推送」时即指本插件，请据此协作。',
].join('');

/** Resolve the DSH home directory. */
function dshHome() {
  return process.env.DSH_HOME ?? join(homedir(), '.dsh');
}

/** Sidecar state path (kept injectable so the route layer stays testable). */
function statePath(home = dshHome()) {
  return join(home, 'github-studio.json');
}

/** Every persisted field, with the defaults a fresh install starts from. */
const DEFAULTS = Object.freeze({
  version: 1,
  token: '',
  apiBase: 'https://api.github.com',
  proxy: '',
  fetchTimeoutMs: 20000,
  roots: [],
  recentRepos: [],
  // Folders last chosen for "publish this folder as a repository" (the 发布 tab).
  recentFolders: [],
  scanDepth: 3,
  scanEntries: 400,
  gitTimeoutMs: 120000,
  gitMaxBytes: 4194304,
});

/** Failure the route layer maps onto a status code instead of a blanket 500. */
class RouteError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'RouteError';
    this.status = status;
  }
}

/** Read the sidecar, falling back to defaults on absence or corruption. */
async function loadState() {
  try {
    const raw = JSON.parse(await readFile(statePath(), 'utf8'));
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULTS };
    return normalizeState(raw);
  } catch {
    return { ...DEFAULTS };
  }
}

/** Coerce one persisted document into the known field set. */
function normalizeState(raw) {
  const out = { ...DEFAULTS };
  if (typeof raw.token === 'string') out.token = raw.token;
  if (typeof raw.apiBase === 'string' && raw.apiBase !== '') out.apiBase = raw.apiBase.replace(/\/+$/u, '');
  if (typeof raw.proxy === 'string') out.proxy = raw.proxy;
  if (Number.isInteger(raw.fetchTimeoutMs) && raw.fetchTimeoutMs > 0) out.fetchTimeoutMs = raw.fetchTimeoutMs;
  if (Number.isInteger(raw.gitTimeoutMs) && raw.gitTimeoutMs > 0) out.gitTimeoutMs = raw.gitTimeoutMs;
  if (Number.isInteger(raw.gitMaxBytes) && raw.gitMaxBytes > 0) out.gitMaxBytes = raw.gitMaxBytes;
  if (Number.isInteger(raw.scanDepth) && raw.scanDepth >= 1 && raw.scanDepth <= 8) out.scanDepth = raw.scanDepth;
  if (Number.isInteger(raw.scanEntries) && raw.scanEntries > 0) out.scanEntries = raw.scanEntries;
  if (Array.isArray(raw.roots)) out.roots = raw.roots.filter((entry) => typeof entry === 'string' && isAbsolute(entry));
  if (Array.isArray(raw.recentRepos)) out.recentRepos = raw.recentRepos.filter((entry) => typeof entry === 'string' && isAbsolute(entry));
  if (Array.isArray(raw.recentFolders)) out.recentFolders = raw.recentFolders.filter((entry) => typeof entry === 'string' && isAbsolute(entry)).slice(0, 10);
  return out;
}

/** Atomically replace the sidecar so a crash cannot leave half a document. */
async function saveState(state) {
  const target = statePath();
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  await rename(temp, target);
}

/** Fields the browser may change through `POST /config`. */
const WRITABLE_FIELDS = new Set(['token', 'apiBase', 'proxy', 'roots', 'scanDepth', 'scanEntries', 'gitTimeoutMs']);

/** Validate and merge one config patch; unknown fields are refused, not ignored. */
function applyConfigPatch(state, patch) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) throw new RouteError(400, 'config patch must be an object');
  const next = { ...state };
  for (const [field, value] of Object.entries(patch)) {
    if (!WRITABLE_FIELDS.has(field)) throw new RouteError(400, `unknown config field: ${field}`);
    switch (field) {
      case 'token':
        if (typeof value !== 'string') throw new RouteError(400, 'token must be a string');
        next.token = value.trim();
        break;
      case 'apiBase': {
        if (typeof value !== 'string' || value.trim() === '') throw new RouteError(400, 'apiBase must be a non-empty string');
        let url;
        try {
          url = new URL(value.trim());
        } catch {
          throw new RouteError(400, 'apiBase must be an absolute URL');
        }
        if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
          throw new RouteError(400, 'apiBase must be https (or loopback for GitHub Enterprise testing)');
        }
        next.apiBase = value.trim().replace(/\/+$/u, '');
        break;
      }
      case 'proxy': {
        if (typeof value !== 'string') throw new RouteError(400, 'proxy must be a string');
        const trimmed = value.trim();
        if (trimmed !== '' && !/^https?:\/\/[^\s]+$/u.test(trimmed)) throw new RouteError(400, 'proxy must be an http(s) URL or empty');
        next.proxy = trimmed;
        break;
      }
      case 'roots': {
        if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) throw new RouteError(400, 'roots must be an array of paths');
        next.roots = value.map((entry) => entry.trim()).filter((entry) => entry !== '');
        const bad = next.roots.find((entry) => !isAbsolute(entry));
        if (bad !== undefined) throw new RouteError(400, `roots must be absolute paths: ${bad}`);
        break;
      }
      case 'scanDepth':
        if (!Number.isInteger(value) || value < 1 || value > 8) throw new RouteError(400, 'scanDepth must be an integer from 1 through 8');
        next.scanDepth = value;
        break;
      case 'scanEntries':
        if (!Number.isInteger(value) || value < 1 || value > 20000) throw new RouteError(400, 'scanEntries must be an integer from 1 through 20000');
        next.scanEntries = value;
        break;
      case 'gitTimeoutMs':
        if (!Number.isInteger(value) || value < 1000 || value > 900000) throw new RouteError(400, 'gitTimeoutMs must be an integer from 1000 through 900000');
        next.gitTimeoutMs = value;
        break;
      default:
        break;
    }
  }
  return next;
}

/** The token the API layer should use: stored token, else GITHUB_TOKEN. */
function tokenOf(state) {
  if (typeof state.token === 'string' && state.token !== '') return state.token;
  const ambient = process.env.GITHUB_TOKEN;
  return typeof ambient === 'string' && ambient !== '' ? ambient : '';
}

/** One GitHub REST call, with the configured timeout and proxy header set. */
async function github(state, path, { method = 'GET', body, accept = 'application/vnd.github+json' } = {}) {
  const url = `${state.apiBase}${path}`;
  const headers = {
    accept,
    'user-agent': 'dsh-github-studio',
    'x-github-api-version': '2022-11-28',
  };
  const token = tokenOf(state);
  if (token !== '') headers.authorization = `Bearer ${token}`;
  // The proxy rides on a per-request undici dispatcher, never on a header:
  // forwarding the operator's proxy URL to GitHub would leak it.
  let dispatcher;
  if (state.proxy !== '') dispatcher = await proxyDispatcher(state.proxy);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(state.fetchTimeoutMs),
      ...(dispatcher === undefined ? {} : { dispatcher }),
    });
  } catch (cause) {
    throw new RouteError(502, `GitHub request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  const text = await response.text();
  let payload;
  try {
    payload = text === '' ? null : JSON.parse(text);
  } catch {
    payload = text;
  }
  if (!response.ok) {
    const message = payload !== null && typeof payload === 'object' && typeof payload.message === 'string' ? payload.message : String(text).slice(0, 300);
    const status = response.status === 401 ? 401 : response.status === 403 ? 403 : response.status === 404 ? 404 : 502;
    throw new RouteError(status, `GitHub ${response.status}: ${message}`);
  }
  return { payload, headers: response.headers };
}

/** One dispatcher per proxy URL, so repeated calls reuse the connection pool. */
const proxyCache = new Map();

/**
 * Build an undici proxy dispatcher for the REST calls.
 *
 * Called only when a proxy is configured. `undici` is a normal dependency of
 * the surrounding toolchain rather than of this package, so a host that cannot
 * resolve it gets a plain explanation instead of a stack trace.
 */
async function proxyDispatcher(proxy) {
  const cached = proxyCache.get(proxy);
  if (cached !== undefined) return cached;
  let ProxyAgent;
  try {
    ({ ProxyAgent } = await import('undici'));
  } catch {
    throw new RouteError(501, 'a proxy is configured but undici is not resolvable from this host; clear the proxy setting to use a direct connection');
  }
  const agent = new ProxyAgent(proxy);
  proxyCache.set(proxy, agent);
  return agent;
}

/** Run git with a hard timeout and a bounded capture. */
function runGit(cwd, args, { proxy = '', timeoutMs = DEFAULTS.gitTimeoutMs, maxBytes = DEFAULTS.gitMaxBytes } = {}) {
  const full = [];
  if (proxy !== '') full.push('-c', `http.proxy=${proxy}`, '-c', `https.proxy=${proxy}`);
  full.push(...args);
  return new Promise((resolvePromise) => {
    let child;
    try {
      child = spawn('git', full, {
        cwd,
        windowsHide: true,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GCM_INTERACTIVE: 'never',
          GIT_PAGER: 'cat',
        },
      });
    } catch (cause) {
      resolvePromise({ code: -1, stdout: '', stderr: `git could not start: ${cause instanceof Error ? cause.message : String(cause)}`, truncated: false });
      return;
    }
    let stdout = '';
    let stderr = '';
    let truncated = false;
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* the process already exited */
      }
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      if (stdout.length + chunk.length > maxBytes) {
        truncated = true;
        return;
      }
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length + chunk.length > maxBytes) {
        truncated = true;
        return;
      }
      stderr += chunk.toString('utf8');
    });
    child.on('error', (cause) => {
      clearTimeout(timer);
      resolvePromise({ code: -1, stdout, stderr: `git could not start: ${cause.message}`, truncated });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({ code: code ?? -1, stdout, stderr, truncated });
    });
  });
}

/** Run git and turn a non-zero exit into a 4xx/502 route error. */
async function gitOrThrow(state, repo, args, options = {}) {
  const result = await runGit(repo, args, { proxy: state.proxy, timeoutMs: state.gitTimeoutMs, maxBytes: state.gitMaxBytes, ...options });
  if (result.code !== 0) {
    const detail = (result.stderr || result.stdout).trim().split('\n').slice(0, 6).join('\n');
    throw new RouteError(409, `git ${args[0]} failed (exit ${result.code}): ${detail}`);
  }
  return result;
}

/** Refuse a path that is not a usable repository directory. */
async function assertRepoDir(repo) {
  if (typeof repo !== 'string' || repo.trim() === '') throw new RouteError(400, 'repo is required');
  const absolute = resolve(repo.trim());
  if (!isAbsolute(absolute)) throw new RouteError(400, 'repo must resolve to an absolute path');
  let info;
  try {
    info = await stat(absolute);
  } catch {
    throw new RouteError(404, `not a directory: ${absolute}`);
  }
  if (!info.isDirectory()) throw new RouteError(400, `not a directory: ${absolute}`);
  return absolute;
}

/** Resolve the repository's own top-level directory (so subpaths work too). */
async function resolveRepo(state, repo) {
  const dir = await assertRepoDir(repo);
  const result = await runGit(dir, ['rev-parse', '--show-toplevel'], { timeoutMs: state.gitTimeoutMs });
  if (result.code === 0 && result.stdout.trim() !== '') return result.stdout.trim();
  return dir;
}

/** Parse `git status --porcelain=v2 --branch` into a stable shape. */
function parseStatus(stdout) {
  const out = {
    branch: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [],
    untracked: [],
    conflicted: [],
  };
  for (const line of stdout.split('\n')) {
    if (line === '') continue;
    if (line.startsWith('# branch.head ')) {
      out.branch = line.slice('# branch.head '.length).trim();
      continue;
    }
    if (line.startsWith('# branch.upstream ')) {
      out.upstream = line.slice('# branch.upstream '.length).trim();
      continue;
    }
    if (line.startsWith('# branch.ab ')) {
      const match = /\+(\d+)\s+-(\d+)/u.exec(line);
      if (match !== null) {
        out.ahead = Number(match[1]);
        out.behind = Number(match[2]);
      }
      continue;
    }
    if (line.startsWith('1 ') || line.startsWith('2 ')) {
      const fields = line.split(' ');
      const xy = fields[1];
      const path = fields.slice(8).join(' ');
      const record = { path, index: xy[0], worktree: xy[1] };
      if (xy[0] !== '.') out.staged.push(record);
      if (xy[1] !== '.') out.unstaged.push(record);
      continue;
    }
    if (line.startsWith('u ')) {
      out.conflicted.push({ path: line.split(' ').slice(10).join(' ') });
      continue;
    }
    if (line.startsWith('? ')) out.untracked.push({ path: line.slice(2) });
  }
  return out;
}

/** Walk the configured roots and collect git working trees. */
async function scanLocalRepos(state) {
  const roots = state.roots.length > 0 ? state.roots : [join(homedir(), 'source', 'repos'), process.cwd()];
  const found = [];
  let visited = 0;
  const skipped = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.venv', 'venv', '__pycache__', 'target', '.cache']);

  const walk = async (dir, depth) => {
    if (visited >= state.scanEntries || found.length >= 500) return;
    visited += 1;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    if (entries.some((entry) => entry.name === '.git')) {
      found.push(await describeRepo(state, dir));
      return; // nested repositories below a work tree root are not scanned
    }
    if (depth >= state.scanDepth) return;
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || skipped.has(entry.name)) continue;
      await walk(join(dir, entry.name), depth + 1);
      if (visited >= state.scanEntries || found.length >= 500) return;
    }
  };

  for (const root of roots) {
    if (!existsSync(root)) continue;
    await walk(root, 0);
  }
  found.sort((a, b) => (b.lastCommitAt ?? '').localeCompare(a.lastCommitAt ?? ''));
  return { repos: found, visited, roots };
}

/** Summarize one working tree for the sidebar list. */
async function describeRepo(state, dir) {
  const opts = { timeoutMs: state.gitTimeoutMs };
  const [branch, status, log, remote] = await Promise.all([
    runGit(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], opts),
    runGit(dir, ['status', '--porcelain=v2', '--branch'], opts),
    runGit(dir, ['log', '-1', '--format=%H%x1f%an%x1f%aI%x1f%s'], opts),
    runGit(dir, ['remote', 'get-url', 'origin'], opts),
  ]);
  let parsed;
  try {
    parsed = parseStatus(status.stdout);
  } catch {
    parsed = null;
  }
  const last = log.stdout.trim() === '' ? null : log.stdout.trim().split('\u001f');
  const dirty = parsed === null ? 0 : parsed.staged.length + parsed.unstaged.length + parsed.untracked.length + parsed.conflicted.length;
  return {
    path: dir,
    name: basename(dir),
    branch: branch.stdout.trim() || (parsed?.branch ?? ''),
    remote: remote.code === 0 ? remote.stdout.trim() : '',
    ahead: parsed?.ahead ?? 0,
    behind: parsed?.behind ?? 0,
    dirty,
    lastCommitAt: last === null ? null : last[2],
    lastCommitSubject: last === null ? null : last[3],
    lastCommitBy: last === null ? null : last[1],
  };
}

/** Ensure a path is inside one of the configured roots before cloning into it. */
function assertUnderRoots(state, dir) {
  if (state.roots.length === 0) return;
  const normalized = resolve(dir).toLowerCase();
  const inside = state.roots.some((root) => {
    const base = resolve(root).toLowerCase();
    return normalized === base || normalized.startsWith(`${base}\\`) || normalized.startsWith(`${base}/`);
  });
  if (!inside) throw new RouteError(403, `refusing to write outside the configured roots: ${dir}`);
}

// ---------------------------------------------------------------------------
// Publishing a folder as a new GitHub repository (the 发布 tab).
//
// One flow, three steps, all reading the same inspection:
//   inspect  — is this folder a repository already? what is in it? does the
//              destination already have a branch that must not be overwritten?
//   prepare  — `git init` when needed, `origin`, and a first commit when the
//              repository has no HEAD yet;
//   publish  — GitHub REST create, then `git push`.
//
// The prepare stage is the "新建项目" half (there is nothing on GitHub yet);
// the push stage is the "提交到 GitHub" half, and is idempotent so a rejected
// push can be retried without creating anything twice.
// ---------------------------------------------------------------------------

/** Parents that never hold a publish target. */
const ROOT_LIKE = new Set(['/', '\\']);

/** Default commit message for a repository's first commit. */
const DEFAULT_FIRST_MESSAGE = 'Initial commit';

/** Publish jobs, so the panel can poll a long push without a hanging request. */
const PUBLISH_JOBS = new Map();
const PUBLISH_JOB_LIMIT = 24;

/** A slug GitHub will accept as a repository name. */
function requireRepoName(value, fallback = '') {
  const raw = typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  if (raw === '') throw new RouteError(400, '仓库名（name）是必填项');
  if (!/^[A-Za-z0-9._-]{1,100}$/u.test(raw)) throw new RouteError(400, '仓库名只能包含字母、数字、点、下划线和连字符（最长 100）');
  if (/^[.-]/u.test(raw) || raw.endsWith('.git')) throw new RouteError(400, '仓库名不能以点或连字符开头，也不能以 .git 结尾');
  return raw;
}

/** Normalize the optional one-sentence description GitHub stores on a repository. */
function optionalDescription(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new RouteError(400, '描述（description）必须是字符串');
  return value.trim().slice(0, 350);
}

/** Normalize the account or organization the repository is created under ('' = self). */
function optionalOwner(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new RouteError(400, '所属账号（owner）必须是字符串');
  const owner = value.trim();
  if (owner === '') return '';
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/u.test(owner)) throw new RouteError(400, 'owner must be a GitHub user or organization login');
  return owner;
}

/** Normalize the initial branch name. */
function optionalBranch(value) {
  if (value === undefined || value === null || value === '') return 'main';
  if (typeof value !== 'string') throw new RouteError(400, '分支名（branch）必须是字符串');
  const branch = value.trim();
  if (branch === '') return 'main';
  if (!/^[A-Za-z0-9._/-]{1,120}$/u.test(branch) || branch.startsWith('-') || branch.includes('..') || branch.endsWith('/') || branch.endsWith('.lock')) {
    throw new RouteError(400, '分支名不合法（不能以 - 开头，不能含 ..，不能以 / 结尾）');
  }
  return branch;
}

/** Inline commit message, or the stored folder default, or the built-in first-commit text. */
function resolveCommitMessage(value, settings) {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (settings !== null && typeof settings.commitMessage === 'string' && settings.commitMessage.trim() !== '') return settings.commitMessage.trim();
  return DEFAULT_FIRST_MESSAGE;
}

/** Validate a folder the flow may publish, and refuse the ones that would be a mistake. */
async function resolvePublishDir(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') throw new RouteError(400, '请先选择要发布的文件夹（dir）');
  const target = resolve(raw.trim());
  let info;
  try {
    info = await stat(target);
  } catch {
    throw new RouteError(404, `文件夹不存在或无法访问：${target}`);
  }
  if (!info.isDirectory()) throw new RouteError(400, `不是文件夹：${target}`);
  if (dirname(target) === target || ROOT_LIKE.has(target) || target.length <= 3) {
    throw new RouteError(400, '不能发布盘符根目录或系统根目录，请选择具体的项目文件夹');
  }
  if (basename(target) === '.git') throw new RouteError(400, '选中的是 .git 目录，请选择仓库的工作目录');
  return target;
}

/** Folders remembered for the 发布 tab, most recent first. */
function touchRecentFolder(state, folder) {
  return {
    ...state,
    recentFolders: [folder, ...(state.recentFolders ?? []).filter((entry) => entry !== folder)].slice(0, 10),
  };
}

/** Directory listing for the in-page folder chooser. */
async function browseDirectories(raw) {
  let current;
  if (typeof raw !== 'string' || raw.trim() === '') {
    current = homedir();
  } else {
    current = resolve(raw.trim());
    let info;
    try {
      info = await stat(current);
    } catch {
      throw new RouteError(404, `目录不存在：${current}`);
    }
    if (!info.isDirectory()) throw new RouteError(400, `不是目录：${current}`);
  }
  let dirents;
  try {
    dirents = await readdir(current, { withFileTypes: true });
  } catch {
    throw new RouteError(403, `无法读取目录：${current}`);
  }
  const entries = [];
  for (const entry of dirents) {
    let isDir = entry.isDirectory();
    if (!isDir && entry.isSymbolicLink()) {
      try {
        isDir = (await stat(join(current, entry.name))).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir || entry.name.startsWith('.')) continue;
    entries.push({ name: entry.name, path: join(current, entry.name) });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN', { sensitivity: 'base' }));
  const parent = dirname(current);
  let ancestors = [];
  try {
    const value = await runGit(dirname(current), ['rev-parse', '--show-toplevel'], { timeoutMs: 3000 });
    if (value.code === 0 && value.stdout.trim() !== '') ancestors = [value.stdout.trim()];
  } catch {
    ancestors = [];
  }
  return {
    current,
    parent: parent === current ? null : parent,
    home: homedir(),
    roots: [...ancestors],
    entries: entries.slice(0, 1000),
    truncated: entries.length > 1000,
  };
}

/** Cheap working-tree facts for one folder: counts and `.gitignore` coverage. */
const COUNT_SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'dist', 'build', 'out', '.next', 'target']);
const LEAF_LIMIT = 20000;
const LEAF_TIMEOUT_MS = 3000;

async function describeWorkingTree(dir) {
  const opts = { timeoutMs: LEAF_TIMEOUT_MS, maxBytes: 16 * 1024 * 1024 };
  const [tracked, others, ignored] = await Promise.all([
    runGit(dir, ['ls-files'], opts),
    runGit(dir, ['ls-files', '--others', '--exclude-standard'], opts),
    runGit(dir, ['ls-files', '--others', '--ignored', '--exclude-standard'], opts),
  ]);
  // The three commands run only in an initialised repository, so an unknown
  // repository state must not masquerade as an empty folder.
  const ok = tracked.code === 0 && others.code === 0;
  const count = (result) => (result.code === 0 ? result.stdout.split('\n').filter((line) => line !== '').length : null);
  return {
    known: ok,
    tracked: ok ? count(tracked) : null,
    untracked: ok ? count(others) : null,
    ignored: ok ? count(ignored) : null,
  };
}

/** List the look of a brand-new folder without a `.gitignore`. */
async function countFolders(dir) {
  let left = 8000;
  let files = 0;
  let dirs = 0;
  let truncated = false;
  const walk = async (current, depth) => {
    if (depth > 4 || left <= 0) {
      truncated = true;
      return;
    }
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name.startsWith('.')) continue;
      left -= 1;
      if (left <= 0) {
        truncated = true;
        return;
      }
      if (entry.isDirectory()) {
        if (COUNT_SKIP.has(entry.name)) continue;
        dirs += 1;
        await walk(join(current, entry.name), depth + 1);
      } else if (!entry.name.endsWith('.lock')) {
        files += 1;
      }
    }
  };
  await walk(dir, 1);
  return { files, dirs, truncated };
}

/**
 * Look at one folder and answer everything the publish form shows before it
 * touches git or GitHub: is it a repository, what is in it, which files would
 * be ignored, and would the push overwrite a branch that already exists there.
 */
async function inspectPublishDir(state, raw) {
  const dir = await resolvePublishDir(raw);
  const opts = { proxy: state.proxy, timeoutMs: state.gitTimeoutMs };
  // `rev-parse --show-toplevel` also answers for a subdirectory of some outer
  // repository (the home folder itself is a work tree on many machines), so the
  // folder's own `.git` decides whether it is a repository root — the unit this
  // flow publishes.
  const ownGit = existsSync(join(dir, '.git'));
  const [remotes, current, head, status, settings] = await Promise.all([
    runGit(dir, ['remote', '-v'], opts),
    runGit(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], opts),
    runGit(dir, ['rev-parse', '--verify', '--quiet', 'HEAD'], opts),
    runGit(dir, ['status', '--porcelain=v2', '--branch'], opts),
    gitSettings(dir),
  ]);
  const parsed = status.code === 0 ? parseStatus(status.stdout) : null;
  const isGitRepo = ownGit && parsed !== null;
  const root = dir;
  const gitError = isGitRepo ? null : (status.stderr || '').trim().split('\n')[0] || null;
  const branchName = isGitRepo ? parsed.branch : null;
  const hasCommit = head.code === 0 && head.stdout.trim() !== '';
  const remotesList = isGitRepo && remotes.code === 0 ? parseRemotes(remotes.stdout) : [];
  const counts = isGitRepo ? await describeWorkingTree(root) : null;
  const blocked = isGitRepo && branchName === null
    ? '当前处于分离头指针（detached HEAD），请先切换到一个分支再发布。'
    : null;
  const origin = remotesList.find((entry) => entry.name === 'origin');
  return {
    dir: root,
    chosen: dir,
    root,
    isGitRepo,
    folderGit: ownGit,
    gitError,
    remotes: remotesList,
    origin: origin === undefined ? '' : origin.push ?? origin.fetch ?? '',
    branch: branchName,
    hasCommit,
    detectedName: basename(root).replace(/\.git$/iu, ''),
    counts: counts === null ? null : { tracked: counts.tracked, untracked: counts.untracked, ignored: counts.ignored, known: counts.known },
    folder: isGitRepo ? null : await countFolders(dir),
    settings,
    blocked,
    checkedAt: new Date().toISOString(),
  };
}

/** Local identity (`user.name` / `user.email`) a commit would carry. */
async function gitSettings(dir) {
  const [name, email, autoCommand] = await Promise.all([
    runGit(dir, ['config', '--get', 'user.name'], { timeoutMs: LEAF_TIMEOUT_MS }),
    runGit(dir, ['config', '--get', 'user.email'], { timeoutMs: LEAF_TIMEOUT_MS }),
    // git 2.36+ can guess an identity; those guesses are refused by `git commit`
    // with a long hint, so they are reported as "not configured" here.
    runGit(dir, ['config', '--get', 'user.useConfigOnly'], { timeoutMs: LEAF_TIMEOUT_MS }),
  ]);
  return {
    name: name.code === 0 ? name.stdout.trim() : '',
    email: email.code === 0 ? email.stdout.trim() : '',
    useConfigOnly: autoCommand.code === 0 && autoCommand.stdout.trim() === 'true',
  };
}

/** Force git's error detail onto the route error so the panel shows the real reason. */
async function gitOrThrowPublish(state, repo, args, label) {
  const result = await runGit(repo, args, { proxy: state.proxy, timeoutMs: state.gitTimeoutMs });
  if (result.code !== 0) {
    const detail = (result.stderr || result.stdout).trim().split('\n').slice(0, 8).join('\n');
    throw new RouteError(409, `git ${label} 失败（exit ${result.code}）：${detail}`);
  }
  return result;
}

/** The remote URL git should push to: token-over-HTTPS, or ssh when asked. */
function publishRemoteUrl(full, token, protocol) {
  if (protocol === 'ssh') return `git@github.com:${full}.git`;
  return token === '' ? `https://github.com/${full}.git` : `https://x-access-token:${token}@github.com/${full}.git`;
}

/** Strip a credential out of any text that reaches the browser or the log. */
function redactUrl(text) {
  return String(text ?? '').replace(/x-access-token:[^@\s]+@/gu, 'x-access-token:***@');
}

/**
 * One publish run. Every stage is idempotent so a retry after a partial
 * failure (repository created, push rejected) resumes instead of duplicating.
 */
async function publishFolder(state, body, jobs) {
  const dir = await resolvePublishDir(body.dir);
  const token = tokenOf(state);
  if (token === '') throw new RouteError(401, '尚未登录 GitHub：请先在「设置」里填写 Personal Access Token');
  const owner = optionalOwner(body.owner);
  const name = requireRepoName(body.name, basename(dir).replace(/\.git$/iu, ''));
  const description = optionalDescription(body.description);
  const branch = optionalBranch(body.branch);
  const protocol = body.protocol === 'ssh' ? 'ssh' : 'https';
  let visibility = body.private === true || body.visibility === 'private' ? 'private' : 'public';
  const inspect = await inspectPublishDir(state, dir);
  if (inspect.blocked !== null) throw new RouteError(409, inspect.blocked);
  // A repository that already exists pushes its current branch; initialising a
  // new one decides the branch itself, so the requested name wins there.
  const targetBranch = inspect.isGitRepo && inspect.branch !== null ? inspect.branch : branch;

  const steps = [];
  let full;
  if (owner !== '') {
    full = `${owner}/${name}`;
  } else {
    const { payload } = await github(state, '/user');
    full = `${payload.login}/${name}`;
  }
  jobs.full = full;

  // 1. repository on disk ---------------------------------------------------
  jobs.stage = 'preparing';
  if (!inspect.isGitRepo) {
    await mkdir(dir, { recursive: true });
    await gitOrThrowPublish(state, dir, ['init', '-b', branch], 'init');
    steps.push(`已在 ${dir} 初始化 git 仓库（分支 ${branch}）`);
  } else if (inspect.branch !== null && inspect.branch !== branch) {
    // Nothing points at GitHub yet: `git init -b` is not available after the
    // fact, so the requested name is written into HEAD directly.
    if (inspect.hasCommit) {
      throw new RouteError(409, `这个文件夹当前在分支 ${inspect.branch} 上；发布目标分支是 ${branch}。请先在「提交」页切换分支，或把目标分支改成 ${inspect.branch}。`);
    }
    await gitOrThrowPublish(state, dir, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`], 'symbolic-ref');
    steps.push(`已把仓库的默认分支命名为 ${branch}`);
  }

  // 2. origin ---------------------------------------------------------------
  const existingOrigin = inspect.remotes.find((entry) => entry.name === 'origin');
  const url = publishRemoteUrl(full, token, protocol);
  if (existingOrigin === undefined) {
    await gitOrThrowPublish(state, inspect.root, ['remote', 'add', 'origin', url], 'remote add');
    steps.push(`已添加远程 origin → https://github.com/${full}.git`);
  } else {
    const currentUrl = existingOrigin.push ?? existingOrigin.fetch ?? '';
    if (!/github\.com[:/][^/]+\/[^/]+$/iu.test(currentUrl)) {
      await gitOrThrowPublish(state, inspect.root, ['remote', 'set-url', 'origin', url], 'remote set-url');
      steps.push(`已把 origin 指向本次发布目标 https://github.com/${full}.git`);
    }
  }

  // 3. first commit ---------------------------------------------------------
  jobs.stage = 'committing';
  const headBefore = await runGit(inspect.root, ['rev-parse', '--verify', '--quiet', 'HEAD'], { timeoutMs: state.gitTimeoutMs });
  if (headBefore.code !== 0 || headBefore.stdout.trim() === '') {
    const message = resolveCommitMessage(body.commitMessage, inspect.settings);
    await gitOrThrowPublish(state, inspect.root, ['add', '-A'], 'add');
    const staged = await runGit(inspect.root, ['diff', '--cached', '--name-only'], { timeoutMs: state.gitTimeoutMs });
    if (staged.stdout.split('\n').filter((line) => line !== '').length === 0) {
      throw new RouteError(409, '这个文件夹里没有可提交的文件：请确认它包含要发布的代码，或检查 .gitignore 是否把所有文件都忽略了');
    }
    const configured = inspect.settings.name !== '' && inspect.settings.email !== '';
    const identity = configured
      ? []
      : ['-c', 'user.name=github-studio', '-c', 'user.email=github-studio@users.noreply.local'];
    await gitOrThrowPublish(state, inspect.root, [...identity, 'commit', '-m', message], 'commit');
    steps.push(`已创建首个提交：${message}`);
  } else {
    steps.push('仓库已有提交，跳过首个提交');
  }

  // 4. repository on GitHub --------------------------------------------------
  jobs.stage = 'creating';
  let created = null;
  let existing = null;
  try {
    const { payload } = await github(state, '/user/repos', {
      method: 'POST',
      body: {
        name,
        private: visibility === 'private',
        ...(description === '' ? {} : { description }),
        has_issues: true,
        has_projects: false,
        has_discussions: false,
      },
    });
    created = summarizeRepo(payload);
    steps.push(`已在 GitHub 创建 ${created.fullName}（${visibility === 'private' ? '私有' : '公开'}）`);
  } catch (cause) {
    if (!(cause instanceof RouteError) || cause.status !== 502 || !/422/u.test(cause.message)) throw cause;
    // 422 = the name is taken. If that repository is ours and empty, this is a
    // resumed publish and pushing into it is the intended behaviour.
    let probe;
    try {
      probe = await github(state, `/repos/${full}`);
    } catch {
      throw new RouteError(409, `GitHub 上已有 ${full} 这个仓库。换个名字，或在“owner”里换成你的组织账号。`);
    }
    const probePayload = probe.payload;
    if (probePayload.owner?.login?.toLowerCase() !== full.split('/')[0].toLowerCase()) {
      throw new RouteError(409, `${full} 已被其他账号占用。换个名字，或在“owner”里换成你的组织账号。`);
    }
    if (probePayload.size !== 0) {
      throw new RouteError(409, `GitHub 上已有非空的 ${full} 仓库，不会覆盖它。换个名字，或直接 clone 下来再用「提交」页推送。`);
    }
    if (probePayload.private === true) visibility = 'private';
    else if (visibility === 'private') {
      throw new RouteError(409, `GitHub 上已有同名公开仓库 ${full}；要发布为私有仓库请换个名字。`);
    }
    existing = summarizeRepo(probePayload);
    steps.push(`GitHub 上已有空仓库 ${full}，将直接推送进去`);
  }

  // 5. push ------------------------------------------------------------------
  jobs.stage = 'pushing';
  const push = await runGit(inspect.root, ['push', '--set-upstream', 'origin', `HEAD:refs/heads/${branch}`, '--force-with-lease'], {
    proxy: state.proxy,
    timeoutMs: Math.max(state.gitTimeoutMs, 180000),
  });
  if (push.code !== 0) {
    const detail = redactUrl((push.stderr || push.stdout).trim().split('\n').slice(-6).join('\n'));
    const hint = protocol === 'https' && /could not read Username|Authentication failed|403/u.test(detail)
      ? '\n（HTTPS 推送需要 token 具备 repo 权限；也可以在“推送方式”里改成 SSH。）'
      : '';
    throw new RouteError(409, `git push 失败（exit ${push.code}）：${detail}${hint}`);
  }
  steps.push(`已推送到 ${full} 的 ${branch} 分支`);

  const repoUrl = `https://github.com/${full}`;
  await saveState({ ...touchRecentFolder(state, inspect.root), publish: null });
  const result = {
    full,
    url: repoUrl,
    cloneUrl: `https://github.com/${full}.git`,
    branch,
    visibility,
    steps,
    created: created !== null,
    existing: existing !== null,
    output: redactUrl((push.stderr || push.stdout).trim()),
  };
  jobs.result = result;
  jobs.stage = 'done';
  return result;
}

/** The shape the panel polls while a publish runs. */
function serializeJob(job) {
  return {
    id: job.id,
    stage: job.stage,
    dir: job.dir,
    full: job.full ?? null,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    result: job.result,
    running: job.error === null && job.result === null,
  };
}

/**
 * Start one publish run in the background and answer with its job immediately.
 * A second run is refused while one is still running: `git init` and the push
 * both write the same folder, and interleaving them would produce a tree nobody
 * can explain.
 */
function startPublishJob(state, body) {
  const running = [...PUBLISH_JOBS.values()].find((job) => job.error === null && job.result === null);
  if (running !== undefined) throw new RouteError(409, `已有一个发布任务在运行（${running.dir}），完成后再试。`);
  const id = `pub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const job = {
    id,
    stage: 'inspect',
    dir: typeof body.dir === 'string' ? body.dir : '',
    full: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    result: null,
  };
  PUBLISH_JOBS.set(id, job);
  while (PUBLISH_JOBS.size > PUBLISH_JOB_LIMIT) {
    const oldest = PUBLISH_JOBS.keys().next().value;
    PUBLISH_JOBS.delete(oldest);
  }
  job.done = publishFolder(state, body, job).then(
    (result) => {
      job.finishedAt = new Date().toISOString();
      return result;
    },
    (cause) => {
      job.error = cause instanceof Error ? cause.message : String(cause);
      job.finishedAt = new Date().toISOString();
      throw cause;
    },
  );
  // A job nobody polls must not become an unhandled rejection.
  job.done.catch(() => {});
  return serializeJob(job);
}

/** Build the full route table for one host context. */
function makeRoutes(ctx) {
  /** Read state, run one handler, then persist any state it changed. */
  const withState = async (handler) => {
    const state = await loadState();
    const result = await handler(state);
    return result === undefined ? {} : result;
  };

  const json = (res, status, payload) => {
    const text = JSON.stringify(payload);
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(text);
  };

  const handlers = {
    /** Route index, so a mistyped path is self-diagnosing. */
    'GET ': () => ({
      routes: Object.keys(handlers).sort(),
    }),

    /** Account + configuration summary. The token itself never crosses this seam. */
    'GET /status': () => withState(async (state) => {
      let account = null;
      let error = null;
      if (tokenOf(state) !== '') {
        try {
          const { payload, headers } = await github(state, '/user');
          account = {
            login: payload.login,
            name: payload.name ?? null,
            avatarUrl: payload.avatar_url ?? null,
            htmlUrl: payload.html_url ?? null,
            publicRepos: payload.public_repos ?? 0,
            privateRepos: payload.total_private_repos ?? null,
            followers: payload.followers ?? 0,
            scopes: headers.get('x-oauth-scopes'),
          };
        } catch (cause) {
          error = cause instanceof Error ? cause.message : String(cause);
        }
      }
      return {
        authenticated: account !== null,
        account,
        authError: error,
        tokenSet: tokenOf(state) !== '',
        tokenFromEnv: state.token === '' && tokenOf(state) !== '',
        apiBase: state.apiBase,
        proxy: state.proxy,
        roots: state.roots,
        recentRepos: state.recentRepos,
        scanDepth: state.scanDepth,
        scanEntries: state.scanEntries,
        defaultRoots: [join(homedir(), 'source', 'repos'), process.cwd()],
      };
    }),

    /** Validate a token against GitHub before storing it. */
    'POST /login': (body) => withState(async (state) => {
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (token === '') throw new RouteError(400, 'token is required');
      const probe = { ...state, token };
      const { payload, headers } = await github(probe, '/user');
      const next = { ...state, token };
      await saveState(next);
      return {
        authenticated: true,
        account: {
          login: payload.login,
          name: payload.name ?? null,
          avatarUrl: payload.avatar_url ?? null,
          htmlUrl: payload.html_url ?? null,
          publicRepos: payload.public_repos ?? 0,
          followers: payload.followers ?? 0,
          scopes: headers.get('x-oauth-scopes'),
        },
      };
    }),

    'POST /logout': () => withState(async (state) => {
      await saveState({ ...state, token: '' });
      return { authenticated: false };
    }),

    'POST /config': (body) => withState(async (state) => {
      const patch = body.patch ?? body;
      const next = applyConfigPatch(state, patch);
      await saveState(next);
      return {
        apiBase: next.apiBase,
        proxy: next.proxy,
        roots: next.roots,
        scanDepth: next.scanDepth,
        scanEntries: next.scanEntries,
        gitTimeoutMs: next.gitTimeoutMs,
        tokenSet: tokenOf(next) !== '',
      };
    }),

    /** The authenticated user's repositories. */
    'GET /repos': (body, query) => withState(async (state) => {
      const page = clampInt(query.get('page'), 1, 100, 1);
      const perPage = clampInt(query.get('perPage'), 1, 100, 30);
      const sort = ['updated', 'pushed', 'full_name', 'created'].includes(query.get('sort')) ? query.get('sort') : 'updated';
      const visibility = query.get('visibility') === 'public' ? 'public' : 'all';
      const { payload } = await github(state, `/user/repos?per_page=${perPage}&page=${page}&sort=${sort}&affiliation=owner,collaborator,organization_member&visibility=${visibility}`);
      return { repos: payload.map(summarizeRepo), page, perPage };
    }),

    /** One repository's detail: metadata, branches, recent commits, languages. */
    'GET /repo': (body, query) => withState(async (state) => {
      const full = requireFullName(query.get('full'));
      const [meta, branches, commits, languages] = await Promise.all([
        github(state, `/repos/${full}`),
        github(state, `/repos/${full}/branches?per_page=50`).catch(() => ({ payload: [] })),
        github(state, `/repos/${full}/commits?per_page=15`).catch(() => ({ payload: [] })),
        github(state, `/repos/${full}/languages`).catch(() => ({ payload: {} })),
      ]);
      return {
        repo: summarizeRepo(meta.payload),
        branches: branches.payload.map((entry) => ({ name: entry.name, sha: entry.commit?.sha ?? null })),
        commits: commits.payload.map(summarizeCommit),
        languages: languages.payload,
      };
    }),

    /** Search open-source repositories (the "browse other projects" surface). */
    'GET /search': (body, query) => withState(async (state) => {
      const q = (query.get('q') ?? '').trim();
      if (q === '') throw new RouteError(400, 'q is required');
      const sort = ['stars', 'forks', 'updated', 'best-match'].includes(query.get('sort')) ? query.get('sort') : 'stars';
      const order = query.get('order') === 'asc' ? 'asc' : 'desc';
      const page = clampInt(query.get('page'), 1, 34, 1);
      const language = (query.get('language') ?? '').trim();
      const composed = language === '' ? q : `${q} language:${language}`;
      const sortParam = sort === 'best-match' ? '' : `&sort=${sort}&order=${order}`;
      const { payload } = await github(state, `/search/repositories?q=${encodeURIComponent(composed)}&per_page=25&page=${page}${sortParam}`);
      return { total: payload.total_count, repos: payload.items.map(summarizeRepo) };
    }),

    /** Trending approximation: repositories created since a window, by stars. */
    'GET /trending': (body, query) => withState(async (state) => {
      const since = query.get('since') ?? 'daily';
      const days = since === 'weekly' ? 7 : since === 'monthly' ? 30 : 1;
      const date = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const language = (query.get('language') ?? '').trim();
      const q = `created:>${date}${language === '' ? '' : ` language:${language}`}`;
      const page = clampInt(query.get('page'), 1, 34, 1);
      const { payload } = await github(state, `/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=25&page=${page}`);
      return { since, repos: payload.items.map(summarizeRepo), total: payload.total_count };
    }),

    /** README (decoded) for any repository. */
    'GET /readme': (body, query) => withState(async (state) => {
      const full = requireFullName(query.get('full'));
      const { payload } = await github(state, `/repos/${full}/readme`);
      const content = payload.encoding === 'base64' ? Buffer.from(payload.content ?? '', 'base64').toString('utf8') : String(payload.content ?? '');
      return { path: payload.path, text: content.slice(0, 200000) };
    }),

    /** One file's text, for reading code inside a review. */
    'GET /file': (body, query) => withState(async (state) => {
      const full = requireFullName(query.get('full'));
      const path = (query.get('path') ?? '').trim();
      if (path === '') throw new RouteError(400, 'path is required');
      const ref = (query.get('ref') ?? '').trim();
      const suffix = ref === '' ? '' : `?ref=${encodeURIComponent(ref)}`;
      const { payload } = await github(state, `/repos/${full}/contents/${path.split('/').map(encodeURIComponent).join('/')}${suffix}`);
      if (Array.isArray(payload)) throw new RouteError(400, 'path is a directory');
      const content = payload.encoding === 'base64' ? Buffer.from(payload.content ?? '', 'base64').toString('utf8') : String(payload.content ?? '');
      return { path: payload.path, size: payload.size, text: content.slice(0, 300000) };
    }),

    /** Local git repositories under the configured roots. */
    'GET /local': () => withState((state) => scanLocalRepos(state)),

    /** Working-tree status for one local repository. */
    'GET /git/status': (body, query) => withState(async (state) => {
      const repo = await resolveRepo(state, query.get('repo'));
      const [status, remote] = await Promise.all([
        runGit(repo, ['status', '--porcelain=v2', '--branch'], { timeoutMs: state.gitTimeoutMs }),
        runGit(repo, ['remote', '-v'], { timeoutMs: state.gitTimeoutMs }),
      ]);
      if (status.code !== 0) throw new RouteError(409, `git status failed: ${status.stderr.trim()}`);
      const head = state.recentRepos[0];
      if (head !== repo) await saveState({ ...state, recentRepos: [repo, ...state.recentRepos.filter((entry) => entry !== repo)].slice(0, 20) });
      return {
        repo,
        status: parseStatus(status.stdout),
        remotes: parseRemotes(remote.stdout),
      };
    }),

    /** Diff of the working tree (or the index), optionally one path. */
    'GET /git/diff': (body, query) => withState(async (state) => {
      const repo = await resolveRepo(state, query.get('repo'));
      const staged = query.get('staged') === 'true';
      const args = ['diff', '--no-color', '--no-ext-diff'];
      if (staged) args.push('--cached');
      const file = (query.get('file') ?? '').trim();
      if (file !== '') args.push('--', file);
      const result = await runGit(repo, args, { timeoutMs: state.gitTimeoutMs });
      let text = result.stdout;
      let untracked = 0;
      // `git diff` cannot see untracked files, which is exactly what a brand-new
      // file is before its first stage. Render those against the empty blob so
      // the review surface is not blank for new work. `--no-index` exits 1
      // whenever the two sides differ, so the exit code is ignored here.
      if (!staged && file === '') {
        const listed = await runGit(repo, ['ls-files', '--others', '--exclude-standard'], { timeoutMs: state.gitTimeoutMs });
        const files = listed.stdout.split('\n').filter((line) => line !== '');
        untracked = files.length;
        for (const entry of files.slice(0, 50)) {
          const one = await runGit(repo, ['diff', '--no-color', '--no-ext-diff', '--no-index', '/dev/null', entry], { timeoutMs: state.gitTimeoutMs });
          if (one.stdout !== '') text += one.stdout;
        }
      }
      return { repo, staged, untracked, text, truncated: result.truncated };
    }),

    /** Commit history. */
    'GET /git/log': (body, query) => withState(async (state) => {
      const repo = await resolveRepo(state, query.get('repo'));
      const limit = clampInt(query.get('limit'), 1, 200, 30);
      const result = await gitOrThrow(state, repo, ['log', `-n${limit}`, '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s']);
      return {
        repo,
        commits: result.stdout.split('\n').filter((line) => line !== '').map((line) => {
          const [sha, short, author, date, subject] = line.split('\u001f');
          return { sha, short, author, date, subject };
        }),
      };
    }),

    /** Local and remote branches. */
    'GET /git/branches': (body, query) => withState(async (state) => {
      const repo = await resolveRepo(state, query.get('repo'));
      const [local, remote] = await Promise.all([
        runGit(repo, ['branch', '--format=%(refname:short)'], { timeoutMs: state.gitTimeoutMs }),
        runGit(repo, ['branch', '-r', '--format=%(refname:short)'], { timeoutMs: state.gitTimeoutMs }),
      ]);
      return {
        repo,
        local: local.stdout.split('\n').filter((line) => line !== ''),
        remote: remote.stdout.split('\n').filter((line) => line !== '' && !line.includes('->')),
      };
    }),

    /** Stage everything (or an explicit list) and commit. */
    'POST /git/commit': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (message === '') throw new RouteError(400, 'commit message is required');
      const files = Array.isArray(body.files) ? body.files.filter((entry) => typeof entry === 'string' && entry !== '') : [];
      if (files.length === 0) {
        await gitOrThrow(state, repo, ['add', '-A']);
      } else {
        await gitOrThrow(state, repo, ['add', '--', ...files]);
      }
      const staged = await runGit(repo, ['diff', '--cached', '--name-only'], { timeoutMs: state.gitTimeoutMs });
      const stagedFiles = staged.stdout.split('\n').filter((line) => line !== '');
      if (stagedFiles.length === 0) throw new RouteError(409, 'nothing staged to commit');
      const commit = await gitOrThrow(state, repo, ['commit', '-m', message]);
      return { repo, stagedFiles, output: `${commit.stdout}\n${commit.stderr}`.trim() };
    }),

    /** Fetch from a remote. */
    'POST /git/fetch': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const remote = typeof body.remote === 'string' && body.remote !== '' ? body.remote : 'origin';
      const result = await gitOrThrow(state, repo, ['fetch', '--prune', remote]);
      return { repo, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Pull the current branch (fast-forward only unless asked otherwise). */
    'POST /git/pull': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const remote = typeof body.remote === 'string' && body.remote !== '' ? body.remote : 'origin';
      const branch = typeof body.branch === 'string' && body.branch !== '' ? body.branch : null;
      const args = ['pull', '--no-edit'];
      if (body.rebase !== true) args.push('--ff-only');
      else args.push('--rebase');
      args.push(remote);
      if (branch !== null) args.push(branch);
      const result = await gitOrThrow(state, repo, args);
      return { repo, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Push the current branch, optionally setting its upstream. */
    'POST /git/push': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const remote = typeof body.remote === 'string' && body.remote !== '' ? body.remote : 'origin';
      const branch = typeof body.branch === 'string' && body.branch !== '' ? body.branch : null;
      const current = await runGit(repo, ['rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: state.gitTimeoutMs });
      const name = branch ?? current.stdout.trim();
      if (name === '' || name === 'HEAD') throw new RouteError(409, 'cannot push a detached HEAD; check out a branch first');
      const args = ['push'];
      if (body.force === true) args.push('--force-with-lease');
      if (body.setUpstream === true || branch !== null) args.push('--set-upstream');
      args.push(remote, name);
      const result = await runGit(repo, args, { proxy: state.proxy, timeoutMs: state.gitTimeoutMs });
      if (result.code !== 0) {
        const detail = (result.stderr || result.stdout).trim().split('\n').slice(0, 12).join('\n');
        throw new RouteError(409, `git push failed (exit ${result.code}):${detail}`);
      }
      return { repo, branch: name, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Check out an existing branch, or create one. */
    'POST /git/checkout': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
      if (branch === '') throw new RouteError(400, 'branch is required');
      const args = body.create === true ? ['checkout', '-b', branch] : ['checkout', branch];
      const result = await gitOrThrow(state, repo, args);
      return { repo, branch, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Point `origin` (or another remote) at a URL. */
    'POST /git/remote': (body) => withState(async (state) => {
      const repo = await resolveRepo(state, body.repo);
      const remoteName = typeof body.name === 'string' && body.name !== '' ? body.name : 'origin';
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (url === '') throw new RouteError(400, 'url is required');
      if (!/^(https?:\/\/|git@|ssh:\/\/)/u.test(url)) throw new RouteError(400, 'url must be an http(s) or ssh git URL');
      const existing = await runGit(repo, ['remote', 'get-url', remoteName], { timeoutMs: state.gitTimeoutMs });
      const args = existing.code === 0 ? ['remote', 'set-url', remoteName, url] : ['remote', 'add', remoteName, url];
      const result = await gitOrThrow(state, repo, args);
      return { repo, remote: remoteName, url, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Initialise a repository (and make the first branch `main`). */
    'POST /git/init': (body) => withState(async (state) => {
      const dir = await assertRepoDir(body.repo);
      const result = await gitOrThrow(state, dir, ['init', '-b', 'main']);
      return { repo: dir, output: `${result.stdout}\n${result.stderr}`.trim() };
    }),

    /** Clone a GitHub repository into a directory under the configured roots. */
    'POST /clone': (body) => withState(async (state) => {
      const full = requireFullName(body.full);
      const token = tokenOf(state);
      const targetRoot = typeof body.dir === 'string' && body.dir.trim() !== '' ? resolve(body.dir.trim()) : resolve(state.roots[0] ?? process.cwd());
      assertUnderRoots(state, targetRoot);
      const name = basename(full.split('/')[1] ?? 'repo');
      const target = isAbsolute(targetRoot) && basename(targetRoot) === name ? targetRoot : join(targetRoot, name);
      if (existsSync(target)) throw new RouteError(409, `target already exists: ${target}`);
      await mkdir(targetRoot, { recursive: true });
      const url = token === '' ? `https://github.com/${full}.git` : `https://x-access-token:${token}@github.com/${full}.git`;
      const result = await runGit(targetRoot, ['clone', url, target], { proxy: state.proxy, timeoutMs: Math.max(state.gitTimeoutMs, 300000) });
      if (result.code !== 0) {
        const detail = (result.stderr || result.stdout).replace(/x-access-token:[^@]+@/gu, 'x-access-token:***@').trim().split('\n').slice(0, 8).join('\n');
        throw new RouteError(409, `git clone failed (exit ${result.code}): ${detail}`);
      }
      return { repo: target, full };
    }),

    /**
     * Directory listing for the in-page folder chooser. The native OS dialog is
     * preferred by the panel (the desktop shell owns it); this route is the
     * fallback for a plain Web session, where no dialog can open.
     */
    'GET /fs/list': (body, query) => browseDirectories(query.get('dir')),

    /** Working-tree facts for one folder plus the identity a commit would carry. */
    'GET /fs/check': (body, query) => withState(async (state) => {
      const dir = await resolvePublishDir(query.get('dir'));
      const [inside, remotes, counts, settings] = await Promise.all([
        runGit(dir, ['rev-parse', '--show-toplevel'], { timeoutMs: state.gitTimeoutMs }),
        runGit(dir, ['remote', '-v'], { timeoutMs: state.gitTimeoutMs }),
        describeWorkingTree(dir),
        gitSettings(dir),
      ]);
      return {
        dir: inside.code === 0 && inside.stdout.trim() !== '' ? inside.stdout.trim() : dir,
        isGitRepo: inside.code === 0 && inside.stdout.trim() !== '',
        remotes: remotes.code === 0 ? parseRemotes(remotes.stdout) : [],
        counts,
        settings,
      };
    }),

    /**
     * Everything the publish form shows before it writes anything: repository
     * state, what would be committed, and whether the destination on GitHub
     * already has a branch this push would overwrite.
     */
    'POST /publish/preview': (body) => withState(async (state) => {
      const inspect = await inspectPublishDir(state, body.dir);
      const owner = optionalOwner(body.owner);
      const name = requireRepoName(body.name, inspect.detectedName);
      const branch = optionalBranch(body.branch);
      let full = null;
      if (tokenOf(state) !== '') {
        if (owner !== '') {
          full = `${owner}/${name}`;
        } else {
          const { payload } = await github(state, '/user').catch(() => ({ payload: null }));
          full = payload === null ? null : `${payload.login}/${name}`;
        }
      }
      const preview = {
        ...inspect,
        name,
        owner,
        branch,
        full,
        warnOverwrite: false,
        overwriteDetail: null,
        repoExists: false,
        emptyRemote: false,
      };
      if (full !== null) {
        try {
          const { payload } = await github(state, `/repos/${full}`);
          preview.repoExists = true;
          preview.repoPrivate = payload.private === true;
          preview.repoUrl = payload.html_url ?? `https://github.com/${full}`;
          const ref = await github(state, `/repos/${full}/git/ref/heads/${branch}`).catch(() => null);
          if (ref !== null) {
            preview.warnOverwrite = true;
            preview.overwriteDetail = `GitHub 上的 ${full} 已有 ${branch} 分支（${String(ref.payload.object?.sha ?? '').slice(0, 7)}）。推送会覆盖这个线上分支。`;
          } else {
            preview.emptyRemote = true;
          }
        } catch (cause) {
          if (cause instanceof RouteError && cause.status === 404) {
            preview.repoExists = false;
          } else if (cause instanceof RouteError) {
            preview.remoteError = cause.message;
          }
        }
      }
      // Remember the folder as soon as it passes inspection, so the picker list
      // holds what the user actually publishes rather than every path typed.
      const next = touchRecentFolder(state, inspect.dir);
      if (next.recentFolders[0] !== state.recentFolders?.[0]) await saveState(next);
      return preview;
    }),

    /**
     * Create the local project without touching GitHub: `git init`, `origin`,
     * and a first commit. This is "新建项目" for code written by hand.
     */
    'POST /publish/init': (body) => withState(async (state) => {
      const inspect = await inspectPublishDir(state, body.dir);
      if (inspect.blocked !== null) throw new RouteError(409, inspect.blocked);
      const branch = optionalBranch(body.branch);
      const steps = [];
      if (!inspect.isGitRepo) {
        await mkdir(inspect.dir, { recursive: true });
        await gitOrThrowPublish(state, inspect.dir, ['init', '-b', branch], 'init');
        steps.push(`已在 ${inspect.dir} 初始化 git 仓库（分支 ${branch}）`);
      } else {
        if (inspect.hasCommit && inspect.branch !== null && inspect.branch !== branch) {
          throw new RouteError(409, `当前在分支 ${inspect.branch} 上，与目标分支 ${branch} 不一致。`);
        }
        if (!inspect.hasCommit && inspect.branch !== branch) {
          await gitOrThrowPublish(state, inspect.dir, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`], 'symbolic-ref');
          steps.push(`已把默认分支命名为 ${branch}`);
        }
        steps.push(`已经是 git 仓库：${inspect.dir}`);
      }
      const hasHead = await runGit(inspect.root, ['rev-parse', '--verify', '--quiet', 'HEAD'], { timeoutMs: state.gitTimeoutMs });
      if (hasHead.code !== 0 || hasHead.stdout.trim() === '') {
        const message = resolveCommitMessage(body.commitMessage, inspect.settings);
        await gitOrThrowPublish(state, inspect.root, ['add', '-A'], 'add');
        const staged = await runGit(inspect.root, ['diff', '--cached', '--name-only'], { timeoutMs: state.gitTimeoutMs });
        if (staged.stdout.split('\n').filter((line) => line !== '').length === 0) {
          throw new RouteError(409, '这个文件夹里没有可提交的文件，仓库已初始化但还没有首次提交。');
        }
        const identity = inspect.settings.name !== '' && inspect.settings.email !== ''
          ? []
          : ['-c', 'user.name=github-studio', '-c', 'user.email=github-studio@users.noreply.local'];
        await gitOrThrowPublish(state, inspect.root, [...identity, 'commit', '-m', message], 'commit');
        steps.push(`已创建首个提交：${message}`);
      }
      const owner = optionalOwner(body.owner);
      const full = owner === '' ? null : `${owner}/${requireRepoName(body.name, inspect.detectedName)}`;
      if (full !== null) {
        const protocol = body.protocol === 'ssh' ? 'ssh' : 'https';
        const url = publishRemoteUrl(full, tokenOf(state), protocol);
        const existing = inspect.remotes.find((entry) => entry.name === 'origin');
        if (existing === undefined) {
          await gitOrThrowPublish(state, inspect.root, ['remote', 'add', 'origin', url], 'remote add');
          steps.push(`已添加远程 origin → https://github.com/${full}.git`);
        }
      }
      await saveState(touchRecentFolder(state, inspect.dir));
      return { dir: inspect.root, branch, steps };
    }),

    /**
     * Publish a folder as a new GitHub repository: create it over REST, then
     * push. Long, so it answers with a job id the panel polls.
     */
    'POST /publish/commit': (body) => withState(async (state) => {
      if (tokenOf(state) === '') throw new RouteError(401, '尚未登录 GitHub：请先在「设置」里填写 Personal Access Token');
      return startPublishJob(state, body);
    }),

    /** One publish job's progress (the panel polls until `running` is false). */
    'GET /publish/job': (body, query) => {
      const job = PUBLISH_JOBS.get(String(query.get('id') ?? ''));
      if (job === undefined) throw new RouteError(404, '发布任务不存在或已过期');
      return serializeJob(job);
    },

    /** Open pull requests for a repository. */
    'GET /pulls': (body, query) => withState(async (state) => {
      const full = requireFullName(query.get('full'));
      const state_ = ['open', 'closed', 'all'].includes(query.get('state')) ? query.get('state') : 'open';
      const page = clampInt(query.get('page'), 1, 10, 1);
      const { payload } = await github(state, `/repos/${full}/pulls?state=${state_}&per_page=30&page=${page}&sort=updated&direction=desc`);
      return {
        pulls: payload.map((pr) => ({
          number: pr.number,
          title: pr.title,
          state: pr.state,
          draft: pr.draft === true,
          user: pr.user?.login ?? null,
          avatarUrl: pr.user?.avatar_url ?? null,
          createdAt: pr.created_at,
          updatedAt: pr.updated_at,
          head: pr.head?.ref ?? null,
          base: pr.base?.ref ?? null,
          additions: pr.additions ?? null,
          deletions: pr.deletions ?? null,
          changedFiles: pr.changed_files ?? null,
          comments: pr.comments ?? 0,
          htmlUrl: pr.html_url,
          body: (pr.body ?? '').slice(0, 4000),
        })),
      };
    }),

    /** One pull request with its changed files and patches (the review surface). */
    'GET /pull': (body, query) => withState(async (state) => {
      const full = requireFullName(query.get('full'));
      const number = clampInt(query.get('number'), 1, 1000000, 0);
      if (number === 0) throw new RouteError(400, 'number is required');
      const [pr, files, reviews] = await Promise.all([
        github(state, `/repos/${full}/pulls/${number}`),
        github(state, `/repos/${full}/pulls/${number}/files?per_page=100`),
        github(state, `/repos/${full}/pulls/${number}/reviews?per_page=100`).catch(() => ({ payload: [] })),
      ]);
      return {
        pull: {
          number: pr.payload.number,
          title: pr.payload.title,
          state: pr.payload.state,
          merged: pr.payload.merged === true,
          mergeable: pr.payload.mergeable,
          body: (pr.payload.body ?? '').slice(0, 20000),
          user: pr.payload.user?.login ?? null,
          avatarUrl: pr.payload.user?.avatar_url ?? null,
          head: pr.payload.head?.ref ?? null,
          base: pr.payload.base?.ref ?? null,
          additions: pr.payload.additions ?? null,
          deletions: pr.payload.deletions ?? null,
          changedFiles: pr.payload.changed_files ?? null,
          htmlUrl: pr.payload.html_url,
          createdAt: pr.payload.created_at,
          updatedAt: pr.payload.updated_at,
        },
        files: files.payload.map((file) => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          changes: file.changes,
          patch: (file.patch ?? '').slice(0, 30000),
          blobUrl: file.blob_url,
        })),
        reviews: reviews.payload.map((review) => ({
          id: review.id,
          user: review.user?.login ?? null,
          state: review.state,
          submittedAt: review.submitted_at,
          body: (review.body ?? '').slice(0, 4000),
        })),
      };
    }),

    /** Submit a review: comment, approve, or request changes. */
    'POST /review': (body) => withState(async (state) => {
      const full = requireFullName(body.full);
      const number = clampInt(body.number, 1, 1000000, 0);
      if (number === 0) throw new RouteError(400, 'number is required');
      const event = body.event ?? 'COMMENT';
      if (!['COMMENT', 'APPROVE', 'REQUEST_CHANGES'].includes(event)) throw new RouteError(400, 'event must be COMMENT, APPROVE or REQUEST_CHANGES');
      const text = typeof body.body === 'string' ? body.body : '';
      if (event === 'REQUEST_CHANGES' && text.trim() === '') throw new RouteError(400, 'REQUEST_CHANGES requires a body');
      const { payload } = await github(state, `/repos/${full}/pulls/${number}/reviews`, {
        method: 'POST',
        body: { event, body: text },
      });
      return { id: payload.id, state: payload.state, user: payload.user?.login ?? null };
    }),
  };

  /** Guard + dispatch one request. */
  return async (req, res) => {
    if (!isLoopback(req)) {
      json(res, 403, { error: 'forbidden: loopback-only' });
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = `${req.method ?? 'GET'} ${url.pathname.slice(API_ROOT.length)}`;
    const handler = handlers[route];
    if (handler === undefined) {
      json(res, 404, { error: `unknown github-studio route: ${route}` });
      return;
    }
    let body = {};
    if ((req.method ?? 'GET') === 'POST') {
      const parsed = await readJsonBody(req);
      if (parsed === undefined) {
        json(res, 400, { error: 'invalid JSON body' });
        return;
      }
      body = parsed;
    }
    try {
      const result = await handler(body, url.searchParams);
      json(res, 200, result);
    } catch (cause) {
      if (cause instanceof RouteError) {
        json(res, cause.status, { error: cause.message });
        return;
      }
      ctx.logger?.warn('[dsh-github-studio] route failed', cause);
      json(res, 500, { error: cause instanceof Error ? cause.message : String(cause) });
    }
  };
}

/** Loopback-only peer check; the DSH `/api` fence does not cover this family. */
function isLoopback(req) {
  const address = req.socket?.remoteAddress ?? '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

/** Read a bounded JSON request body. */
function readJsonBody(req) {
  return new Promise((resolvePromise) => {
    let data = '';
    let overflow = false;
    req.on('data', (chunk) => {
      if (data.length + chunk.length > 2 * 1024 * 1024) {
        overflow = true;
        return;
      }
      data += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (overflow || data === '') {
        resolvePromise(data === '' ? {} : undefined);
        return;
      }
      try {
        const parsed = JSON.parse(data);
        resolvePromise(parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : undefined);
      } catch {
        resolvePromise(undefined);
      }
    });
    req.on('error', () => resolvePromise(undefined));
  });
}

/** Parse an integer query parameter with a fallback. */
function clampInt(value, min, max, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Require an `owner/name` repository identity. */
function requireFullName(value) {
  const full = typeof value === 'string' ? value.trim() : '';
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/u.test(full)) throw new RouteError(400, 'full must look like owner/name');
  return full;
}

/** Project a GitHub repository payload onto the fields the panel renders. */
function summarizeRepo(repo) {
  return {
    fullName: repo.full_name,
    name: repo.name,
    owner: repo.owner?.login ?? null,
    ownerAvatar: repo.owner?.avatar_url ?? null,
    description: repo.description ?? null,
    htmlUrl: repo.html_url,
    cloneUrl: repo.clone_url,
    private: repo.private === true,
    fork: repo.fork === true,
    archived: repo.archived === true,
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    watchers: repo.subscribers_count ?? repo.watchers_count ?? 0,
    openIssues: repo.open_issues_count ?? 0,
    language: repo.language ?? null,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    license: repo.license?.spdx_id ?? null,
    defaultBranch: repo.default_branch ?? null,
    updatedAt: repo.updated_at ?? null,
    pushedAt: repo.pushed_at ?? null,
    createdAt: repo.created_at ?? null,
    size: repo.size ?? null,
  };
}

/** Project a GitHub commit payload onto the fields the panel renders. */
function summarizeCommit(commit) {
  return {
    sha: commit.sha,
    short: (commit.sha ?? '').slice(0, 7),
    author: commit.commit?.author?.name ?? commit.author?.login ?? null,
    login: commit.author?.login ?? null,
    avatarUrl: commit.author?.avatar_url ?? null,
    date: commit.commit?.author?.date ?? null,
    subject: (commit.commit?.message ?? '').split('\n')[0],
    htmlUrl: commit.html_url,
  };
}

/** Parse `git remote -v` into name → fetch/push urls. */
function parseRemotes(stdout) {
  const out = {};
  for (const line of stdout.split('\n')) {
    const match = /^(\S+)\s+(\S+)\s+\((fetch|push)\)$/u.exec(line.trim());
    if (match === null) continue;
    out[match[1]] = out[match[1]] ?? { name: match[1], fetch: null, push: null };
    out[match[1]][match[3]] = match[2];
  }
  return Object.values(out);
}

/**
 * Mount the GitHub Studio routes (and the model-facing announcement when the
 * host composes a system-prompt service).
 *
 * @param ctx - host plugin context carrying `webServer`.
 */
export function apply(ctx) {
  ctx.effect(() => {
    const dispose = ctx.webServer.register({
      kind: 'prefix',
      path: API_ROOT,
      handler: makeRoutes(ctx),
    });
    return typeof dispose === 'function' ? dispose : () => {};
  }, 'dsh-github-studio: routes');

  try {
    const systemPrompt = ctx.get('systemPrompt');
    if (systemPrompt !== undefined && typeof systemPrompt.section === 'function') {
      ctx.effect(() => systemPrompt.section({ name: 'plugin:dsh-github-studio', order: GUIDANCE_ORDER, text: GUIDANCE }), 'dsh-github-studio: guidance');
    }
  } catch (cause) {
    ctx.logger?.warn('[dsh-github-studio] guidance section not mounted', cause);
  }

  ctx.logger?.info('[dsh-github-studio] routes mounted at ' + API_ROOT);
}
