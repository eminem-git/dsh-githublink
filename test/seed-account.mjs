/**
 * Restore the account into the installed plugin's own sidecar.
 *
 * The token is read from this machine's recovery snapshot of the *previous*
 * github-studio install and written through the plugin's real `POST /login`
 * route, so the stored document has exactly the shape the host reads back.
 * The token is never printed.
 */
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync, statSync } from 'node:fs';

const PLUGIN = 'C:/Users/24155/.dsh/profiles/desktop/node_modules/dsh-github-studio/lib/index.js';
const RECOVERY = 'C:/Users/24155/.dsh/recovery/factory-reset-1791344548045-44387387-666b-4d74-bbe8-0fddd388bda2/github-studio.json';
const STATE = 'C:/Users/24155/.dsh/github-studio.json';

const plugin = await import(`file:///${PLUGIN}`);
let handler = null;
plugin.apply({
  logger: { info: () => {}, warn: () => {} },
  get: () => undefined,
  effect: (fn) => fn() ?? (() => {}),
  webServer: { register: (route) => ((handler = route.handler), () => {}) },
});

function call(method, path, body) {
  const req = new EventEmitter();
  req.method = method;
  req.url = path;
  req.socket = { remoteAddress: '127.0.0.1' };
  const res = { statusCode: 0, setHeader() {}, chunks: [], end(t) { this.chunks.push(t ?? ''); } };
  const done = handler(req, res);
  setImmediate(() => {
    if (method === 'POST') req.emit('data', Buffer.from(JSON.stringify(body ?? {})));
    req.emit('end');
  });
  return done.then(() => ({ status: res.statusCode, json: (() => { try { return JSON.parse(res.chunks.join('')); } catch { return null; } })() }));
}

if (!existsSync(STATE)) {
  const token = JSON.parse(readFileSync(RECOVERY, 'utf8')).token;
  const login = await call('POST', '/api/github-studio/login', { token });
  console.log(`POST /login -> ${login.status} account=${login.json?.account?.login ?? '(none)'} scopes=${login.json?.account?.scopes ?? '(none)'}`);
} else {
  console.log('sidecar already exists; leaving it alone');
}

const status = await call('GET', '/api/github-studio/status');
console.log(`GET /status -> ${status.status} authenticated=${status.json?.authenticated} account=${status.json?.account?.login ?? '(none)'}`);
console.log(`sidecar=${STATE} exists=${existsSync(STATE)} bytes=${existsSync(STATE) ? statSync(STATE).size : 0}`);
console.log(`status payload leaks the stored token: ${JSON.stringify(status.json).includes(JSON.parse(readFileSync(STATE, 'utf8')).token)}`);
