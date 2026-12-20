/* Antponette · ANT Radar UI (home top rows + full /radar page). Server snapshot from /api/radar; on /radar the visitor's browser can
   also fill rows the server could not read yet straight from GeckoTerminal (marked "browser") and suggest new ANT pools (addresses only). */
import { $, $$, esc, F, api, reduce } from './core.js';

const GT = 'https://api.geckoterminal.com/api/v2/networks/robinhood';
const ANT = '0xbbb6c29bcc3a1028a2b54310df73f4f7a3bcb373';
const CHIP = { Hot: 'hot', Steady: '', Thin: 'thin', Quiet: 'quiet', 'Rug watch': 'rug', Dead: 'dead', Waiting: 'wait' };
const TABS = [['all', 'All ANT pairs'], ['new', 'New < 24h'], ['hot', 'Hot'], ['steady', 'Steady'], ['thin', 'Thin'], ['quiet', 'Quiet'], ['rug', 'Rug watch'], ['dead', 'Dead'], ['payouts', 'Pays holders']];
const FILT = { all: () => true, new: (r) => r.age_h != null && r.age_h < 24, hot: (r) => r.health === 'Hot', steady: (r) => r.health === 'Steady', thin: (r) => r.health === 'Thin',
  quiet: (r) => r.health === 'Quiet', rug: (r) => r.health === 'Rug watch', dead: (r) => r.health === 'Dead', payouts: (r) => r.paysHolders };
const COLORS = ['#8fe3bf', '#cfae67', '#e7e2da', '#d9b75e', '#9fb8ff', '#c7a6ff', '#f0a58f', '#9ad1d4', '#e9c98a', '#b8d98f'];
const colorOf = (a) => COLORS[parseInt(a.slice(2, 8), 16) % COLORS.length];

// health read v1 (same rules as the server; thresholds come from the API answer)
export function healthRead(r, H, now = Date.now() / 1000) {
  const age = r.created ? (now - r.created) / 3600 : null, liq = r.liq, vol = r.vol24, c24 = r.chg24, c6 = r.chg6, b = r.buys24, s = r.sells24, why = [];
  const f$ = (v) => F.usd(v);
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
  if (c24 != null) why.push(F.pct(c24) + ' in 24h');
  return { label: 'Steady', reasons: why };
}

export const chip = (label) => `<span class="chip chip--${CHIP[label] ?? ''}">${esc(label)}</span>`;
function bar5(top10) {
  if (top10 == null) return '<span class="mute num">—</span>';
  const on = Math.max(1, Math.min(5, Math.ceil(top10 / 20))), cls = top10 >= 50 ? 'r' : top10 >= 30 ? 'w' : '';
  return `<span class="bar5 ${cls}" title="Top 10 wallets hold ${top10.toFixed(1)}%">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span> <span class="num mute" style="font-size:12px;margin-left:6px">${top10.toFixed(0)}%</span>`;
}
const avatar = (r) => `<span class="av" style="background:${colorOf(r.token)}">${r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${esc((r.symbol || '?').slice(0, 2).toUpperCase())}</span>`;
// broken token images: drop them (CSP forbids inline onerror)
document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest('.av')) t.remove(); }, true);
const DEX = { 'long-xyz': 'Long', 'pons-v2': 'Pons curve', 'pons-v2-dex': 'Pons', 'uniswap-v4-robinhood': 'Uniswap v4', 'uniswap-v3-robinhood': 'Uniswap v3', uniswap: 'Uniswap', 'ramses-v3-robinhood': 'Ramses' };
const dexName = (d) => DEX[d] || (d ? d.replace(/-robinhood$/, '').replace(/-/g, ' ') : '—');

function rowHtml(r, full) {
  const tags = (r.age_h != null && r.age_h < 24 ? '<span class="tag tag--new">NEW</span>' : '') + (r.paysHolders ? '<span class="tag tag--pay" title="Pons pays its holders in ANT">PAYS ANT</span>' : '');
  return `<tr data-token="${esc(r.token)}" tabindex="0">
    <td><div class="tk">${avatar(r)}<div><b>${esc(r.symbol || r.token.slice(0, 8))}${tags}</b><small>${esc(r.name || F.short(r.token))}</small></div></div></td>
    <td class="m c-x">${esc(dexName(r.dex))}${r.pools > 1 ? ` <span class="mute">+${r.pools - 1}</span>` : ''}</td>
    <td class="m c-x">${F.age(r.age_h)}</td>
    <td class="m r c-x2">${F.usd(r.fdv)}</td>
    ${full ? `<td class="m r c-x2">${F.usd(r.liq)}</td>` : ''}
    <td class="m r">${F.usd(r.vol24)}</td>
    <td class="m r ${F.cls(r.chg24)}">${F.pct(r.chg24)}</td>
    <td class="c-x">${bar5(r.top10)}</td>
    <td>${chip(r.health)}${r._browser ? ' <span class="tag tag--src" title="Filled by your browser from GeckoTerminal">BROWSER</span>' : ''}</td>
  </tr>`;
}

function detailHtml(r, d) {
  const p = d && d.pons;
  const pools = d && d.pools ? d.pools : [];
  return `<tr class="det"><td colspan="9"><div class="det__in">
    <div><div class="det__chart" data-chart="${esc(r.pool)}"><span class="mono">Price · 48h · GeckoTerminal</span><canvas></canvas></div>
      <div class="det__kv">
        <div><small>Liquidity</small><b>${F.usd(r.liq)}</b></div><div><small>Vol 6h / 1h</small><b>${F.usd(r.vol6)} / ${F.usd(r.vol1)}</b></div><div><small>Change 1h / 6h</small><b><span class="${F.cls(r.chg1)}">${F.pct(r.chg1)}</span> / <span class="${F.cls(r.chg6)}">${F.pct(r.chg6)}</span></b></div>
        <div><small>Buys / sells 24h</small><b>${r.buys24 ?? '—'} / ${r.sells24 ?? '—'}</b></div><div><small>Holders</small><b>${r.holders != null ? F.n(r.holders, 0) : '—'}</b></div><div><small>Price</small><b>${F.price(r.price)}</b></div>
      </div></div>
    <div><span class="mono lab">Why ${esc(r.health)}</span><div class="reasons">${(r.reasons || []).map((x) => `<div>${esc(x)}</div>`).join('')}</div>
      ${p ? `<div class="reasons" style="margin-top:14px"><div>Pons · ${esc(p.stage || '')} · quote ${esc(p.quote || '')}</div><div>fees → ${esc((p.fees && p.fees.recipient) || '—')}${p.fees && p.fees.payouts != null ? ' · ' + p.fees.payouts + ' payouts' : ''}${p.fees && p.fees.distributedQuote != null ? ' · ' + F.tok(p.fees.distributedQuote) + ' ' + esc(p.quote || '') + ' paid' : ''}</div><div>creator tax ${p.creatorTaxBps != null ? (p.creatorTaxBps / 100) + '%' : '—'}</div></div>` : ''}
      ${pools.length > 1 ? `<div class="reasons" style="margin-top:14px">${pools.map((x) => `<div>${esc(dexName(x.dex))} · ${F.usd(x.liq)} liq · ${F.usd(x.vol24)} vol</div>`).join('')}</div>` : ''}
      <div class="det__links">${d && d.links ? Object.entries(d.links).filter(([, u]) => u).map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(k)} ↗</a>`).join('') : ''}
        <a href="#" data-copy="${esc(r.token)}"><span data-lbl>Copy token</span></a></div>
      <p class="fine" style="margin-top:12px">Data ${esc(r.src || '—')} · updated ${F.ago(r.t)}. A health read is a signal from public data, not a verdict.</p></div>
  </div></td></tr>`;
}

// tiny candle chart from GeckoTerminal OHLCV (browser call; visitor's own rate limit)
const OHLCV = new Map();   // pool → promise of GeckoTerminal candles (one fetch per pool per 5 min, however often the row repaints)
function candles(pool) {
  const c = OHLCV.get(pool);
  if (c && Date.now() - c.t < 300000) return c.p;
  const p = fetch(`${GT}/pools/${pool}/ohlcv/hour?aggregate=1&limit=48&currency=usd`, { headers: { accept: 'application/json' } }).then((r) => {
    if (!r.ok) { OHLCV.delete(pool); throw new Error(r.status === 429 ? 'GeckoTerminal is busy, open the row again in a minute' : 'no chart for this pool'); }
    return r.json();
  });
  OHLCV.set(pool, { t: Date.now(), p }); p.catch(() => OHLCV.delete(pool));
  return p;
}
async function drawChart(box, pool) {
  const cv = box.querySelector('canvas');
  try {
    const j = await candles(pool);
    const list = ((j.data && j.data.attributes && j.data.attributes.ohlcv_list) || []).slice().reverse();
    if (list.length < 2) throw new Error('not enough trades for a chart');
    const dpr = Math.min(2, devicePixelRatio || 1), W = box.clientWidth, Hh = box.clientHeight;
    cv.width = W * dpr; cv.height = Hh * dpr;
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const hi = Math.max(...list.map((x) => x[2])), lo = Math.min(...list.map((x) => x[3])), pad = 26;
    const y = (v) => pad + (Hh - pad - 10) * (1 - (v - lo) / ((hi - lo) || 1));
    const bw = (W - 24) / list.length;
    list.forEach((k, i) => {
      const [, o, h, l, cl] = k, x = 12 + i * bw + bw / 2, up = cl >= o;
      c.strokeStyle = c.fillStyle = up ? '#8fe3bf' : '#ff7a6b';
      c.globalAlpha = .9; c.beginPath(); c.moveTo(x, y(h)); c.lineTo(x, y(l)); c.lineWidth = 1; c.stroke();
      const top = y(Math.max(o, cl)), hgt = Math.max(1, Math.abs(y(o) - y(cl)));
      c.fillRect(x - Math.max(1, bw * .32), top, Math.max(2, bw * .64), hgt);
    });
  } catch (e) {
    const m = box.querySelector('.mono'); m.textContent = 'Chart: ' + e.message;
  }
}

export function mountRadar(root, opts = {}) {
  const full = !!opts.full;
  const st = { data: null, filter: 'all', sort: 'volume', q: '', open: null, details: {}, boosted: false, H: null };
  const tabs = $('[data-tabs]', root), body = $('[data-rows]', root), upd = $('[data-upd]', root), search = $('[data-search]', root), more = $('[data-more]', root);
  const sorters = { volume: (a, b) => (b.vol24 || 0) - (a.vol24 || 0), liquidity: (a, b) => (b.liq || 0) - (a.liq || 0), fdv: (a, b) => (b.fdv || 0) - (a.fdv || 0),
    age: (a, b) => (a.age_h ?? 1e9) - (b.age_h ?? 1e9), change: (a, b) => (b.chg24 ?? -1e9) - (a.chg24 ?? -1e9) };
  function counts() {
    const all = st.data ? st.data.pairs : [];
    return Object.fromEntries(TABS.map(([k]) => [k, all.filter(FILT[k]).length]));
  }
  function paintTabs() {
    if (!tabs) return;
    const c = counts();
    tabs.innerHTML = TABS.filter(([k]) => full || ['all', 'new', 'hot', 'rug'].includes(k))
      .map(([k, t]) => `<button type="button" data-f="${k}" class="${st.filter === k ? 'on' : ''}">${t}${st.data ? ` <b>${c[k]}</b>` : ''}</button>`).join('');
  }
  function list() {
    if (!st.data) return [];
    const q = st.q.toLowerCase().trim();
    let l = st.data.pairs.filter(FILT[st.filter] || FILT.all);
    if (q) l = l.filter((r) => (r.symbol || '').toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q) || r.token.startsWith(q) || r.pool.startsWith(q));
    return l.slice().sort(sorters[st.sort] || sorters.volume);
  }
  function paint() {
    paintTabs();
    if (!st.data) return;
    const l = list(), lim = full ? 400 : (opts.limit || 6);
    body.innerHTML = l.length ? l.slice(0, lim).map((r) => rowHtml(r, full) + (st.open === r.token ? detailHtml(r, st.details[r.token]) : '')).join('')
      : `<tr><td colspan="9"><div class="empty">${st.data.pairs.length ? 'Nothing in this view right now.' : 'The radar is warming up. Rows appear within a minute.'}</div></td></tr>`;
    if (st.open) { const box = $(`[data-chart]`, body); if (box && !box.dataset.done) { box.dataset.done = '1'; drawChart(box, box.dataset.chart); } }
    if (more) more.textContent = l.length > lim ? `Open all ${l.length} on the radar →` : 'Open the full radar →';
    $$('th [data-sort]', root).forEach((b) => b.classList.toggle('on', b.dataset.sort === st.sort));
  }
  async function load() {
    try {
      const d = await api('/api/radar');
      if (st.data && st.data._boost && d.health) for (const r of d.pairs) {
        const o = st.data._boost[r.token]; if (!o) continue;
        let n = 0; for (const k of Object.keys(o)) if (r[k] == null && o[k] != null) { r[k] = o[k]; n++; }
        if (n) { const h = healthRead(r, d.health); r.health = h.label; r.reasons = h.reasons; r._browser = true; }
      }
      st.H = d.health || st.H; st.data = { ...d, _boost: st.data && st.data._boost };
      if (upd) upd.textContent = 'Updated ' + F.utc(d.updated, false) + ' · ' + (d.counts ? d.counts.tracked : 0) + ' tokens';
      paint();
      if (opts.onData) opts.onData(d);
      if (!st.boosted) { st.boosted = true; setTimeout(boost, 1200); }
    } catch (e) {
      if (e.superseded) return;
      if (!st.data) body.innerHTML = `<tr><td colspan="9"><div class="err"><span>Could not load the radar: ${esc(e.message)}</span><button class="btn btn--sm" type="button" data-retry>Try again</button></div></td></tr>`;
    }
  }
  // browser boost: rows the server has no read for yet + holder shares for the top rows + new-pool discovery (GeckoTerminal from this browser)
  async function boost() {
    if (!st.data || !st.H) return;
    const gt = async (p) => { const r = await fetch(GT + p, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(r.status); return r.json(); };
    st.data._boost = st.data._boost || {};
    try {
      const waiting = st.data.pairs.filter((r) => r.health === 'Waiting').slice(0, 30);
      if (waiting.length) {
        const j = await gt(`/pools/multi/${waiting.map((r) => r.pool).join(',')}`);
        for (const p of j.data || []) {
          const a = p.attributes, base = p.relationships.base_token.data.id.split('_').pop();
          const row = waiting.find((r) => r.pool === a.address.toLowerCase()); if (!row) continue;
          const memeBase = base !== ANT, tx = (a.transactions || {}).h24 || {};
          const upd = { liq: +a.reserve_in_usd || null, vol24: +a.volume_usd.h24, vol6: +a.volume_usd.h6, vol1: +a.volume_usd.h1, buys24: tx.buys, sells24: tx.sells,
            chg24: memeBase ? +a.price_change_percentage.h24 : null, chg6: memeBase ? +a.price_change_percentage.h6 : null, chg1: memeBase ? +a.price_change_percentage.h1 : null,
            fdv: memeBase ? +a.fdv_usd || null : null, price: memeBase ? +a.base_token_price_usd : null, created: row.created || Date.parse(a.pool_created_at) / 1000, src: 'geckoterminal (your browser)', t: Date.now() / 1000, _browser: true };
          Object.assign(row, upd); const h = healthRead(row, st.H); row.health = h.label; row.reasons = h.reasons;
          const { _browser, ...keep } = upd; st.data._boost[row.token] = { ...(st.data._boost[row.token] || {}), ...keep };
        }
        paint();
      }
      // holder shares for the rows on screen that have none yet (GeckoTerminal token info, one call every 1.5 s, at most 8)
      const need = list().slice(0, full ? 8 : (opts.limit || 6)).filter((r) => r.top10 == null && r.health !== 'Dead');
      for (const row of need) {
        await new Promise((r) => setTimeout(r, 1500));
        const j = await gt(`/tokens/${row.token}/info`);
        const a = j && j.data && j.data.attributes; if (!a) continue;
        const ho = a.holders || {}, dp = ho.distribution_percentage || {};
        const upd = { holders: ho.count != null ? +ho.count : null, top10: dp.top_10 != null ? +dp.top_10 : null };
        if (upd.top10 == null && upd.holders == null) continue;
        Object.assign(row, upd, { _browser: true }); const h = healthRead(row, st.H); row.health = h.label; row.reasons = h.reasons;
        st.data._boost[row.token] = { ...(st.data._boost[row.token] || {}), ...upd };
        paint();
      }
      if (!full) return;
      // discovery: ANT's newest-traded pools from GeckoTerminal → suggest unknown ones to the server (addresses only; the server checks them)
      await new Promise((r) => setTimeout(r, 2500));
      const j2 = await gt(`/tokens/${ANT}/pools?page=1`);
      const known = new Set(st.data.pairs.map((r) => r.pool));
      const fresh = (j2.data || []).map((p) => p.attributes.address.toLowerCase()).filter((a) => !known.has(a));
      if (fresh.length) api('/api/radar/suggest', { method: 'POST', body: { pools: fresh.slice(0, 30) }, any: true }).catch(() => {});
    } catch (e) { /* GeckoTerminal said no (429): the server keeps trying on its own */ }
  }
  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-f]'); if (t) { st.filter = t.dataset.f; paint(); return; }
    const so = e.target.closest('[data-sort]'); if (so) { st.sort = so.dataset.sort; paint(); return; }
    if (e.target.closest('[data-retry]')) { load(); return; }
    if (e.target.closest('a,button')) return;
    const tr = e.target.closest('tr[data-token]');
    if (!tr) return;
    if (!full) { location.href = '/radar#' + tr.dataset.token; return; }
    const tok = tr.dataset.token;
    st.open = st.open === tok ? null : tok; paint();
    if (st.open && !st.details[tok]) {
      try { st.details[tok] = await api('/api/pair/' + tok, { key: 'pair' }); if (st.open === tok) paint(); } catch (err) {}
    }
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-token]')) e.target.click(); });
  if (search) search.addEventListener('input', () => { st.q = search.value; paint(); });
  if (full && location.hash.length === 43) {
    const tok = location.hash.slice(1).toLowerCase(); st.open = tok;
    api('/api/pair/' + tok, { key: 'pair-hash', any: true }).then((d) => { st.details[tok] = d; if (st.open === tok) paint(); }).catch(() => {});
    setTimeout(() => { const tr = $(`tr[data-token="${tok}"]`, root); if (tr) tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 1500);
  }
  paintTabs(); load();
  setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
  return st;
}
