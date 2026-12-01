/**
 * Client-half render test for dsh-github-studio.
 *
 * The bundle has no build step and this checkout has no react-dom, so this file
 * supplies both sides of the contract itself:
 *   - a fake `window.__ModuleLoader__` that hands the factory the *real* react
 *     `createElement` while shimming the hook calls, and
 *   - a small hook-capable renderer: it builds a nested tree, keeps hook state
 *     per component position, honours `useCallback`/`useMemo` dependency
 *     identity, runs `useEffect` after each pass, and re-renders on `setState`.
 *
 * A stubbed `fetch` stands in for the host routes, so the assertions read real
 * rendered output for both the loading and the loaded branches.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require_ = createRequire('C:/deepseek/DSH Desktop/resources/app/package.json');
const realReact = require_('react');

/** Plugin directory under test; point it at the installed copy to verify the deployment. */
const PLUGIN_DIR = process.env.GHS_DIR ?? 'D:/Deepseek/dsh-github-studio';

const results = [];
let failures = 0;
const check = (label, condition, detail = '') => {
  results.push(`${condition ? 'PASS' : 'FAIL'}  ${label}${detail === '' ? '' : `  — ${detail}`}`);
  if (!condition) failures += 1;
};

//#region canned host responses
const account = { login: 'eminem-git', name: 'mankey-git', avatarUrl: null, htmlUrl: 'https://github.com/eminem-git', publicRepos: 2, scopes: 'repo' };
const ROUTES = {
  '/api/github-studio/status': {
    authenticated: true, account, authError: null, tokenSet: true, tokenFromEnv: false,
    apiBase: 'https://api.github.com', proxy: '', roots: ['D:\\code'], recentRepos: ['D:\\code\\demo'], scanDepth: 3, scanEntries: 400, defaultRoots: [],
  },
  '/api/github-studio/repos': {
    repos: [
      { fullName: 'eminem-git/life-forever', name: 'life-forever', description: 'life log', stars: 3, forks: 1, openIssues: 0, language: 'Python', private: true, updatedAt: '2026-10-15T00:00:00Z' },
      { fullName: 'eminem-git/hello', name: 'hello', description: null, stars: 0, forks: 0, openIssues: 0, language: null, private: false, updatedAt: '2026-10-14T00:00:00Z' },
    ],
  },
  '/api/github-studio/local': {
    repos: [{ path: 'D:\\code\\demo', name: 'demo', branch: 'main', remote: 'git@github.com:eminem-git/demo.git', ahead: 1, behind: 0, dirty: 2, lastCommitAt: '2026-10-15T00:00:00Z', lastCommitSubject: 'add feature' }],
  },
  '/api/github-studio/git/status': {
    repo: 'D:\\code\\demo',
    status: { branch: 'main', upstream: 'origin/main', ahead: 1, behind: 0, staged: [], unstaged: [{ path: 'app.py', index: '.', worktree: 'M' }], untracked: [{ path: 'new.txt' }], conflicted: [] },
    remotes: [{ name: 'origin', fetch: 'git@github.com:eminem-git/demo.git', push: 'git@github.com:eminem-git/demo.git' }],
  },
  '/api/github-studio/git/diff': { repo: 'D:\\code\\demo', staged: false, untracked: 1, text: 'diff --git a/app.py b/app.py\n--- a/app.py\n+++ b/app.py\n@@ -1 +1 @@\n-old line\n+new line\n', truncated: false },
  '/api/github-studio/git/commit': { repo: 'D:\\code\\demo', stagedFiles: ['app.py'], output: '[main abc123] feat: add feature' },
  '/api/github-studio/git/push': { repo: 'D:\\code\\demo', branch: 'main', output: 'pushed to origin/main' },
  '/api/github-studio/git/pull': { repo: 'D:\\code\\demo', output: 'already up to date' },
  '/api/github-studio/git/fetch': { repo: 'D:\\code\\demo', output: 'fetched origin' },
  '/api/github-studio/search': { total: 72783, repos: [{ fullName: 'deepseek-ai/DeepSeek-V3', name: 'DeepSeek-V3', description: 'LLM', stars: 100000, forks: 9000, openIssues: 12, language: 'Python', updatedAt: '2026-10-01T00:00:00Z' }] },
  '/api/github-studio/trending': { since: 'weekly', total: 500, repos: [{ fullName: 'trend/repo', name: 'repo', description: 'hot', stars: 42, forks: 1, openIssues: 0, language: 'Go', updatedAt: '2026-10-16T00:00:00Z' }] },
  '/api/github-studio/pulls': { pulls: [{ number: 7, title: 'Fix the thing', state: 'open', draft: false, user: 'octocat', createdAt: '2026-10-10T00:00:00Z', updatedAt: '2026-10-15T00:00:00Z', head: 'fix', base: 'main', comments: 2, htmlUrl: 'https://github.com/x/y/pull/7' }] },
  '/api/github-studio/pull': {
    pull: { number: 7, title: 'Fix the thing', state: 'open', merged: false, mergeable: true, body: 'Please review', user: 'octocat', head: 'fix', base: 'main', additions: 4, deletions: 2, changedFiles: 1, htmlUrl: 'https://github.com/x/y/pull/7', createdAt: '2026-10-10T00:00:00Z', updatedAt: '2026-10-15T00:00:00Z' },
    files: [{ filename: 'src/app.js', status: 'modified', additions: 4, deletions: 2, changes: 6, patch: '@@ -1 +1 @@\n-a\n+b\n', blobUrl: 'https://example/blob' }],
    reviews: [{ id: 1, user: 'reviewer', state: 'COMMENTED', submittedAt: '2026-10-15T00:00:00Z', body: 'looks fine' }],
  },
  '/api/github-studio/fs/list': {
    current: 'D:\\code',
    parent: 'D:\\',
    home: 'C:\\Users\\eminem-git',
    roots: [],
    entries: [{ name: 'demo', path: 'D:\\code\\demo' }, { name: 'fresh-project', path: 'D:\\code\\fresh-project' }],
    truncated: false,
  },
  '/api/github-studio/publish/preview': {
    dir: 'D:\\code\\fresh-project',
    chosen: 'D:\\code\\fresh-project',
    root: 'D:\\code\\fresh-project',
    isGitRepo: false,
    folderGit: false,
    gitError: null,
    remotes: [],
    origin: '',
    branch: null,
    hasCommit: false,
    detectedName: 'fresh-project',
    name: 'fresh-project',
    owner: '',
    full: 'eminem-git/fresh-project',
    counts: null,
    folder: { files: 12, dirs: 3, truncated: false },
    settings: { name: 'eminem-git', email: 'eminem@example.com', useConfigOnly: false },
    blocked: null,
    repoExists: false,
    emptyRemote: false,
    warnOverwrite: false,
    overwriteDetail: null,
    checkedAt: '2026-10-15T00:00:00Z',
  },
  '/api/github-studio/publish/init': {
    dir: 'D:\\code\\fresh-project',
    branch: 'main',
    steps: ['已在 D:\\code\\fresh-project 初始化 git 仓库（分支 main）', '已创建首个提交：Initial commit'],
  },
  '/api/github-studio/publish/commit': {
    id: 'pub-test-1',
    stage: 'pushing',
    dir: 'D:\\code\\fresh-project',
    full: 'eminem-git/fresh-project',
    startedAt: '2026-10-15T00:00:00Z',
    finishedAt: null,
    error: null,
    result: null,
    running: true,
  },
  '/api/github-studio/publish/job': {
    id: 'pub-test-1',
    stage: 'done',
    dir: 'D:\\code\\fresh-project',
    full: 'eminem-git/fresh-project',
    startedAt: '2026-10-15T00:00:00Z',
    finishedAt: '2026-10-15T00:00:12Z',
    error: null,
    result: {
      full: 'eminem-git/fresh-project',
      url: 'https://github.com/eminem-git/fresh-project',
      cloneUrl: 'https://github.com/eminem-git/fresh-project.git',
      branch: 'main',
      visibility: 'public',
      steps: ['已在 D:\\code\\fresh-project 初始化 git 仓库（分支 main）', '已创建首个提交：Initial commit', '已在 GitHub 创建 eminem-git/fresh-project（公开）', '已推送到 eminem-git/fresh-project 的 main 分支'],
      created: true,
      existing: false,
      output: 'To https://github.com/eminem-git/fresh-project.git\n * [new branch]      HEAD -> main',
    },
    running: false,
  },
};

const fetchCalls = [];
globalThis.fetch = async (url, options) => {
  const path = String(url).split('?')[0];
  fetchCalls.push({ path, method: options?.method ?? 'GET', body: options?.body });
  const canned = ROUTES[path];
  if (canned === undefined) return { ok: false, status: 404, text: async () => JSON.stringify({ error: `no canned response for ${path}` }) };
  return { ok: true, status: 200, text: async () => JSON.stringify(canned) };
};
//#endregion

//#region mini renderer
let current = null;
const instances = new Map();
let dirty = false;
const pendingEffects = [];

const depsEqual = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));

function instanceAt(id) {
  let inst = instances.get(id);
  if (inst === undefined) {
    inst = { id, cursor: 0, hooks: [], cleanups: [] };
    instances.set(id, inst);
  }
  return inst;
}

const hooks = {
  useState(initial) {
    const inst = current;
    const slot = inst.cursor++;
    if (!(slot in inst.hooks)) inst.hooks[slot] = typeof initial === 'function' ? initial() : initial;
    const set = (next) => {
      const value = typeof next === 'function' ? next(inst.hooks[slot]) : next;
      if (!Object.is(value, inst.hooks[slot])) {
        inst.hooks[slot] = value;
        dirty = true;
      }
    };
    return [inst.hooks[slot], set];
  },
  useEffect(fn, deps) {
    const inst = current;
    const slot = inst.cursor++;
    const slotId = `${inst.id}#${slot}`;
    const previous = inst.hooks[slot];
    if (previous !== undefined && depsEqual(previous, deps)) return;
    inst.hooks[slot] = deps;
    pendingEffects.push({ slotId, fn });
  },
  useCallback(fn, deps) {
    const inst = current;
    const slot = inst.cursor++;
    const previous = inst.hooks[slot];
    if (previous !== undefined && depsEqual(previous.deps, deps)) return previous.value;
    inst.hooks[slot] = { deps, value: fn };
    return fn;
  },
  useMemo(fn, deps) {
    const inst = current;
    const slot = inst.cursor++;
    const previous = inst.hooks[slot];
    if (previous !== undefined && depsEqual(previous.deps, deps)) return previous.value;
    const value = fn();
    inst.hooks[slot] = { deps, value };
    return value;
  },
  useRef(initial) {
    const inst = current;
    const slot = inst.cursor++;
    if (!(slot in inst.hooks)) inst.hooks[slot] = { current: initial };
    return inst.hooks[slot];
  },
};

const shimmedReact = { createElement: realReact.createElement, Fragment: realReact.Fragment, ...hooks };

/** Render one element into a nested node tree, invoking every function component. */
function renderNode(element, path, owner) {
  if (element === null || element === undefined || typeof element === 'boolean') return;
  if (Array.isArray(element)) {
    element.forEach((child, index) => renderNode(child, `${path}.${index}`, owner));
    return;
  }
  if (typeof element === 'string' || typeof element === 'number') {
    owner.push({ kind: 'text', text: String(element) });
    return;
  }
  if (typeof element.type === 'function') {
    const inst = instanceAt(`${path}|${element.type.name ?? 'anon'}`);
    const previousOwner = current;
    current = inst;
    inst.cursor = 0;
    let rendered;
    try {
      rendered = element.type(element.props);
    } finally {
      current = previousOwner;
    }
    renderNode(rendered, path, owner);
    return;
  }
  const children = [];
  owner.push({ kind: 'host', type: element.type, props: element.props, children });
  renderNode(element.props?.children, path, children);
}

/** Render repeatedly until the tree is stable across several drained passes. */
async function render(element) {
  let host = [];
  let cleanStreak = 0;
  for (let pass = 0; pass < 80; pass += 1) {
    // Drain first: a click starts an async handler whose `setState` lands after
    // the pass that would otherwise look finished.
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    dirty = false;
    pendingEffects.length = 0;
    host = [];
    renderNode(element, 'root', host);

    if (pendingEffects.length > 0) {
      for (const effect of pendingEffects) {
        const instanceId = effect.slotId.split('#')[0];
        const inst = instances.get(instanceId);
        const cleanup = effect.fn();
        if (typeof cleanup === 'function') inst.cleanups.push(cleanup);
      }
      cleanStreak = 0;
      continue;
    }
    if (dirty) {
      cleanStreak = 0;
      continue;
    }
    cleanStreak += 1;
    if (cleanStreak >= 3) return host;
  }
  return host;
}

/** All text under a node, depth-first. */
function textOf(nodes) {
  const parts = [];
  const walk = (list) => {
    for (const node of list) {
      if (node.kind === 'text') parts.push(node.text);
      else walk(node.children);
    }
  };
  walk(Array.isArray(nodes) ? nodes : [nodes]);
  return parts.join(' ');
}

/** Depth-first search over host nodes. */
function findHost(nodes, predicate) {
  for (const node of nodes) {
    if (node.kind === 'host') {
      if (predicate(node)) return node;
      const hit = findHost(node.children, predicate);
      if (hit !== undefined) return hit;
    }
  }
  return undefined;
}

const findButton = (nodes, label) => findHost(nodes, (node) => node.type === 'button' && textOf([node]).includes(label));
/** A labelled primary button. "提交" is both a tab and the submit action, so the
 * label alone is ambiguous; `data-kind` is set by the Button primitive. */
const findPrimary = (nodes, label) => findHost(nodes, (node) => node.type === 'button' && node.props?.['data-kind'] === 'primary' && textOf([node]).includes(label));
const findInput = (nodes, placeholder) => findHost(nodes, (node) => node.type === 'input' && String(node.props?.placeholder ?? '').includes(placeholder));
const findAllButtons = (nodes, label) => {
  const found = [];
  const walk = (list) => {
    for (const node of list) {
      if (node.kind === 'host') {
        if (node.type === 'button' && textOf([node]).includes(label)) found.push(node);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return found;
};
//#endregion

//#region load the bundle
const source = readFileSync(`${PLUGIN_DIR}/lib/client.js`, 'utf8');
let loaded = null;
globalThis.window = { __ModuleLoader__: { load: (entry) => { loaded = entry; } }, open() {} };
globalThis.document = { getElementById: () => null, createElement: () => ({ set textContent(v) {}, id: '' }), head: { appendChild() {} } };

// eslint-disable-next-line no-new-func
new Function(source)();

check('bundle calls window.__ModuleLoader__.load', loaded !== null);
check('loader id is the package name', loaded?.id === 'dsh-github-studio', String(loaded?.id));

const module_ = loaded.factory((name) => (name === 'react' ? shimmedReact : require_(name)));
check('bundle exports apply()', typeof module_.apply === 'function');
check('bundle exports inject', Array.isArray(module_.inject) && module_.inject.includes('slots'));
check('bundle exports PANEL_ID', module_.PANEL_ID === 'github-studio');
//#endregion

//#region slot registrations
try {
const registrations = [];
module_.apply({
  slots: {
    inject: (name, fn) => registrations.push({ injected: name, dispose: fn() }),
    register: (options, component) => (registrations.push({ options, component }), () => {}),
  },
});

const panelReg = registrations.find((entry) => entry.options?.name === 'main');
const sidebarReg = registrations.find((entry) => entry.options?.name === 'sidebar.panellist');

check('registers into the "main" slot', panelReg !== undefined, JSON.stringify(registrations.map((r) => r.options?.name ?? r.injected)));
check('main slot is keyed by PANEL_ID', panelReg?.options?.key === 'github-studio', String(panelReg?.options?.key));
check('registers into "sidebar.panellist"', sidebarReg !== undefined);
check('sidebar entry uses the same id', sidebarReg?.options?.id === 'github-studio', String(sidebarReg?.options?.id));
check('sidebar entry carries an order', typeof sidebarReg?.options?.order === 'number');
check('sidebar entry carries a label', sidebarReg?.options?.label === 'GitHub', String(sidebarReg?.options?.label));
const injectedNames = registrations.map((entry) => entry.injected).filter(Boolean).sort();
check('injects both parent slots', JSON.stringify(injectedNames) === JSON.stringify(['main', 'sidebar.panellist']), JSON.stringify(injectedNames));

const iconHost = await render(realReact.createElement(sidebarReg.component, { size: 18 }));
const svg = findHost(iconHost, (node) => node.type === 'svg');
check('sidebar icon renders an svg', svg !== undefined);
check('sidebar icon honours the requested size', svg?.props?.width === 18 && svg?.props?.height === 18, String(svg?.props?.width));
//#endregion

//#region panel + repos tab
const Panel = panelReg.component;
const element = realReact.createElement(Panel, {});
let host = await render(element);
let text = textOf(host);

check('panel renders its title', text.includes('GitHub'), text.slice(0, 90));
check('panel renders every tab', ['仓库', '发布', '提交', '开源', '审查', '设置'].every((label) => text.includes(label)), text.slice(0, 160));
check('panel shows the signed-in account', text.includes('eminem-git'), text.slice(0, 200));
check('panel issued a status request', fetchCalls.some((call) => call.path === '/api/github-studio/status'));
check('repos tab lists a remote repository', text.includes('eminem-git/life-forever'), text.slice(0, 300));
check('repos tab marks a private repository', text.includes('私有'));
check('repos tab lists a local repository', text.includes('demo'));
check('repos tab shows ahead/dirty counts', text.includes('↑1') && text.includes('2 处改动'), text.slice(0, 400));
check('repos tab shows stars', text.includes('★ 3'), text.slice(0, 400));
//#endregion

//#region commit tab
findButton(host, '提交').props.onClick();
host = await render(element);
const pathInput = findInput(host, '本地仓库绝对路径');
check('commit tab exposes the repository path field', pathInput !== undefined);

pathInput.props.onChange({ target: { value: 'D:\\code\\demo' } });
host = await render(element);
findButton(host, '读取状态').props.onClick();
host = await render(element);
text = textOf(host);

check('commit tab shows the branch after 读取状态', text.includes('分支 main'), text.slice(0, 500));
check('commit tab shows the upstream badge', text.includes('上游 origin/main'), text.slice(0, 500));
check('commit tab lists changed files', text.includes('app.py') && text.includes('new.txt'), text.slice(0, 600));
check('commit tab shows the diff body', text.includes('new line'), text.slice(0, 700));
check('commit tab disables 提交 until a message exists', findPrimary(host, '提交')?.props?.disabled === true, String(findPrimary(host, '提交')?.props?.disabled));

const messageBox = findHost(host, (node) => node.type === 'textarea');
check('commit tab exposes the message box', messageBox !== undefined, messageBox === undefined ? text.slice(0, 900) : '');
messageBox?.props?.onChange({ target: { value: 'feat: add feature' } });
host = await render(element);
check('commit button enables once a message exists', findPrimary(host, '提交')?.props?.disabled === false, String(findPrimary(host, '提交')?.props?.disabled));

findPrimary(host, '提交')?.props?.onClick();
host = await render(element);
check('commit calls the commit route with the message', fetchCalls.some((call) => call.path === '/api/github-studio/git/commit' && String(call.body).includes('feat: add feature')), JSON.stringify(fetchCalls.map((c) => c.path)));
check('commit result is rendered', textOf(host).includes('已提交'), textOf(host).slice(0, 700));

findPrimary(host, '推送')?.props?.onClick();
host = await render(element);
check('push calls the push route', fetchCalls.some((call) => call.path === '/api/github-studio/git/push'), JSON.stringify(fetchCalls.map((c) => c.path)));
check('push result is rendered', textOf(host).includes('已推送'), textOf(host).slice(0, 700));
//#endregion

//#region publish tab
findButton(host, '发布').props.onClick();
host = await render(element);
text = textOf(host);
check('publish tab explains the flow', text.includes('选择文件夹') && text.includes('仓库信息'), text.slice(0, 400));
check('publish tab starts with an empty folder field', findInput(host, 'D:\\code\\my-new-project') !== undefined);
check('publish tab offers the browser fallback', findButton(host, '浏览目录') !== undefined);

findInput(host, 'D:\\code\\my-new-project').props.onChange({ target: { value: 'D:\\code\\fresh-project' } });
host = await render(element);
findButton(host, '检查文件夹').props.onClick();
host = await render(element);
text = textOf(host);
check('check calls the preview route', fetchCalls.some((call) => call.path === '/api/github-studio/publish/preview' && String(call.body).includes('fresh-project')), JSON.stringify(fetchCalls.map((c) => c.path)));
check('check shows the folder is not a repository yet', text.includes('还不是 git 仓库'), text.slice(0, 700));
check('check fills the repository name from the folder', findHost(host, (node) => node.type === 'input' && node.props?.value === 'fresh-project') !== undefined, textOf(host).slice(0, 400));
check('check lists the steps the publish will run', text.includes('git init') && text.includes('git push'), text.slice(0, 900));
check('publish is disabled until the form is checked', findAllButtons(host, '创建并发布到 GitHub')[0]?.props?.disabled !== true, String(findAllButtons(host, '创建并发布到 GitHub')[0]?.props?.disabled));

const publishButton = findAllButtons(host, '创建并发布到 GitHub')[0];
publishButton.props.onClick();
await new Promise((resolve) => setTimeout(resolve, 0));
host = await render(element);
check('publish calls the commit route', fetchCalls.some((call) => call.path === '/api/github-studio/publish/commit' && String(call.body).includes('fresh-project')), JSON.stringify(fetchCalls.map((c) => c.path)));
check('publish shows the finished job stage', textOf(host).includes('发布完成'), textOf(host).slice(0, 900));
check('publish reports the created repository', textOf(host).includes('https://github.com/eminem-git/fresh-project'), textOf(host).slice(0, 900));
check('publish lists what it did', textOf(host).includes('已推送到 eminem-git/fresh-project 的 main 分支'), textOf(host).slice(0, 900));
check('publish offers to open the new repository', findButton(host, '查看仓库详情') !== undefined);
check('publish polls the job route', fetchCalls.some((call) => call.path === '/api/github-studio/publish/job'));

findButton(host, '浏览目录').props.onClick();
host = await render(element);
check('the folder browser lists directories', textOf(host).includes('fresh-project') && textOf(host).includes('demo'), textOf(host).slice(0, 600));
check('the folder browser reads the listing route', fetchCalls.some((call) => call.path === '/api/github-studio/fs/list'));
check('the folder browser can pick the folder shown', findButton(host, '选择这个文件夹') !== undefined);

findButton(host, '只新建本地仓库').props.onClick();
host = await render(element);
check('local init calls the init route', fetchCalls.some((call) => call.path === '/api/github-studio/publish/init'), JSON.stringify(fetchCalls.map((c) => c.path)));
//#endregion

//#region explore tab
findButton(host, '开源').props.onClick();
host = await render(element);
const searchInput = findInput(host, '搜索开源项目');
check('explore tab exposes the search box', searchInput !== undefined);

searchInput.props.onChange({ target: { value: 'deepseek' } });
host = await render(element);
findButton(host, '搜索').props.onClick();
host = await render(element);
check('explore tab renders search results', textOf(host).includes('deepseek-ai/DeepSeek-V3'), textOf(host).slice(0, 600));
check('explore tab reports the result count', textOf(host).includes('72.8k'), textOf(host).slice(0, 600));

// The trending buttons are the three following "热门" in the same row.
findAllButtons(host, '本周')[0].props.onClick();
host = await render(element);
check('explore tab renders trending results', textOf(host).includes('trend/repo'), textOf(host).slice(0, 600));
check('trending calls the trending route', fetchCalls.some((call) => call.path === '/api/github-studio/trending'));
//#endregion

//#region review tab
findButton(host, '审查').props.onClick();
host = await render(element);
const repoInput = findInput(host, 'owner/name');
check('review tab exposes the repository field', repoInput !== undefined);

repoInput.props.onChange({ target: { value: 'x/y' } });
host = await render(element);
findButton(host, '加载 Pull Request').props.onClick();
host = await render(element);
check('review tab lists pull requests', textOf(host).includes('#7 Fix the thing'), textOf(host).slice(0, 600));

findHost(host, (node) => node.props?.className === 'ghs-item' && textOf([node]).includes('#7')).props.onClick();
host = await render(element);
text = textOf(host);
check('pull detail renders additions/deletions', text.includes('+4') && text.includes('-2'), text.slice(0, 500));
check('pull detail lists changed files', text.includes('src/app.js'), text.slice(0, 600));
check('pull detail renders existing reviews', text.includes('COMMENTED'), text.slice(0, 700));
check('request-changes needs a body first', findButton(host, '请求修改').props.disabled === true);

findButton(host, '展开补丁').props.onClick();
host = await render(element);
check('pull detail expands the patch', textOf(host).includes('+b'), textOf(host).slice(0, 800));
//#endregion

//#region settings tab
findButton(host, '设置').props.onClick();
host = await render(element);
text = textOf(host);
check('settings tab renders the account block', text.includes('GitHub 账号') && text.includes('eminem-git'), text.slice(0, 600));
check('settings tab renders the interface block', text.includes('GitHub API 地址'));
check('settings tab lists the configured root', text.includes('D:\\code'), text.slice(0, 800));
check('settings tab renders the privacy note', text.includes('不会返回给前端'));
check('settings tab hides the token field while signed in', text.includes('Personal Access Token') === false);
check('settings tab shows the sign-out button', findButton(host, '退出登录') !== undefined);
//#endregion
} catch (cause) {
  check('the interaction sweep ran to completion', false, cause instanceof Error ? cause.stack : String(cause));
}

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} client checks passed`);
if (failures > 0) console.log(`FAILURES: ${failures}`);
