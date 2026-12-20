/* Antponette · read-only chain access from the browser: JSON-RPC with fallbacks (publicnode first), Multicall3 aggregate3. */
import { cfg } from './core.js';

export const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const SEL = { balanceOf: '70a08231', totalSupply: '18160ddd', decimals: '313ce567', getEthBalance: '4d2301cc', aggregate3: '82ad56cb' };
const pad = (h) => h.padStart(64, '0');
const word = (n) => pad(BigInt(n).toString(16));
const addrWord = (a) => pad(a.toLowerCase().replace(/^0x/, ''));

let good = 0; // index of the RPC that answered last
export async function rpc(method, params, timeout = 9000) {
  const list = (cfg().rpc && cfg().rpc.length ? cfg().rpc : ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org']);
  let err;
  for (let k = 0; k < list.length; k++) {
    const i = (good + k) % list.length, ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(list[i], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: ctl.signal });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || 'RPC error');
      good = i; return j.result;
    } catch (e) { err = e; } finally { clearTimeout(t); }
  }
  throw err || new Error('No RPC answered');
}

export const call = {
  balanceOf: (token, who) => ({ target: token, data: '0x' + SEL.balanceOf + addrWord(who) }),
  totalSupply: (token) => ({ target: token, data: '0x' + SEL.totalSupply }),
  decimals: (token) => ({ target: token, data: '0x' + SEL.decimals }),
  ethBalance: (who) => ({ target: MULTICALL, data: '0x' + SEL.getEthBalance + addrWord(who) }),
};

// aggregate3((address target, bool allowFailure, bytes callData)[]) → [{ ok, data }]
function encode(calls) {
  const n = calls.length, parts = [], heads = [];
  let off = n * 32;
  for (const c of calls) {
    const d = c.data.replace(/^0x/, ''), len = d.length / 2, padded = d.padEnd(Math.ceil(len / 32) * 64, '0');
    const t = addrWord(c.target) + word(1) + word(96) + word(len) + padded;
    heads.push(word(off)); parts.push(t); off += t.length / 2;
  }
  return '0x' + SEL.aggregate3 + word(32) + word(n) + heads.join('') + parts.join('');
}
function decode(hex) {
  const h = hex.replace(/^0x/, ''), at = (b) => parseInt(h.slice(b * 2, b * 2 + 64), 16);
  const base = at(0), n = at(base), start = base + 32, out = [];
  for (let i = 0; i < n; i++) {
    const t = start + at(start + i * 32), ok = at(t) === 1, bo = t + at(t + 32), len = at(bo);
    out.push({ ok, data: '0x' + h.slice((bo + 32) * 2, (bo + 32 + len) * 2) });
  }
  return out;
}
export async function multicall(calls, chunk = 120) {
  const out = [];
  for (let i = 0; i < calls.length; i += chunk) {
    const part = calls.slice(i, i + chunk);
    const res = await rpc('eth_call', [{ to: MULTICALL, data: encode(part) }, 'latest'], 15000);
    out.push(...decode(res));
  }
  return out;
}
export const big = (r) => (r && r.ok && r.data && r.data.length >= 66 ? BigInt(r.data.slice(0, 66)) : null);
export function units(v, dec = 18) {
  if (v == null) return null;
  const d = 10n ** BigInt(dec), whole = v / d, frac = v % d;
  return Number(whole) + Number(frac) / Number(d);
}
