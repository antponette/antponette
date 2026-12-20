/* ANTPONETTE engine · ANT Radar: a registry of every pool that pairs a token with ANT (D1 table pools), fresh stats per pool from
   DexScreener / GeckoTerminal / Pons (table stats), holder counts (table holders), Pons launch data (table pons), and one assembled
   snapshot (meta radar:snap) that /api/radar, the MCP tools and the home page read. A refresh runs at most once a minute (D1 lock),
   started by whoever reads a snapshot older than 75 s (ctx.waitUntil), so the board stays fresh while anyone is looking.
   Health read v1 (documented on /radar): Dead → Rug watch → Hot → Quiet → Thin → Steady, first rule that matches wins. */

const NON_MEME = new Set([USDG, WETH, '0x0000000000000000000000000000000000000000']);
const SNAP_MAX_AGE = 75, STATS_FRESH = 1800, HOLDERS_TTL = 12 * 3600, PONS_TTL = 600, REG_CAP = 900;
const HEALTH_LABELS = ['Hot', 'Steady', 'Thin', 'Quiet', 'Rug watch', 'Dead'];

// ---------------- health read v1 ----------------
// Inputs: age (h), liquidity (USD), 24 h volume (USD), 24 h and 6 h price change (%), 24 h buys/sells, top-10 holder share (%).
const H = { deadVol: 50, deadAge: 48, deadLiq: 500, rug24: -60, rug6: -40, dumpSells: 2, dumpMin: 30, dump24: -25,
  hotVol: 25000, hot24: 15, turnVol: 50000, turn: 1.5, quietVol: 1000, thinLiq: 10000, thinTop10: 50 };
function healthRead(r, now = nowS()) {
  const age = r.created ? (now - r.created) / 3600 : null, liq = r.liq, vol = r.vol24, c24 = r.chg24, c6 = r.chg6, b = r.buys24, s = r.sells24;
  const why = [];
  const f$ = (v) => '$' + (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : Math.round(v));
  if (vol == null && liq == null) return { label: 'Waiting', reasons: ['no fresh market data yet'] };
  if ((vol != null && vol < H.deadVol && age != null && age >= H.deadAge) || (liq != null && liq < H.deadLiq)) {
    if (liq != null && liq < H.deadLiq) why.push('liquidity ' + f$(liq) + ' (< $500)');
    if (vol != null && vol < H.deadVol && age != null && age >= H.deadAge) why.push('24h volume ' + f$(vol) + ' after ' + Math.round(age / 24) + ' days');
    return { label: 'Dead', reasons: why };
  }
  if (c24 != null && c24 <= H.rug24) why.push('price ' + c24.toFixed(1) + '% in 24h');
  if (c6 != null && c6 <= H.rug6) why.push('price ' + c6.toFixed(1) + '% in 6h');
  if (b != null && s != null && s >= H.dumpMin && s >= H.dumpSells * Math.max(1, b) && c24 != null && c24 <= H.dump24) why.push(s + ' sells vs ' + b + ' buys with ' + c24.toFixed(1) + '%');
  if (why.length) return { label: 'Rug watch', reasons: why };
  const hotA = vol != null && vol >= H.hotVol && c24 != null && c24 >= H.hot24 && (b == null || s == null || b >= s);
  const hotB = vol != null && liq && vol >= H.turnVol && vol / liq >= H.turn && c24 != null && c24 > 0;
  if (hotA || hotB) {
    if (hotA) why.push('24h volume ' + f$(vol) + ' with +' + c24.toFixed(1) + '%');
    if (hotB) why.push('volume ' + (vol / liq).toFixed(1) + '× its liquidity');
    if (b != null && s != null) why.push(b + ' buys / ' + s + ' sells');
    return { label: 'Hot', reasons: why };
  }
  if (vol != null && vol < H.quietVol) return { label: 'Quiet', reasons: ['24h volume ' + f$(vol) + ' (< $1K)'] };
  if ((liq != null && liq < H.thinLiq) || (r.top10 != null && r.top10 >= H.thinTop10)) {
    if (liq != null && liq < H.thinLiq) why.push('liquidity ' + f$(liq) + ' (< $10K)');
    if (r.top10 != null && r.top10 >= H.thinTop10) why.push('top 10 wallets hold ' + r.top10.toFixed(1) + '%');
    return { label: 'Thin', reasons: why };
  }
  why.push('liquidity ' + f$(liq || 0) + ', 24h volume ' + f$(vol || 0));
  if (c24 != null) why.push((c24 >= 0 ? '+' : '') + c24.toFixed(1) + '% in 24h');
  return { label: 'Steady', reasons: why };
}

// ---------------- registry ----------------
const STOCK_RX = /robinhood token|tokeni[sz]ed stock|\(robinhood\)/i;
function kindOf(p) {
  if (!p.token || p.token === ANT) return 'reject';
  if (p.base !== ANT && p.quote !== ANT) return 'reject';
  if (NON_MEME.has(p.token)) return 'leg';
  if (p.tname && STOCK_RX.test(p.tname)) return 'leg';      // Robinhood stock tokens (NVDA, SPCX …) paired with ANT are legs, not memes
  if (p.base === ANT) return 'leg';                    // ANT / NVDA, ANT / USDG …: ANT is the base only in stock / stable legs
  if (p.symbol && /^ant$/i.test(p.symbol)) return 'reject'; // lookalike "ANT" tokens
  return 'meme';
}
const symFromName = (n, token, base) => {
  if (!n) return null;
  const parts = n.split('/').map((x) => x.trim().split(/\s+/)[0]);
  return cleanStr(base === token ? parts[0] : parts[1], 24);
};
function upsertPoolStmts(env, list, src) {
  const now = nowS();
  return list.filter((p) => p.pool && POOLID.test(p.pool) && p.token).map((p) =>
    env.DB.prepare(`INSERT INTO pools (pool, token, dex, name, symbol, kind, base, quote, created, src, added, seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(pool) DO UPDATE SET token = excluded.token, dex = COALESCE(excluded.dex, pools.dex), name = COALESCE(excluded.name, pools.name),
      symbol = COALESCE(excluded.symbol, pools.symbol), kind = CASE WHEN pools.kind = 'leg' AND excluded.kind = 'meme' THEN 'leg' ELSE excluded.kind END, base = excluded.base, quote = excluded.quote,
      created = COALESCE(pools.created, excluded.created), seen = excluded.seen`)
      .bind(p.pool, p.token, p.dex || null, p.name || null, p.symbol || symFromName(p.name, p.token, p.base), kindOf(p), p.base || null, p.quote || null, p.created || null, src, now, now));
}
function statStmts(env, list) {
  return list.filter((p) => p.pool && p.token && (p.vol24 != null || p.liq != null)).map((p) =>
    env.DB.prepare('INSERT INTO stats (pool, j, src, t) VALUES (?,?,?,?) ON CONFLICT(pool) DO UPDATE SET j = excluded.j, src = excluded.src, t = excluded.t')
      .bind(p.pool, JSON.stringify(p), p.src, p.t || nowS()));
}
async function runBatches(env, stmts) {
  for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
}

// ---------------- refresh ----------------
async function refreshRadar(env, why = 'read') {
  if (!(await takeLock(env, 'radar', 70))) return { skipped: 'locked' };
  const log = { why, ds: 0, gt: 0, gtOk: 0, pons: 0, t0: Date.now() };
  try {
    const [regR, stR, hoR, poR, metaR] = await env.DB.batch([
      env.DB.prepare('SELECT pool, token, dex, name, symbol, kind, base, quote, created, src FROM pools'),
      env.DB.prepare('SELECT pool, src, t FROM stats'),
      env.DB.prepare('SELECT token, t FROM holders'),
      env.DB.prepare('SELECT token, t FROM pons'),
      env.DB.prepare("SELECT k, v, t FROM meta WHERE k IN ('gt:page', 'gt:list_t', 'gt:new_t', 'ant:gt')"),
    ]);
    const reg = regR.results || [], statT = new Map((stR.results || []).map((r) => [r.pool, r])), holdT = new Map((hoR.results || []).map((r) => [r.token, r.t]));
    const ponsT = new Map((poR.results || []).map((r) => [r.token, r.t])), meta = Object.fromEntries((metaR.results || []).map((r) => [r.k, r]));
    const now = nowS(), stmts = [], dsSeen = new Set();
    // 1) DexScreener: the 30 biggest ANT pairs (also the ANT legs for price / volume)
    const ap = await dsAntPairs(); log.ds++;
    if (ap) { stmts.push(...upsertPoolStmts(env, ap, 'ds'), ...statStmts(env, ap)); ap.forEach((p) => dsSeen.add(p.pool)); }
    // 2) DexScreener by pool id for the rest of the registry (meme + legs), oldest stats first, ≤ 8 calls
    const want = reg.filter((p) => p.kind !== 'reject' && !dsSeen.has(p.pool) && !/^pons-v2$/.test(p.dex || ''))
      .sort((a, b) => ((statT.get(a.pool) || {}).t || 0) - ((statT.get(b.pool) || {}).t || 0)).map((p) => p.pool);
    const dsMissing = [];
    for (let i = 0; i < want.length && i < 240; i += 30) {
      const ids = want.slice(i, i + 30);
      const got = await dsPairs(ids); log.ds++;
      if (!got) break;
      const hit = new Set(got.map((p) => p.pool));
      stmts.push(...upsertPoolStmts(env, got, 'ds'), ...statStmts(env, got));
      ids.forEach((id) => { if (!hit.has(id)) dsMissing.push(id); });
    }
    // 3) GeckoTerminal, opportunistic: ≤ 3 calls, stop at the first 429
    let gtCalls = 0;
    const gtTry = async (fn) => { if (gtCalls >= 4 || !(await gtReady(env))) return null; gtCalls++; log.gt++; const v = await fn(); if (v) log.gtOk++; return v; };
    //   a) pools DexScreener does not know (long-xyz / Pons curve), stalest first
    const noDs = reg.filter((p) => (p.kind === 'meme' || p.kind === 'unknown') && (dsMissing.includes(p.pool) || /^pons-v2$/.test(p.dex || '')))
      .sort((a, b) => ((statT.get(a.pool) || {}).t || 0) - ((statT.get(b.pool) || {}).t || 0)).map((p) => p.pool).filter((id) => now - ((statT.get(id) || {}).t || 0) > 240);
    if (noDs.length) {
      const got = await gtTry(() => gtPoolsMulti(env, noDs.slice(0, 30)));
      if (got) stmts.push(...upsertPoolStmts(env, got, 'gt'), ...statStmts(env, got));
    }
    //   b) discovery: one page of ANT's pool list (rotating 1..10) every 3 min, else the network's newest pools
    if (now - ((meta['gt:list_t'] || {}).t || 0) > 180) {
      const page = (Number((meta['gt:page'] || {}).v) || 0) % 10 + 1;
      const got = await gtTry(() => gtTokenPools(env, page));
      if (got) { stmts.push(...upsertPoolStmts(env, got, 'gt'), metaSetStmt(env, 'gt:page', String(page)), metaSetStmt(env, 'gt:list_t', String(now))); }
    } else if (now - ((meta['gt:new_t'] || {}).t || 0) > 120) {
      const got = await gtTry(() => gtNewPools(env));
      if (got) stmts.push(...upsertPoolStmts(env, got, 'gt'), ...statStmts(env, got), metaSetStmt(env, 'gt:new_t', String(now)));
    }
    //   c) holders + top-10 share for one meme token without a fresh read (biggest first)
    const memeTokens = [...new Set(reg.filter((p) => p.kind === 'meme').map((p) => p.token))];
    const needH = memeTokens.filter((t) => now - (holdT.get(t) || 0) > HOLDERS_TTL);
    if (needH.length) {
      for (const t of needH.slice(0, 2)) {
        const hi = await gtTry(() => gtTokenInfo(env, t));
        if (!hi) break;
        stmts.push(env.DB.prepare('INSERT INTO holders (token, j, t) VALUES (?,?,?) ON CONFLICT(token) DO UPDATE SET j = excluded.j, t = excluded.t').bind(t, JSON.stringify(hi), now));
      }
    }
    //   d) ANT itself (price + total volume), every 10 min when GeckoTerminal answers
    if (now - ((meta['ant:gt'] || {}).t || 0) > 600) {
      const a = await gtTry(() => gtAnt(env));
      if (a) stmts.push(metaSetStmt(env, 'ant:gt', JSON.stringify(a)));
    }
    // 4) Pons: launch data for Pons tokens in the registry (pays holders in ANT?), ≤ 8 per run
    const ponsTok = [...new Set(reg.filter((p) => p.kind === 'meme' && /pons/.test(p.dex || '')).map((p) => p.token))]
      .filter((t) => now - (ponsT.get(t) || 0) > PONS_TTL).slice(0, 8);
    for (const t of ponsTok) {
      const l = await ponsLaunch(t); log.pons++;
      if (l) stmts.push(env.DB.prepare('INSERT INTO pons (token, j, t) VALUES (?,?,?) ON CONFLICT(token) DO UPDATE SET j = excluded.j, t = excluded.t').bind(t, JSON.stringify(l), now));
      else stmts.push(env.DB.prepare('INSERT INTO pons (token, j, t) VALUES (?, NULL, ?) ON CONFLICT(token) DO UPDATE SET t = excluded.t').bind(t, now));
    }
    stmts.push(env.DB.prepare("DELETE FROM pools WHERE kind IN ('unknown', 'reject') AND src = 'client' AND added < ?").bind(now - DAY));
    await runBatches(env, stmts);
    const snap = await assemble(env);
    await metaSet(env, 'radar:snap', JSON.stringify(snap));
    forget('snap');
    log.ms = Date.now() - log.t0; log.pairs = snap.pairs.length;
    await metaSet(env, 'radar:log', JSON.stringify(log));
    return log;
  } catch (e) {
    console.log('radar refresh failed', String(e && e.message || e).slice(0, 300));
    return { error: String(e && e.message || e).slice(0, 200) };
  } finally { await dropLock(env, 'radar'); }
}

// ---------------- snapshot ----------------
async function assemble(env) {
  const now = nowS();
  const [regR, stR, hoR, poR, antR, gtOkR] = await env.DB.batch([
    env.DB.prepare("SELECT pool, token, dex, name, symbol, kind, base, quote, created FROM pools WHERE kind IN ('meme', 'leg')"),
    env.DB.prepare('SELECT pool, j, src, t FROM stats'),
    env.DB.prepare('SELECT token, j, t FROM holders'),
    env.DB.prepare('SELECT token, j, t FROM pons'),
    env.DB.prepare("SELECT v, t FROM meta WHERE k = 'ant:gt'"),
    env.DB.prepare("SELECT v FROM meta WHERE k = 'gt:last_ok'"),
  ]);
  const stats = new Map((stR.results || []).map((r) => [r.pool, { ...jp(r.j, {}), t: r.t, src: r.src }]));
  const hold = new Map((hoR.results || []).map((r) => [r.token, { ...jp(r.j, {}), t: r.t }]));
  const pons = new Map((poR.results || []).map((r) => [r.token, r.j ? { ...jp(r.j, {}), t: r.t } : null]));
  const byTok = new Map(), legs = [];
  for (const p of regR.results || []) {
    if (p.kind === 'leg') { const s = stats.get(p.pool); if (s && now - s.t < 6 * 3600) legs.push({ ...p, s }); continue; }
    if (!byTok.has(p.token)) byTok.set(p.token, []);
    byTok.get(p.token).push(p);
  }
  const rows = [], stockFix = [];
  for (const [token, ps] of byTok) {
    const withS = ps.map((p) => ({ p, s: stats.get(p.pool) })).filter((x) => x.s && now - x.s.t < 6 * 3600);
    const po = pons.get(token) || null, ho = hold.get(token) || null;
    let row;
    if (withS.length) {
      withS.sort((a, b) => (b.s.liq || 0) - (a.s.liq || 0));
      const prim = withS[0];
      const sum = (k) => withS.reduce((acc, x) => (x.s[k] == null ? acc : (acc || 0) + x.s[k]), null);
      row = {
        token, symbol: prim.s.symbol || prim.p.symbol || (po && po.symbol) || null, name: prim.s.tname || (po && po.name) || ho && ho.name || null,
        pool: prim.p.pool, dex: prim.p.dex || prim.s.dex, pools: ps.length,
        created: Math.min(...ps.map((p) => p.created || Infinity), ...withS.map((x) => x.s.created || Infinity)),
        price: prim.s.price ?? null, fdv: prim.s.fdv ?? null, mcap: prim.s.mcap ?? null,
        liq: sum('liq'), vol24: sum('vol24'), vol6: sum('vol6'), vol1: sum('vol1'), chg1: prim.s.chg1 ?? null, chg6: prim.s.chg6 ?? null, chg24: prim.s.chg24 ?? null,
        buys24: sum('buys24'), sells24: sum('sells24'), src: [...new Set(withS.map((x) => x.s.src))].join('+'), t: Math.max(...withS.map((x) => x.s.t)),
        image: prim.s.image || (ho && ho.image) || null,
      };
    } else {
      const p0 = ps[0];
      row = { token, symbol: p0.symbol || (po && po.symbol) || null, name: (po && po.name) || null, pool: p0.pool, dex: p0.dex, pools: ps.length,
        created: Math.min(...ps.map((p) => p.created || Infinity)), price: null, fdv: null, mcap: null, liq: null, vol24: null, vol6: null, vol1: null,
        chg1: null, chg6: null, chg24: null, buys24: null, sells24: null, src: null, t: null, image: (ho && ho.image) || null };
      if (po && po.mcap != null) { row.mcap = po.mcap; row.fdv = po.mcap; row.price = po.priceUsd; row.src = 'pons'; row.t = po.t; }
    }
    if (row.name && STOCK_RX.test(row.name)) { stockFix.push(token); continue; }   // a stock token that slipped in as a meme
    if (!Number.isFinite(row.created)) row.created = po && po.created ? po.created : null;
    if (row.fdv == null && po && po.mcap != null) row.fdv = po.mcap;
    row.holders = ho ? ho.holders ?? null : null; row.top10 = ho ? ho.top10 ?? null : null;
    row.pons = po ? { stage: po.stage, quote: po.quote, recipient: po.fees && po.fees.recipient, payouts: po.fees && po.fees.payouts,
      distributedAnt: po.fees && po.quote === 'ANT' ? po.fees.distributedQuote : null, taxBps: po.creatorTaxBps, progress: po.progress } : null;
    row.paysHolders = !!(po && po.fees && po.fees.recipient === 'holders' && po.quote === 'ANT');
    row.age_h = row.created ? Math.round((now - row.created) / 360) / 10 : null;
    row.stale = row.t ? now - row.t > STATS_FRESH : true;
    const h = healthRead(row, now); row.health = h.label; row.reasons = h.reasons;
    for (const k of ['price']) row[k] = sig(row[k], 6);
    for (const k of ['fdv', 'mcap', 'liq', 'vol24', 'vol6', 'vol1']) row[k] = row[k] == null ? null : Math.round(row[k]);
    rows.push(row);
  }
  rows.sort((a, b) => (b.vol24 || 0) - (a.vol24 || 0) || (b.liq || 0) - (a.liq || 0));
  if (stockFix.length) { try { await env.DB.batch(stockFix.slice(0, 50).map((t) => env.DB.prepare("UPDATE pools SET kind = 'leg' WHERE token = ?").bind(t))); } catch (e) {} }
  // ANT itself: the deepest USDG leg sets the price, legs' 24 h volume summed; GeckoTerminal's total when we have a fresh one
  legs.sort((a, b) => (b.s.liq || 0) - (a.s.liq || 0));
  const usdLeg = legs.find((l) => l.token === USDG && l.s.antPrice != null) || legs.find((l) => l.s.antPrice != null);
  const gtA = antR.results && antR.results[0] ? { ...jp(antR.results[0].v, {}), t: antR.results[0].t } : null;
  const ant = {
    address: ANT, price: usdLeg ? sig(usdLeg.s.antPrice, 6) : gtA ? gtA.price : null,
    chg24: usdLeg && usdLeg.s.antChg24 != null ? usdLeg.s.antChg24 : null, vol24: legs.length ? Math.round(legs.reduce((a, l) => a + (l.s.vol24 || 0), 0)) : null,
    liq: legs.length ? Math.round(legs.reduce((a, l) => a + (l.s.liq || 0), 0)) : null, legs: legs.length,
    memeVol24: Math.round(rows.reduce((a, r) => a + (r.vol24 || 0), 0)),
    gtVol24: gtA && now - gtA.t < 3600 ? gtA.vol24 : null, src: usdLeg ? 'dexscreener' : gtA ? 'geckoterminal' : null,
  };
  const counts = { tracked: rows.length, live: rows.filter((r) => r.health !== 'Waiting').length, new24: rows.filter((r) => r.age_h != null && r.age_h < 24).length };
  for (const l of HEALTH_LABELS) counts[l] = rows.filter((r) => r.health === l).length;
  counts.payingHolders = rows.filter((r) => r.paysHolders).length;
  return { v: 1, updated: now, ant, counts, pairs: rows, method: '/radar#method', health: H,
    sources: { dexscreener: true, geckoterminal_last_ok: gtOkR.results && gtOkR.results[0] ? +gtOkR.results[0].v : null, pons: true } };
}

async function radarSnap(env, ctx) {
  const snap = await cached('snap', 10000, async () => {
    const r = await metaGet(env, 'radar:snap');
    return r ? { ...jp(r.v, null), _t: r.t } : null;
  });
  const age = snap ? nowS() - (snap.updated || 0) : Infinity;
  if (age > SNAP_MAX_AGE) {
    const p = refreshRadar(env, snap ? 'stale' : 'empty');
    if (!snap) { await p; forget('snap'); const r = await metaGet(env, 'radar:snap'); return r ? jp(r.v, null) : null; }
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  }
  return snap;
}

const FILTERS = {
  all: () => true, new: (r) => r.age_h != null && r.age_h < 24, hot: (r) => r.health === 'Hot', steady: (r) => r.health === 'Steady',
  thin: (r) => r.health === 'Thin', quiet: (r) => r.health === 'Quiet', rug: (r) => r.health === 'Rug watch', rug_watch: (r) => r.health === 'Rug watch',
  dead: (r) => r.health === 'Dead', pons: (r) => !!r.pons, payouts: (r) => r.paysHolders,
};
const SORTS = {
  volume: (a, b) => (b.vol24 || 0) - (a.vol24 || 0), liquidity: (a, b) => (b.liq || 0) - (a.liq || 0), fdv: (a, b) => (b.fdv || 0) - (a.fdv || 0),
  age: (a, b) => (b.created || 0) - (a.created || 0), change: (a, b) => (b.chg24 ?? -1e9) - (a.chg24 ?? -1e9), holders: (a, b) => (b.holders || 0) - (a.holders || 0),
};
function radarView(snap, q) {
  if (!snap) return { updated: null, ant: null, counts: null, pairs: [], note: 'The radar is warming up. Try again in a minute.' };
  const f = FILTERS[q.filter] || FILTERS.all, s = SORTS[q.sort] || SORTS.volume;
  const text = String(q.q || '').toLowerCase().trim();
  let list = snap.pairs.filter(f);
  if (text) list = list.filter((r) => (r.symbol || '').toLowerCase().includes(text) || (r.name || '').toLowerCase().includes(text) || r.token.startsWith(text) || r.pool.startsWith(text));
  list = list.slice().sort(s);
  const lim = clampInt(q.limit || 300, 1, 300);
  return { updated: snap.updated, ant: snap.ant, counts: snap.counts, total: list.length, pairs: list.slice(0, lim), method: snap.method, health: snap.health, sources: snap.sources };
}

async function pairDetail(env, ctx, addr) {
  const a = String(addr || '').toLowerCase();
  if (!POOLID.test(a)) throw new E(400, 'bad_address', 'Send a token address (0x + 40 hex) or a pool id (0x + 40 or 64 hex).');
  const snap = await radarSnap(env, ctx);
  const row = snap && snap.pairs.find((r) => r.token === a || r.pool === a);
  const pools = (await env.DB.prepare('SELECT p.pool, p.dex, p.name, p.created, s.j, s.t FROM pools p LEFT JOIN stats s ON s.pool = p.pool WHERE p.token = ? OR p.pool = ? LIMIT 20').bind(a, a).all()).results || [];
  if (!row && !pools.length) throw new E(404, 'not_found', 'Not on the ANT Radar. Only tokens paired with ANT on Robinhood Chain are tracked.');
  const token = row ? row.token : null;
  let pons = null;
  if (token) {
    const pr = await env.DB.prepare('SELECT j, t FROM pons WHERE token = ?').bind(token).first();
    pons = pr && pr.j ? { ...jp(pr.j, {}), t: pr.t } : null;
  }
  return {
    pair: row || null,
    pools: pools.map((p) => { const s = jp(p.j, null); return { pool: p.pool, dex: p.dex, name: p.name, created: p.created, liq: s ? s.liq : null, vol24: s ? s.vol24 : null, chg24: s ? s.chg24 : null, src: s ? s.src : null, t: p.t || null }; }),
    pons: pons ? { stage: pons.stage, quote: pons.quote, creatorTaxBps: pons.creatorTaxBps, fees: pons.fees, mcap: pons.mcap, trades: pons.trades, deployer: pons.deployer, t: pons.t } : null,
    links: token ? { geckoterminal: `https://www.geckoterminal.com/robinhood/pools/${row.pool}`, dexscreener: `https://dexscreener.com/robinhood/${row.pool}`,
      explorer: `${EXPLORER}/token/${token}`, pons: pons ? `https://ponsfamily.com/launchpad/${token}` : null } : null,
    method: '/radar#method', updated: snap ? snap.updated : null,
  };
}

async function suggestPools(env, request, body) {
  limit('suggest|' + clientIp(request), 6, 60000);
  const list = Array.isArray(body.pools) ? body.pools.slice(0, 30) : [];
  const ok = list.map((x) => (typeof x === 'string' ? x : x && x.pool)).map((x) => String(x || '').toLowerCase()).filter((x) => POOLID.test(x));
  if (!ok.length) return { accepted: 0 };
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM pools').first()).n;
  if (n > REG_CAP) return { accepted: 0, note: 'registry full' };
  // stored as "unknown" until DexScreener or GeckoTerminal confirms the pool pairs with ANT (kindOf on the next refresh)
  const now = nowS();
  const res = await env.DB.batch(ok.map((pool) => env.DB.prepare(`INSERT INTO pools (pool, token, dex, name, symbol, kind, base, quote, created, src, added, seen)
    VALUES (?, ?, NULL, NULL, NULL, 'unknown', NULL, NULL, NULL, 'client', ?, ?) ON CONFLICT(pool) DO NOTHING`).bind(pool, pool, now, now)));
  return { accepted: res.reduce((a, r) => a + ((r.meta && r.meta.changes) || 0), 0) };
}
