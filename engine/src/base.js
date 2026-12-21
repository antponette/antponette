/* ANTPONETTE engine · base: constants, JSON/HTTP helpers, rate limits, D1 helpers, chain reads.
   All source files in engine/src share one scope (build.py joins them in order, no imports). */

const CHAIN_ID = 4663;
const RPCS = ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org'];
const EXPLORER = 'https://robinhoodchain.blockscout.com';
const ANT = '0xbbb6c29bcc3a1028a2b54310df73f4f7a3bcb373';
const USDG = '0x5fc5360d0400a0fd4f2af552add042d716f1d168';
const WETH = '0x0bd7d308f8e1639fab988df18a8011f41eacad73';
const SITE_URL = 'https://antponette.family';
const SYMBOL = 'ANTPONETTE';
const VERSION = '1.0.0';
const UA = 'Mozilla/5.0 (compatible; AntponetteRadar/1.0; +https://antponette.family/verify)';

const DAY = 86400;
const nowS = () => Math.floor(Date.now() / 1000);
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const POOLID = /^0x[0-9a-fA-F]{40}([0-9a-fA-F]{24})?$/;   // v2/v3 pools are addresses, v4 / Pons pools are 32-byte ids
const lowAddr = (a) => (typeof a === 'string' && ADDR.test(a.trim()) ? a.trim().toLowerCase() : null);
const jp = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
const num = (v) => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(+v) ? null : +v);
const sig = (v, n = 6) => (v == null || !Number.isFinite(v) ? null : Number(Number(v).toPrecision(n)));
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const cleanStr = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩<>]/g, '').trim().slice(0, n) || null : null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class E extends Error {
  constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra || {}; }
}
const CORS = {
  'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, retry-after', 'access-control-max-age': '86400',
};
const BASE_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const J = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'cache-control': 'no-store', ...BASE_HEADERS, ...CORS, ...headers } });
function errorResponse(e) {
  if (e instanceof E) {
    const h = e.extra.retryAfter ? { 'retry-after': String(e.extra.retryAfter) } : {};
    return J({ error: { message: e.message, code: e.code } }, e.status, h);
  }
  const msg = String((e && e.message) || e);
  console.log('server_error', msg.slice(0, 300));
  if (/D1_ERROR|daily (row|read|write)|exceeded/i.test(msg)) return J({ error: { message: 'Storage is busy. Try again in a minute.', code: 'unavailable' } }, 503, { 'retry-after': '60' });
  return J({ error: { message: 'Something broke on our side. Try again.', code: 'server_error' } }, 500);
}
async function readJson(request, max = 64000) {
  const t = await request.text();
  if (t.length > max) throw new E(413, 'too_long', 'The request body is too large.');
  if (!t.trim()) return {};
  try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch (e) {}
  throw new E(400, 'bad_request', 'The body is not valid JSON.');
}

// ---------------- rate limits (per isolate, in memory) ----------------
const buckets = new Map();
function limit(key, n, ms) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + ms }; buckets.set(key, b); }
  if (++b.n > n) throw new E(429, 'rate_limited', 'Too many requests. Wait a moment and try again.', { retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) });
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
}
const clientIp = (request) => request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || 'local';
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256hex(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function ipHash(request) { return (await sha256hex('antponette|' + clientIp(request))).slice(0, 16); }

// ---------------- small per-isolate memo ----------------
const MEMO = new Map(), FLIGHT = new Map();
async function cached(key, ms, fn) {
  const hit = MEMO.get(key), now = Date.now();
  if (hit && now < hit.exp) return hit.v;
  if (FLIGHT.has(key)) return FLIGHT.get(key);
  const p = (async () => {
    try { const v = await fn(); MEMO.set(key, { v, exp: Date.now() + ms }); if (MEMO.size > 400) MEMO.delete(MEMO.keys().next().value); return v; }
    finally { FLIGHT.delete(key); }
  })();
  FLIGHT.set(key, p);
  return p;
}
const forget = (key) => MEMO.delete(key);

// ---------------- D1 helpers ----------------
async function metaGet(env, k) { return env.DB.prepare('SELECT v, t FROM meta WHERE k = ?').bind(k).first(); }
function metaSetStmt(env, k, v, t = nowS()) {
  return env.DB.prepare('INSERT INTO meta (k, v, t) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t').bind(k, v, t);
}
async function metaSet(env, k, v, t = nowS()) { await metaSetStmt(env, k, v, t).run(); }
// atomic lock: true when we got it (expires after ttl seconds)
async function takeLock(env, name, ttl) {
  const now = nowS();
  const r = await env.DB.prepare('INSERT INTO meta (k, v, t) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t WHERE meta.t < ? RETURNING k')
    .bind('lock:' + name, String(now), now, now - ttl).first();
  return !!r;
}
async function dropLock(env, name) { try { await env.DB.prepare('DELETE FROM meta WHERE k = ?').bind('lock:' + name).run(); } catch (e) {} }

// ---------------- config: read from the deployed /config.js (the site's single source), env vars only as fallback ----------------
let CFG_MEMO = { t: 0, v: null };
function parseConfigJs(txt) {
  const str = (k) => { const m = txt.match(new RegExp('\\b' + k + "\\s*:\\s*'([^']*)'")); return m ? m[1] : ''; };
  const block = (txt.match(/\bteam\s*:\s*\[([\s\S]*?)\]/) || ['', ''])[1];
  const team = [...block.matchAll(/address\s*:\s*'(0x[0-9a-fA-F]{40})'\s*,\s*label\s*:\s*'([^']*)'/g)].map((m) => ({ address: m[1].toLowerCase(), label: cleanStr(m[2], 40) || 'Team wallet' }));
  const tm = txt.match(/\bcreatorTaxBps\s*:\s*(\d+)/);
  return { ca: lowAddr(str('contractAddress')), vault: lowAddr(str('vault')), team, launchAt: cleanStr(str('launchAt'), 40),
    taxBps: tm ? +tm[1] : null, feesRecipient: cleanStr(str('feesRecipient'), 20) || null, quote: cleanStr(str('quote'), 12) || null };
}
function cfgFromEnv(env) {
  const team = [];
  for (const part of String(env.TEAM_WALLETS || '').split(',')) {
    const [a, ...l] = part.split(':');
    const ad = lowAddr(a || '');
    if (ad) team.push({ address: ad, label: cleanStr(l.join(':'), 40) || 'Team wallet' });
  }
  return { ca: lowAddr(env.TOKEN_CA || ''), vault: lowAddr(env.VAULT || ''), team, launchAt: cleanStr(env.LAUNCH_AT || '', 40), taxBps: null, feesRecipient: null, quote: null };
}
async function cfg(env) {
  if (CFG_MEMO.v && Date.now() - CFG_MEMO.t < 15000) return CFG_MEMO.v;
  let v = null;
  try {
    const r = await env.ASSETS.fetch(new Request('https://assets.invalid/config.js'));
    if (r.ok) { const txt = await r.text(); if (txt.includes('window.ANTPONETTE')) v = parseConfigJs(txt); }
  } catch (e) {}
  const e = cfgFromEnv(env);
  v = v ? { ca: v.ca || e.ca, vault: v.vault || e.vault, team: v.team.length ? v.team : e.team, launchAt: v.launchAt || e.launchAt,
    taxBps: v.taxBps ?? e.taxBps, feesRecipient: v.feesRecipient || e.feesRecipient, quote: v.quote || e.quote } : e;
  CFG_MEMO = { t: Date.now(), v };
  return v;
}

// ---------------- chain (JSON-RPC, publicnode first) ----------------
async function rpc(calls, ms = 7000) {
  // calls: [{method, params}] → results (null on error). One batch, RPCs raced in order with a short stagger.
  const body = JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i + 1, method: c.method, params: c.params })));
  let last = null;
  for (const url of RPCS) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body, signal: ctl.signal });
      if (!r.ok) { last = 'http ' + r.status; continue; }
      const j = await r.json();
      const arr = Array.isArray(j) ? j : [j];
      const out = calls.map(() => null);
      for (const x of arr) if (x && x.id && !x.error) out[x.id - 1] = x.result;
      if (out.some((v) => v != null) || !calls.length) return out;
      last = 'empty';
    } catch (e) { last = String(e && e.message || e); } finally { clearTimeout(t); }
  }
  console.log('rpc failed', last);
  return calls.map(() => null);
}
const pad32 = (a) => a.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const balCall = (token, who) => ({ method: 'eth_call', params: [{ to: token, data: '0x70a08231' + pad32(who) }, 'latest'] });
const hexBig = (h) => { try { return h && h !== '0x' ? BigInt(h) : null; } catch (e) { return null; } };
const units = (big, dec = 18) => (big == null ? null : Number(big) / 10 ** dec);
function decodeString(h) {
  try {
    if (!h || h === '0x') return null;
    const b = h.replace(/^0x/, '');
    if (b.length === 64) { // bytes32
      let s = ''; for (let i = 0; i < 64; i += 2) { const c = parseInt(b.slice(i, i + 2), 16); if (c) s += String.fromCharCode(c); } return s;
    }
    const len = parseInt(b.slice(64, 128), 16);
    const raw = b.slice(128, 128 + len * 2);
    return new TextDecoder().decode(new Uint8Array(raw.match(/.{2}/g).map((x) => parseInt(x, 16))));
  } catch (e) { return null; }
}
