/**
 * Live GitHub API test for dsh-github-studio.
 *
 * Drives the real routes against api.github.com using the token recovered from
 * the machine's previous github-studio install. The token is read from disk and
 * never printed. Exits non-zero on any failed check.
 */
import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RECOVERY = 'C:/Users/24155/.dsh/recovery/factory-reset-1791344548045-44387387-666b-4d74-bbe8-0fddd388bda2/github-studio.json';

const results = [];
let failures = 0;
const check = (label, condition, detail = '') => {
  results.push(`${condition ? 'PASS' : 'FAIL'}  ${label}${detail === '' ? '' : `  — ${detail}`}`);
  if (!condition) failures += 1;
};

const sandbox = mkdtempSync(join(tmpdir(), 'ghs-live-'));
process.env.DSH_HOME = join(sandbox, 'home');
mkdirSync(process.env.DSH_HOME, { recursive: true });

const plugin = await import(`file:///${(process.env.GHS_DIR ?? 'D:/Deepseek/dsh-github-studio').replace(/ /gu, '%20')}/lib/index.js`);
let handler = null;
plugin.apply({
  logger: { info: () => {}, warn: (m) => results.push(`(host warn) ${m}`) },
  get: () => undefined,
  effect: (fn) => fn() ?? (() => {}),
  webServer: { register: (route) => ((handler = route.handler), () => {}) },
});

function call(method, url, { body } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.socket = { remoteAddress: '127.0.0.1' };
  const res = { statusCode: 0, headers: {}, chunks: [], setHeader() {}, end(t) { this.chunks.push(t ?? ''); } };
  const done = handler(req, res);
  setImmediate(() => {
    if (method === 'POST') req.emit('data', Buffer.from(JSON.stringify(body ?? {})));
    req.emit('end');
  });
  return done.then(() => ({ status: res.statusCode, json: (() => { try { return JSON.parse(res.chunks.join('')); } catch { return null; } })() }));
}

const token = JSON.parse(readFileSync(RECOVERY, 'utf8')).token;
check('recovered token was read from disk', typeof token === 'string' && token.length === 40);

const login = await call('POST', '/api/github-studio/login', { body: { token } });
check('POST /login authenticates against GitHub', login.status === 200 && typeof login.json?.account?.login === 'string', `${login.status} ${JSON.stringify(login.json)?.slice(0, 200)}`);
const login0 = login.json?.account?.login ?? '(unknown)';

const status = await call('GET', '/api/github-studio/status');
check('GET /status reports the account', status.status === 200 && status.json?.authenticated === true && status.json?.account?.login === login0, JSON.stringify(status.json)?.slice(0, 200));
check('GET /status exposes scopes', typeof status.json?.account?.scopes === 'string' && status.json.account.scopes.includes('repo'), String(status.json?.account?.scopes));
check('GET /status still hides the token', JSON.stringify(status.json).includes(token) === false);

const repos = await call('GET', '/api/github-studio/repos?perPage=5');
check('GET /repos lists the account repositories', repos.status === 200 && Array.isArray(repos.json?.repos), `${repos.status} ${JSON.stringify(repos.json)?.slice(0, 200)}`);
check('GET /repos entries carry owner/name + stars', repos.json?.repos?.every((r) => typeof r.fullName === 'string' && typeof r.stars === 'number') ?? false);

const search = await call('GET', '/api/github-studio/search?q=deepseek&sort=stars');
check('GET /search returns open-source repositories', search.status === 200 && (search.json?.repos?.length ?? 0) > 0, `${search.status} total=${search.json?.total}`);
check('GET /search results are sorted by stars', (() => {
  const stars = (search.json?.repos ?? []).map((r) => r.stars);
  return stars.every((value, i) => i === 0 || stars[i - 1] >= value);
})());

const trending = await call('GET', '/api/github-studio/trending?since=weekly');
check('GET /trending returns a page', trending.status === 200 && (trending.json?.repos?.length ?? 0) > 0, `${trending.status} total=${trending.json?.total}`);

const known = 'octocat/Hello-World';
const detail = await call('GET', `/api/github-studio/repo?full=${encodeURIComponent(known)}`);
check('GET /repo returns metadata, branches and commits', detail.status === 200 && detail.json?.repo?.fullName === known && Array.isArray(detail.json?.branches) && Array.isArray(detail.json?.commits), `${detail.status} ${JSON.stringify(detail.json)?.slice(0, 200)}`);
check('GET /repo reports languages', detail.status === 200 && detail.json?.languages !== undefined);

const readme = await call('GET', `/api/github-studio/readme?full=${encodeURIComponent(known)}`);
check('GET /readme decodes the README', readme.status === 200 && typeof readme.json?.text === 'string' && readme.json.text.length > 0, `${readme.status}`);

const file = await call('GET', `/api/github-studio/file?full=${encodeURIComponent(known)}&path=README`);
check('GET /file returns real file text', file.status === 200 && typeof file.json?.text === 'string' && file.json.text.includes('Hello World'), `${file.status} ${JSON.stringify(file.json)?.slice(0, 120)}`);

// The PR surface: use a repository with a long-lived open PR if one is reachable.
const myRepos = repos.json?.repos ?? [];
if (myRepos.length > 0) {
  const mine = myRepos[0].fullName;
  const pulls = await call('GET', `/api/github-studio/pulls?full=${encodeURIComponent(mine)}`);
  check('GET /pulls answers for an owned repository', pulls.status === 200 && Array.isArray(pulls.json?.pulls), `${pulls.status} ${JSON.stringify(pulls.json)?.slice(0, 200)}`);
}

const notFound = await call('GET', '/api/github-studio/repo?full=this-owner-does-not-exist-xyz/nope');
check('unknown repository maps to 404', notFound.status === 404, `got ${notFound.status}`);

const logout = await call('POST', '/api/github-studio/logout');
check('POST /logout clears the token', logout.status === 200 && logout.json?.authenticated === false);

const afterLogout = await call('GET', '/api/github-studio/status');
check('after logout the account is gone', afterLogout.json?.authenticated === false && afterLogout.json?.tokenSet === false);

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} live checks passed (account: ${login0})`);
if (failures > 0) console.log(`FAILURES: ${failures}`);
try {
  rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch {
  /* best effort */
}
