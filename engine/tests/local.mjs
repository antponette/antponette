// Local preview + engine harness: serves the built site (../../dist) with Cloudflare-Pages-style clean URLs and runs the real
// engine (../dist/_worker.js) for /api/* and /mcp against a local SQLite file standing in for D1 (node:sqlite).
// usage: node tests/local.mjs [port=8790] [db=/path/to/local.sqlite] [env.TOKEN_CA=0x…] [env.VAULT=0x…] [env.TEAM_WALLETS=0x…:Dev]
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.dirname(HERE), SITE = path.dirname(ENGINE), DIST = path.join(SITE, 'dist');
const A = Object.fromEntries(process.argv.slice(2).filter((x) => x.includes('=')).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
const PORT = +(A.port || 8790);
const dbFile = A.db || path.join(process.env.TMPDIR || '/tmp', 'antponette-local.sqlite');
const sql = new DatabaseSync(dbFile);
const schema = readFileSync(path.join(ENGINE, 'schema.sql'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
for (const s of schema.split(';').map((x) => x.trim()).filter(Boolean)) sql.exec(s);

class Stmt {
  constructor(q, args = []) { this.q = q; this.args = args; }
  bind(...a) { return new Stmt(this.q, a.map((v) => (v === undefined ? null : v))); }
  _p() { return sql.prepare(this.q); }
  async first(col) { const r = this._p().get(...this.args); return r ? (col ? r[col] : { ...r }) : null; }
  async all() { return { results: this._p().all(...this.args).map((r) => ({ ...r })), success: true, meta: {} }; }
  async run() {
    if (/\breturning\b/i.test(this.q)) { const rows = this._p().all(...this.args); return { results: rows, success: true, meta: { changes: rows.length } }; }
    const r = this._p().run(...this.args); return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async _batchOne() { return /^\s*(select|with)\b/i.test(this.q) || /\breturning\b/i.test(this.q) ? this.all() : this.run(); }
}
const DB = {
  prepare: (q) => new Stmt(q),
  batch: async (list) => { sql.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s._batchOne()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } },
};
const assetsFetch = async (req) => {   // like env.ASSETS: by path only (the worker reads /config.js through it)
  const u = new URL(typeof req === 'string' ? req : req.url), f = path.join(DIST, decodeURIComponent(u.pathname));
  return f.startsWith(DIST) && existsSync(f) && statSync(f).isFile() ? new Response(readFileSync(f)) : new Response('not found', { status: 404 });
};
const env = { DB, ASSETS: { fetch: assetsFetch } };
for (const [k, v] of Object.entries(A)) if (k.startsWith('env.')) env[k.slice(4)] = v;

const wfile = path.join(ENGINE, 'dist', '_worker.js');
const worker = (await import(pathToFileURL(wfile).href + '?t=' + Date.now())).default;

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', json: 'application/json',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', xml: 'application/xml', ico: 'image/x-icon', webmanifest: 'application/manifest+json' };
function csp() {
  try { const l = readFileSync(path.join(DIST, '_headers'), 'utf8').split('\n').find((x) => x.trim().startsWith('Content-Security-Policy:')); return l ? l.split(':').slice(1).join(':').trim().replace(/;\s*upgrade-insecure-requests/, '') : ''; } catch (e) { return ''; }
}
function staticFile(p) {
  let f = path.join(DIST, decodeURIComponent(p));
  if (!f.startsWith(DIST)) return null;
  if (p === '/' || p === '') f = path.join(DIST, 'index.html');
  else if (existsSync(f + '.html') && (!existsSync(f) || statSync(f).isDirectory())) f = f + '.html';   // like Pages: /docs → docs.html
  else if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  return existsSync(f) && statSync(f).isFile() ? f : null;
}
const ctxFor = () => { const pend = []; return { ctx: { waitUntil: (p) => pend.push(Promise.resolve(p).catch((e) => console.error('waitUntil', e))), passThroughOnException() {} }, pend }; };

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
  try {
    if (u.pathname.startsWith('/api/') || u.pathname === '/mcp') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const r = new Request(u.href, { method: req.method, headers: { ...req.headers, 'cf-connecting-ip': req.socket.remoteAddress || '127.0.0.1' }, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const { ctx } = ctxFor();
      const out = await worker.fetch(r, env, ctx);
      const h = Object.fromEntries(out.headers); res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    const f = staticFile(u.pathname);
    if (!f) { const nf = path.join(DIST, '404.html'); res.writeHead(404, { 'content-type': TYPES.html }); res.end(existsSync(nf) ? readFileSync(nf) : '404'); return; }
    const ext = path.extname(f).slice(1);
    const h = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (ext === 'html') { const c = csp(); if (c) h['content-security-policy'] = c; }
    res.writeHead(200, h); res.end(readFileSync(f));
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
}).listen(PORT, '127.0.0.1', () => console.log(`antponette local: http://127.0.0.1:${PORT}  (db ${dbFile})`));
