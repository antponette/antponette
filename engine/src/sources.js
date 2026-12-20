/* ANTPONETTE engine · data sources: GeckoTerminal (scarce: shared Cloudflare egress IPs get 429 most of the time, so every call is
   opportunistic with a D1 backoff), DexScreener (reliable from Workers, 30 pairs per call), Pons (ponsfamily.com public API).
   Every function returns normalised data or null; nothing here throws to the caller. */

const GT = 'https://api.geckoterminal.com/api/v2/networks/robinhood';
const DS = 'https://api.dexscreener.com';
const PONS_API = 'https://ponsfamily.com/api/launches';

async function getJson(url, ms = 8000, accept = 'application/json') {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { accept, 'user-agent': UA }, signal: ctl.signal, cf: { cacheTtl: 0 } });
    if (r.status === 429) return { _status: 429 };
    if (!r.ok) return { _status: r.status };
    return await r.json();
  } catch (e) { return { _status: 0, _err: String(e && e.message || e).slice(0, 80) }; } finally { clearTimeout(t); }
}

// ---------------- GeckoTerminal (budgeted) ----------------
// One shared backoff in D1 (meta gt:backoff = unix time until which we do not call). A 429 backs off 60 s.
const GT_STATE = { until: 0, calls: 0, ok: 0, rl: 0 };
async function gtReady(env) {
  if (Date.now() / 1000 < GT_STATE.until) return false;
  try { const r = await metaGet(env, 'gt:backoff'); if (r && +r.v > nowS()) { GT_STATE.until = +r.v; return false; } } catch (e) {}
  return true;
}
async function gtGet(env, path) {
  GT_STATE.calls++;
  const j = await getJson(GT + path, 8000, 'application/json;version=20230302');
  if (j && j._status === 429) {
    GT_STATE.rl++; GT_STATE.until = nowS() + 60;
    try { await metaSet(env, 'gt:backoff', String(GT_STATE.until)); } catch (e) {}
    return null;
  }
  if (!j || j._status) return null;
  GT_STATE.ok++;
  try { await metaSet(env, 'gt:last_ok', String(nowS())); } catch (e) {}
  return j;
}
const gtAddr = (rel) => { const id = rel && rel.data && rel.data.id; return id ? String(id).split('_').pop().toLowerCase() : null; };

// normalised pool stat from a GeckoTerminal pool object (pools/multi or token pools). For token-pools answers the fdv / change are the
// REQUESTED token's (ANT), so callers pass fromMulti=false and we keep only identity + volume + liquidity + txns from those.
function gtPool(p, fromMulti) {
  const a = p.attributes || {}, rel = p.relationships || {};
  const base = gtAddr(rel.base_token), quote = gtAddr(rel.quote_token);
  const tx = (a.transactions || {}).h24 || {}, v = a.volume_usd || {}, c = a.price_change_percentage || {};
  const memeIsBase = base !== ANT;
  const out = {
    pool: String(a.address || '').toLowerCase(), dex: gtAddr(rel.dex) || (rel.dex && rel.dex.data && rel.dex.data.id) || null,
    base, quote, token: memeIsBase ? base : quote, name: cleanStr(a.name, 60),
    liq: num(a.reserve_in_usd), vol24: num(v.h24), vol6: num(v.h6), vol1: num(v.h1),
    buys24: num(tx.buys), sells24: num(tx.sells), buyers24: num(tx.buyers), sellers24: num(tx.sellers),
    created: a.pool_created_at ? Math.floor(Date.parse(a.pool_created_at) / 1000) : null, src: 'gt', t: nowS(),
  };
  if (fromMulti && memeIsBase) {
    out.price = num(a.base_token_price_usd); out.fdv = num(a.fdv_usd); out.mcap = num(a.market_cap_usd);
    out.chg1 = num(c.h1); out.chg6 = num(c.h6); out.chg24 = num(c.h24);
  }
  // pool's dex id is "robinhood_xxx"? GeckoTerminal dex ids are plain (long-xyz, pons-v2, uniswap-v4-robinhood)
  if (out.dex && out.dex.includes('_')) out.dex = out.dex.split('_').pop();
  return out;
}
async function gtTokenPools(env, page) {
  const j = await gtGet(env, `/tokens/${ANT}/pools?page=${page}`);
  return j && Array.isArray(j.data) ? j.data.map((p) => gtPool(p, false)) : null;
}
async function gtNewPools(env) {
  const j = await gtGet(env, `/new_pools?page=1`);
  if (!j || !Array.isArray(j.data)) return null;
  return j.data.map((p) => gtPool(p, true)).filter((x) => x.base === ANT || x.quote === ANT);
}
async function gtPoolsMulti(env, ids) {
  if (!ids.length) return [];
  const j = await gtGet(env, `/pools/multi/${ids.slice(0, 30).join(',')}`);
  return j && Array.isArray(j.data) ? j.data.map((p) => gtPool(p, true)) : null;
}
async function gtTokenInfo(env, token) {
  const j = await gtGet(env, `/tokens/${token}/info`);
  const a = j && j.data && j.data.attributes;
  if (!a) return null;
  const h = a.holders || {}, d = h.distribution_percentage || {};
  return { token, holders: num(h.count), top10: num(d.top_10), t: nowS(), src: 'gt',
    image: typeof a.image_url === 'string' && /^https:\/\//.test(a.image_url) ? a.image_url.slice(0, 300) : null,
    twitter: cleanStr(a.twitter_handle, 40), site: Array.isArray(a.websites) && typeof a.websites[0] === 'string' && /^https?:\/\//.test(a.websites[0]) ? a.websites[0].slice(0, 120) : null };
}
async function gtAnt(env) {
  const j = await gtGet(env, `/tokens/${ANT}`);
  const a = j && j.data && j.data.attributes;
  if (!a) return null;
  return { price: num(a.price_usd), vol24: num((a.volume_usd || {}).h24), fdv: num(a.fdv_usd), liq: num(a.total_reserve_in_usd), t: nowS(), src: 'gt' };
}

// ---------------- DexScreener ----------------
function dsPair(p) {
  const b = String((p.baseToken || {}).address || '').toLowerCase(), q = String((p.quoteToken || {}).address || '').toLowerCase();
  const memeIsBase = b !== ANT;
  const tx = (p.txns || {}).h24 || {}, v = p.volume || {}, c = p.priceChange || {};
  const out = {
    pool: String(p.pairAddress || '').toLowerCase(), dex: cleanStr(p.dexId, 40), base: b, quote: q, token: memeIsBase ? b : q,
    name: cleanStr(((p.baseToken || {}).symbol || '?') + ' / ' + ((p.quoteToken || {}).symbol || '?'), 60),
    symbol: cleanStr(memeIsBase ? (p.baseToken || {}).symbol : (p.quoteToken || {}).symbol, 24),
    tname: cleanStr(memeIsBase ? (p.baseToken || {}).name : (p.quoteToken || {}).name, 60),
    liq: num((p.liquidity || {}).usd), vol24: num(v.h24), vol6: num(v.h6), vol1: num(v.h1),
    buys24: num(tx.buys), sells24: num(tx.sells),
    created: p.pairCreatedAt ? Math.floor(p.pairCreatedAt / 1000) : null, src: 'ds', t: nowS(),
    image: p.info && typeof p.info.imageUrl === 'string' && /^https:\/\//.test(p.info.imageUrl) ? p.info.imageUrl.slice(0, 300) : null,
  };
  if (memeIsBase) { out.price = num(p.priceUsd); out.fdv = num(p.fdv); out.mcap = num(p.marketCap); out.chg1 = num(c.h1); out.chg6 = num(c.h6); out.chg24 = num(c.h24); }
  else { out.antPrice = num(p.priceUsd); out.antChg24 = num(c.h24); }
  return out;
}
async function dsAntPairs() {
  const j = await getJson(`${DS}/token-pairs/v1/robinhood/${ANT}`);
  return Array.isArray(j) ? j.map(dsPair) : null;
}
async function dsPairs(ids) {
  if (!ids.length) return [];
  const j = await getJson(`${DS}/latest/dex/pairs/robinhood/${ids.slice(0, 30).join(',')}`);
  return j && Array.isArray(j.pairs) ? j.pairs.map(dsPair) : (j && j.pairs === null ? [] : null);
}

// ---------------- Pons ----------------
async function ponsLaunch(addr) {
  const j = await getJson(`${PONS_API}/${addr}`);
  if (!j || j._status || !j.address) return null;
  const f = j.fees || {}, q = j.quote || {};
  return {
    token: String(j.address).toLowerCase(), name: cleanStr(j.name, 60), symbol: cleanStr(j.symbol, 24), stage: cleanStr(j.stage, 20),
    quote: cleanStr(q.symbol, 12), quoteAddr: lowAddr(q.address || ''), creatorTaxBps: num(j.creatorTaxBps),
    progress: num(j.progress), priceUsd: num(j.priceUsd), mcap: num(j.marketCapUsd), volLifetime: num(j.volumeUsd), trades: num(j.tradeCount),
    created: num(j.createdAt), lastTrade: num(j.lastTradeAt), supply: num(j.totalSupply), deployer: lowAddr(j.deployer || ''),
    fees: { recipient: cleanStr(f.recipient, 20), creatorRecipient: lowAddr(f.creatorRecipient || ''), distributor: lowAddr(f.distributor || ''),
      payouts: num(f.payouts), distributedQuote: num(f.distributedQuote), distributedTokens: num(f.distributedTokens), lastPayoutAt: num(f.lastPayoutAt) },
    pool: typeof j.poolId === 'string' ? j.poolId.toLowerCase() : null, curve: lowAddr(j.curve || ''), quoteUsd: num(j.quoteUsd),
    socials: { x: cleanStr((j.socials || {}).twitter, 120), telegram: cleanStr((j.socials || {}).telegram, 120), website: cleanStr((j.socials || {}).website, 120) },
    t: nowS(),
  };
}
async function ponsPayouts(addr) {
  const j = await getJson(`${PONS_API}/${addr}?view=payouts`);
  if (!Array.isArray(j)) return null;
  return j.slice(0, 50).map((x) => ({ to: cleanStr(x.to, 20), ant: num(x.quoteAmount), usd: num(x.quoteUsd), at: num(x.timestamp),
    tx: typeof x.txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(x.txHash) ? x.txHash.toLowerCase() : null }));
}
async function ponsCandles(addr, interval = '1h') {
  const j = await getJson(`${PONS_API}/${addr}?view=candles&interval=${interval}`);
  return Array.isArray(j) ? j : null;
}
