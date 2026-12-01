/**
 * Host-half contract test for dsh-github-studio.
 *
 * Mounts the plugin against a fake cordis context, then drives the real route
 * handler with fake req/res objects over a real temporary git repository. Run
 * through the app's own Node (`ELECTRON_RUN_AS_NODE=1 <exe> --input-type=module -`).
 */
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const results = [];
let failures = 0;
const check = (label, condition, detail = '') => {
  results.push(`${condition ? 'PASS' : 'FAIL'}  ${label}${detail === '' ? '' : `  — ${detail}`}`);
  if (!condition) failures += 1;
};

// Isolate the sidecar state under a scratch DSH home before anything reads it.
const sandbox = mkdtempSync(join(tmpdir(), 'ghs-test-'));
process.env.DSH_HOME = join(sandbox, 'home');
mkdirSync(process.env.DSH_HOME, { recursive: true });

const plugin = await import(`file:///${(process.env.GHS_DIR ?? 'D:/Deepseek/dsh-github-studio').replace(/ /gu, '%20')}/lib/index.js`);

// ---- fake cordis context -------------------------------------------------
let handler = null;
const logged = [];
const fakeCtx = {
  logger: { info: (m) => logged.push(String(m)), warn: (m) => logged.push(String(m)) },
  get: () => undefined,
  effect: (fn) => {
    const dispose = fn();
    return typeof dispose === 'function' ? dispose : () => {};
  },
  webServer: {
    register(route) {
      handler = route.handler;
      return () => {
        handler = null;
      };
    },
  },
};

plugin.apply(fakeCtx);
check('apply() registers a prefix route', handler !== null);
check('plugin exports a stable name', plugin.name === 'dsh-github-studio');
check('plugin injects webServer', Array.isArray(plugin.inject) && plugin.inject.includes('webServer'));

// ---- fake req/res --------------------------------------------------------
function call(method, url, { body, remoteAddress = '127.0.0.1' } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.socket = { remoteAddress };
  const res = {
    statusCode: 0,
    headers: {},
    chunks: [],
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(text) {
      this.chunks.push(text ?? '');
    },
  };
  const done = handler(req, res);
  setImmediate(() => {
    if (method === 'POST') {
      req.emit('data', Buffer.from(JSON.stringify(body ?? {})));
    }
    req.emit('end');
  });
  return done.then(() => ({
    status: res.statusCode,
    json: (() => {
      try {
        return JSON.parse(res.chunks.join(''));
      } catch {
        return null;
      }
    })(),
    raw: res.chunks.join(''),
  }));
}

// ---- loopback guard ------------------------------------------------------
const denied = await call('GET', '/api/github-studio/status', { remoteAddress: '10.0.0.5' });
check('non-loopback peer is refused 403', denied.status === 403, `got ${denied.status}`);

// ---- route index / unknown route ----------------------------------------
const index = await call('GET', '/api/github-studio');
check('route index answers 200', index.status === 200);
check('route index lists the commit route', JSON.stringify(index.json?.routes ?? []).includes('POST /git/commit'));

const unknown = await call('GET', '/api/github-studio/nope');
check('unknown route answers 404', unknown.status === 404, `got ${unknown.status}`);

// ---- status / config -----------------------------------------------------
const status = await call('GET', '/api/github-studio/status');
check('status answers 200', status.status === 200);
check('status reports unauthenticated', status.json?.authenticated === false);
check('status never returns a token field', !('token' in (status.json ?? {})));

const badConfig = await call('POST', '/api/github-studio/config', { body: { evil: 1 } });
check('unknown config field is refused 400', badConfig.status === 400, `got ${badConfig.status}`);

const badApiBase = await call('POST', '/api/github-studio/config', { body: { apiBase: 'http://evil.example' } });
check('non-https apiBase is refused 400', badApiBase.status === 400, `got ${badApiBase.status}`);

const badRoots = await call('POST', '/api/github-studio/config', { body: { roots: ['relative/path'] } });
check('relative root is refused 400', badRoots.status === 400, `got ${badRoots.status}`);

// ---- real git repository -------------------------------------------------
const repoRoot = join(sandbox, 'repos');
const repo = join(repoRoot, 'demo');
mkdirSync(repo, { recursive: true });
const git = (args) => execFileSync('git', args, { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
git(['init', '-b', 'main']);
git(['config', 'user.email', 'test@example.invalid']);
git(['config', 'user.name', 'Contract Test']);
writeFileSync(join(repo, 'README.md'), '# demo\n');
git(['add', '-A']);
git(['commit', '-m', 'initial commit']);

const configured = await call('POST', '/api/github-studio/config', { body: { roots: [repoRoot], scanDepth: 3 } });
check('roots accepted and persisted', configured.status === 200 && configured.json?.roots?.[0] === repoRoot, JSON.stringify(configured.json));

const local = await call('GET', '/api/github-studio/local');
check('local scan finds the repository', local.status === 200 && local.json?.repos?.some((r) => r.name === 'demo'), JSON.stringify(local.json?.repos?.map((r) => r.name)));
check('local scan reports branch main', local.json?.repos?.[0]?.branch === 'main', String(local.json?.repos?.[0]?.branch));

const gitStatus = await call('GET', `/api/github-studio/git/status?repo=${encodeURIComponent(repo)}`);
check('git status answers 200', gitStatus.status === 200, gitStatus.raw.slice(0, 160));
check('git status reports branch main and clean tree', gitStatus.json?.status?.branch === 'main' && gitStatus.json?.status?.untracked?.length === 0);

const emptyCommit = await call('POST', '/api/github-studio/git/commit', { body: { repo, message: 'nothing here' } });
check('commit with a clean tree is refused 409', emptyCommit.status === 409, `got ${emptyCommit.status}`);

const missingMessage = await call('POST', '/api/github-studio/git/commit', { body: { repo } });
check('commit without a message is refused 400', missingMessage.status === 400, `got ${missingMessage.status}`);

writeFileSync(join(repo, 'feature.txt'), 'hello\n');
const diff = await call('GET', `/api/github-studio/git/diff?repo=${encodeURIComponent(repo)}`);
check('diff shows an untracked new file', diff.status === 200 && diff.json?.text?.includes('feature.txt') && diff.json?.untracked === 1, diff.raw.slice(0, 200));
check('untracked diff carries the new content', diff.json?.text?.includes('+hello'), diff.raw.slice(0, 200));

const committed = await call('POST', '/api/github-studio/git/commit', { body: { repo, message: 'add feature' } });
check('commit succeeds', committed.status === 200, committed.raw.slice(0, 200));
check('commit reports the staged file', JSON.stringify(committed.json?.stagedFiles ?? []) === JSON.stringify(['feature.txt']));

const log = await call('GET', `/api/github-studio/git/log?repo=${encodeURIComponent(repo)}&limit=10`);
check('log lists two commits', log.status === 200 && log.json?.commits?.length === 2, String(log.json?.commits?.length));
check('log newest commit subject matches', log.json?.commits?.[0]?.subject === 'add feature', String(log.json?.commits?.[0]?.subject));

const branches = await call('GET', `/api/github-studio/git/branches?repo=${encodeURIComponent(repo)}`);
check('branches list contains main', branches.status === 200 && branches.json?.local?.includes('main'), JSON.stringify(branches.json?.local));

const checkout = await call('POST', '/api/github-studio/git/checkout', { body: { repo, branch: 'feature-x', create: true } });
check('checkout -b creates a branch', checkout.status === 200, checkout.raw.slice(0, 160));

const badRemoteName = await call('POST', '/api/github-studio/require-full', { body: {} });
check('unmapped POST route answers 404', badRemoteName.status === 404, `got ${badRemoteName.status}`);

const badFull = await call('GET', '/api/github-studio/repo?full=not-a-repo');
check('malformed owner/name is refused 400', badFull.status === 400, `got ${badFull.status}`);

const badReview = await call('POST', '/api/github-studio/review', { body: { full: 'a/b', number: 1, event: 'NOPE' } });
check('unknown review event is refused 400', badReview.status === 400, `got ${badReview.status}`);

const push = await call('POST', '/api/github-studio/git/push', { body: { repo } });
check('push without a remote fails with 409 and a message', push.status === 409 && typeof push.json?.error === 'string', `got ${push.status}`);

const badRepo = await call('GET', '/api/github-studio/git/status?repo=' + encodeURIComponent(join(sandbox, 'does-not-exist')));
check('missing repo directory is 404', badRepo.status === 404, `got ${badRepo.status}`);

// ---- escaping the configured roots --------------------------------------
const escape = await call('POST', '/api/github-studio/clone', { body: { full: 'octocat/Hello-World', dir: join(sandbox, 'outside') } });
check('clone outside the configured roots is refused 403', escape.status === 403, `got ${escape.status}`);

// ---- folder chooser ------------------------------------------------------
const listed = await call('GET', `/api/github-studio/fs/list?dir=${encodeURIComponent(repoRoot)}`);
check('fs/list answers 200', listed.status === 200, listed.raw.slice(0, 160));
check('fs/list offers the parent directory', listed.json?.parent === sandbox, String(listed.json?.parent));
check('fs/list lists the demo folder', JSON.stringify(listed.json?.entries ?? []).includes('"demo"'), JSON.stringify(listed.json?.entries));
check('fs/list hides dot-folders', (listed.json?.entries ?? []).some((entry) => entry.name.startsWith('.')) === false);

const missingListing = await call('GET', `/api/github-studio/fs/list?dir=${encodeURIComponent(join(sandbox, 'nope'))}`);
check('fs/list on a missing directory answers 404', missingListing.status === 404, `got ${missingListing.status}`);

// ---- publishing a folder as a new repository -----------------------------
const identity = ['-c', 'user.name=Publish Test', '-c', 'user.email=publish@example.invalid'];
const plain = join(repoRoot, 'plain-new');
mkdirSync(plain, { recursive: true });
writeFileSync(join(plain, 'main.py'), 'print("hi")\n');
writeFileSync(join(plain, '.gitignore'), 'ignored.txt\n');
writeFileSync(join(plain, 'ignored.txt'), 'never committed\n');

const noDir = await call('POST', '/api/github-studio/publish/preview', { body: {} });
check('preview without a folder is refused 400', noDir.status === 400, `got ${noDir.status}`);

const missingDir = await call('POST', '/api/github-studio/publish/preview', { body: { dir: join(sandbox, 'ghost') } });
check('preview of a missing folder is 404', missingDir.status === 404, `got ${missingDir.status}`);

const noName = await call('POST', '/api/github-studio/publish/preview', { body: { dir: plain, name: 'bad name!' } });
check('preview with an illegal repository name is refused 400', noName.status === 400, `got ${noName.status}`);

const preview = await call('POST', '/api/github-studio/publish/preview', { body: { dir: plain } });
check('preview of a plain folder answers 200', preview.status === 200, preview.raw.slice(0, 240));
check('preview reports the folder is not a repository yet', preview.json?.isGitRepo === false, String(preview.json?.isGitRepo));
check('preview counts the files a first commit would take', preview.json?.folder?.files === 2, String(preview.json?.folder?.files));
check('preview names the repository after the folder', preview.json?.name === 'plain-new', String(preview.json?.name));

const authedPreview = await call('POST', '/api/github-studio/publish/preview', { body: { dir: plain, name: '' } });
check('an empty name falls back to the folder name', authedPreview.json?.name === 'plain-new', String(authedPreview.json?.name));

const publishUnauthenticated = await call('POST', '/api/github-studio/publish/commit', { body: { dir: plain, name: 'plain-new' } });
check('publish without a token is refused 401', publishUnauthenticated.status === 401, `got ${publishUnauthenticated.status}`);

const init = await call('POST', '/api/github-studio/publish/init', { body: { dir: plain, branch: 'main', commitMessage: 'first' } });
check('publish/init creates the local repository', init.status === 200, init.raw.slice(0, 240));
check('publish/init ran git init and the first commit', (init.json?.steps ?? []).length >= 2, JSON.stringify(init.json?.steps));
check('git init created .git in the chosen folder', existsSync(join(plain, '.git')));
check('publish/init committed the first commit', execFileSync('git', ['log', '-1', '--format=%s'], { cwd: plain }).toString().trim() === 'first');

const afterInit = await call('POST', '/api/github-studio/publish/preview', { body: { dir: plain } });
check('preview now reports a repository on main', afterInit.json?.isGitRepo === true && afterInit.json?.branch === 'main', JSON.stringify({ repo: afterInit.json?.isGitRepo, branch: afterInit.json?.branch }));
check('preview shows the commit exists', afterInit.json?.hasCommit === true, String(afterInit.json?.hasCommit));
check('preview reports the ignored file separately', afterInit.json?.counts?.ignored === 1, JSON.stringify(afterInit.json?.counts));
check('the ignored file was not committed', execFileSync('git', ['ls-files'], { cwd: plain }).toString().includes('ignored.txt') === false);

// A folder that sits inside another work tree is still not a repository of its
// own: this machine's home directory can be one, so the check must not depend on
// where the scratch folder lands.
const nested = join(repo, 'nested-folder');
mkdirSync(nested, { recursive: true });
writeFileSync(join(nested, 'note.md'), '# nested\n');
const nestedPreview = await call('POST', '/api/github-studio/publish/preview', { body: { dir: nested, name: 'nested-folder' } });
check('a folder inside another work tree is not treated as its own repository', nestedPreview.json?.isGitRepo === false, String(nestedPreview.json?.isGitRepo));
check('a folder inside another work tree takes its own name', nestedPreview.json?.name === 'nested-folder', String(nestedPreview.json?.name));

const publishJob = await call('POST', '/api/github-studio/publish/job?id=pub-nope');
check('an unknown publish job is 404', publishJob.status === 404, `got ${publishJob.status}`);

const baremaptest = join(repoRoot, 'branch-clash');
mkdirSync(baremaptest, { recursive: true });
const g2 = (args) => execFileSync('git', args, { cwd: baremaptest, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
g2(['init', '-b', 'trunk']);
g2(['config', 'user.email', 'test@example.invalid']);
g2(['config', 'user.name', 'Clash Test']);
writeFileSync(join(baremaptest, 'a.txt'), 'a\n');
g2(['add', '-A']);
g2(['commit', '-m', 'one']);
const clash = await call('POST', '/api/github-studio/publish/init', { body: { dir: baremaptest, branch: 'main' } });
check('publish/init refuses to rename a branch that already has commits', clash.status === 409, `got ${clash.status}`);

const rootPreview = await call('POST', '/api/github-studio/publish/preview', { body: { dir: 'C:\\' } });
check('previewing a drive root is refused 400', rootPreview.status === 400, `got ${rootPreview.status}`);

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} checks passed`);
if (failures > 0) console.log(`FAILURES: ${failures}`);

// Cleanup last (and best-effort): a Windows file handle on the git directory can
// still be closing, and losing the report to that would be worse than a temp dir.
try {
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch {
  console.log(`(scratch directory left behind: ${sandbox})`);
}
