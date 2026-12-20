/* Antponette · /app dashboard: connect (wallet.js) or check any address, then read balances, share, payout estimate,
   Paw check (Multicall over every token on the ANT Radar) and the game best. All reads are public; nothing is signed. */
import { $, $$, esc, F, api, cfg, ADDR, EXPLORER, copy, toast } from './core.js';
import { options, connect, disconnect, restore, switchChain, onWallet, onChain, mobile } from './wallet.js';
import { multicall, call, big, units } from './chain.js';
import { chip } from './radar-ui.js';

const d = (k) => $(`[data-d="${k}"]`);
const view = { addr: null, mine: false };
let radar = null, payouts = null, readSeq = 0;

// ---------------- connect view ----------------
function paintWallets() {
  const box = $('[data-wallets]'); if (!box) return;
  const opts = options();
  box.innerHTML = opts.map((o, i) => {
    const ic = o.icon ? `<img src="${esc(o.icon)}" alt="" width="30" height="30">` : '<span class="wi" style="background:#1b1b1f"></span>';
    if (o.detected) return `<button type="button" data-w="${i}">${ic}<span class="nm">${esc(o.name)}</span><span class="st det">Detected</span></button>`;
    const k = o.known, href = mobile && k.deep ? k.deep : k.install;
    return `<a href="${esc(href)}" target="_blank" rel="noopener">${ic}<span class="nm">${esc(o.name)}</span><span class="st">${mobile && k.deep ? 'Open in app ↗' : 'Install ↗'}</span></a>`;
  }).join('');
  box._opts = opts;
  const hint = $('[data-mobile-hint]'); if (hint) hint.hidden = !(mobile && !opts.some((o) => o.detected));
}
function connErr(msg) { const e = $('[data-err]'); if (!e) return; e.hidden = !msg; e.textContent = msg || ''; }

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-w]');
  if (b) {
    const o = $('[data-wallets]')._opts[+b.dataset.w];
    connErr(''); b.disabled = true; const st = $('.st', b); const old = st.textContent; st.textContent = 'Check your wallet…';
    try { await connect(o); } catch (err) { connErr(err.message); } finally { b.disabled = false; st.textContent = old; }
    return;
  }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'disconnect') { await disconnect(); view.addr = null; view.mine = false; setUrl(null); show(); }
  else if (act === 'switch') { const ok = await switchChain(); if (!ok) toast('Switch cancelled in the wallet.'); paintChain(); }
  else if (act === 'other') { const f = $('[data-lookup2]'); f.hidden = !f.hidden; if (!f.hidden) $('input', f).focus(); }
  else if (act === 'mine') { if (window.AW.addr) { view.addr = window.AW.addr; view.mine = true; setUrl(null); show(); } }
  else if (act === 'connect') { view.addr = null; view.mine = false; setUrl(null); show(); }
  else if (act === 'reload') read();
});
for (const sel of ['[data-lookup]', '[data-lookup2]']) {
  const f = $(sel); if (!f) continue;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('input', f).value.trim();
    if (!ADDR.test(v)) { toast('That is not a wallet address (0x + 40 hex).'); return; }
    view.addr = v.toLowerCase(); view.mine = !!window.AW.addr && view.addr === window.AW.addr;
    setUrl(view.mine ? null : view.addr); f.hidden = sel === '[data-lookup2]'; show();
  });
}
function setUrl(a) { const u = new URL(location.href); if (a) u.searchParams.set('a', a); else u.searchParams.delete('a'); history.replaceState(null, '', u); }

// ---------------- dashboard view ----------------
function paintChain() {
  const ban = $('[data-banner="chain"]');
  ban.hidden = !(view.mine && window.AW.addr && window.AW.chainId != null && !onChain());
}
function show() {
  const W = window.AW, dash = $('[data-view="dash"]'), con = $('[data-view="connect"]');
  if (!view.addr && W.addr) { view.addr = W.addr; view.mine = true; }
  const on = !!view.addr;
  dash.hidden = !on; con.hidden = on;
  if (!on) { paintWallets(); return; }
  d('addr').textContent = F.short(view.addr);
  d('addr').title = view.addr;
  d('explorer').href = EXPLORER() + '/address/' + view.addr;
  d('wicon').src = view.mine && W.wallet && W.wallet.icon ? W.wallet.icon : '/assets/img/coin-96.png';
  d('mode').textContent = view.mine ? 'Dashboard · ' + ((W.wallet && W.wallet.name) || 'wallet') : 'Dashboard · read-only';
  d('hello').innerHTML = view.mine ? 'Your paw, <em class="s">your numbers.</em>' : 'Checking <span translate="no">' + esc(F.short(view.addr)) + '</span>';
  $('[data-act="disconnect"]').hidden = !W.addr;
  $('[data-act="connect"]').hidden = !!W.addr;
  $('[data-banner="view"]').hidden = view.mine;
  $('[data-act="mine"]', $('[data-banner="view"]')).hidden = !W.addr;
  d('viewmsg').textContent = W.addr ? 'Read-only view of another address. Your wallet stays connected.' : 'Read-only view of another address. Nothing is connected.';
  $$('[data-lookup2] [data-act="mine"]').forEach((x) => (x.hidden = !W.addr || view.mine));
  paintChain();
  read();
}
d('copy') && d('copy').addEventListener('click', () => view.addr && copy(view.addr, d('copy')));

onWallet((type) => {
  if (type === 'connect' || type === 'account') { view.addr = window.AW.addr; view.mine = true; setUrl(null); show(); }
  else if (type === 'disconnect') { if (view.mine) { view.addr = null; view.mine = false; } show(); }
  else if (type === 'chain' || type === 'chain-rejected') paintChain();
});

// ---------------- reads ----------------
const tokOf = () => (ADDR.test(cfg().contractAddress || '') ? cfg().contractAddress.toLowerCase() : null);
async function loadRadar() {
  if (radar && Date.now() - radar._at < 60000) return radar;
  const r = await api('/api/radar?limit=300', { key: 'app-radar', any: true });
  r._at = Date.now(); radar = r; return r;
}
async function loadPayouts() {
  try { payouts = await api('/api/payouts', { key: 'app-pay', any: true }); } catch (e) { payouts = null; }
  return payouts;
}

async function read() {
  const me = ++readSeq, who = view.addr; if (!who) return;
  $('[data-banner="err"]').hidden = true;
  const ca = tokOf(), ANT = (cfg().ant || '0xbbb6c29bcc3a1028a2b54310df73f4f7a3bcb373').toLowerCase();
  $('[data-banner="pre"]').hidden = !!ca;
  for (const k of ['bal', 'share', 'est', 'ant', 'eth', 'pawn', 'pawv']) d(k).innerHTML = '<span class="skel" style="width:70%"></span>';
  paintGame();
  let rad = null;
  try { rad = await loadRadar(); } catch (e) { rad = null; }
  const memes = rad ? rad.pairs.filter((p) => ADDR.test(p.token) && p.token !== ca) : [];
  const calls = [call.balanceOf(ANT, who), call.ethBalance(who)];
  if (ca) calls.push(call.balanceOf(ca, who), call.totalSupply(ca), call.decimals(ca));
  const base = calls.length;
  for (const m of memes) calls.push(call.balanceOf(m.token, who));
  let res;
  try { res = await multicall(calls); }
  catch (e) {
    if (me !== readSeq) return;
    $('[data-banner="err"]').hidden = false; d('err').textContent = 'The Robinhood Chain RPC did not answer (' + e.message + '). Your wallet is fine; the read failed.';
    for (const k of ['bal', 'share', 'est', 'ant', 'eth', 'pawn', 'pawv']) d(k).textContent = '—';
    return;
  }
  if (me !== readSeq || who !== view.addr) return;
  const antBal = units(big(res[0]), 18), eth = units(big(res[1]), 18);
  const antPx = rad && rad.ant ? rad.ant.price : null;
  d('ant').innerHTML = antBal == null ? '—' : esc(F.tok(antBal, 4)) + '<small>ANT</small>';
  d('antp').textContent = antPx != null && antBal != null ? '≈ ' + F.usd(antBal * antPx) + ' at ' + F.price(antPx) + ' per ANT' : 'The Robinhood stock token for Anthropic, PBC';
  d('eth').innerHTML = eth == null ? '—' : esc(F.tok(eth, 5)) + '<small>ETH</small>';

  if (ca) {
    const dec = big(res[4]) != null ? Number(big(res[4])) : 18;
    const bal = units(big(res[2]), dec), sup = units(big(res[3]), dec);
    const share = bal != null && sup ? (bal / sup) * 100 : null;
    d('bal').innerHTML = bal == null ? '—' : esc(F.tok(bal, 2)) + '<small>$ANTPONETTE</small>';
    d('balp').textContent = bal ? 'Held by this address right now' : 'Nothing yet. Buy on Pons from the homepage hero.';
    d('share').textContent = share == null ? '—' : (share >= 0.01 ? share.toFixed(3) : share > 0 ? share.toExponential(2) : '0') + '%';
    d('sharep').textContent = sup ? 'Of ' + F.n(sup, 0) + ' total supply (pools included)' : 'Your balance ÷ total supply';
    const p = await loadPayouts();
    if (me !== readSeq) return;
    const avg = p && !p.example && p.window ? p.window.avgAntLast10 : null;
    if (share == null) { d('est').textContent = '—'; }
    else if (avg == null) { d('est').textContent = 'Soon'; d('estp').textContent = 'Starts after the first Pons payouts. Your share × the average of the last 10.'; }
    else { d('est').innerHTML = '≈ ' + esc(F.tok(avg * share / 100, 6)) + '<small>ANT</small>'; d('estp').textContent = 'Your share × ' + F.tok(avg, 4) + ' ANT (average of the last 10 payouts). Pons decides the real split.'; }
  } else {
    d('bal').textContent = 'At launch'; d('balp').textContent = 'The contract goes live on Pons; this tile switches on by itself.';
    d('share').textContent = '—'; d('sharep').textContent = 'Your balance ÷ total supply, from launch';
    d('est').textContent = '—'; d('estp').textContent = 'From launch: your share × the average of the last 10 Pons payouts.';
  }
  paintPaw(memes, res.slice(base), rad);
}

function paintPaw(memes, res, rad) {
  if (!rad) {
    d('pawn').textContent = '—'; d('pawv').textContent = '—';
    d('pawrows').innerHTML = '<tr><td colspan="8">The ANT Radar did not answer, so the Paw check could not run. <button class="btn btn--sm" type="button" data-act="reload">Try again</button></td></tr>';
    d('pawnote').textContent = ''; return;
  }
  const held = [];
  memes.forEach((m, i) => { const v = big(res[i]); if (v && v > 0n) held.push({ m, raw: v }); });
  // most Pons / Long tokens use 18 decimals; read decimals for the ones held to be exact
  const finish = (decs) => {
    const all = held.map((h, i) => { const bal = units(h.raw, decs[i] ?? 18); return { ...h, bal, usd: h.m.price != null ? bal * h.m.price : null }; });
    const dust = (r) => r.bal < 1e-6 || (r.usd != null && r.usd < 0.01);   // leftovers after a sell
    const rows = all.filter((r) => !dust(r)).sort((a, b) => (b.usd || 0) - (a.usd || 0)), nDust = all.length - rows.length;
    const total = rows.reduce((s, r) => s + (r.usd || 0), 0);
    d('pawn').innerHTML = rows.length + '<small>of ' + memes.length + '</small>';
    d('pawp').textContent = rows.length ? rows.filter((r) => r.m.health === 'Rug watch' || r.m.health === 'Dead').length + ' on Rug watch or Dead' : 'No ANT-paired memes in this wallet';
    d('pawv').textContent = rows.length ? F.usd(total) : '$0';
    d('pawrows').innerHTML = rows.length ? rows.map((r) => `<tr>
      <td><a href="/radar#${esc(r.m.token)}"><b>${esc(r.m.symbol || '?')}</b> <span class="mute">${esc((r.m.name || '').slice(0, 26))}</span></a></td>
      <td class="r num">${esc(F.tok(r.bal, 2))}</td><td class="r num">${esc(F.usd(r.usd))}</td>
      <td class="r num ${F.cls(r.m.chg24)}">${esc(F.pct(r.m.chg24))}</td><td class="r num">${esc(F.usd(r.m.liq))}</td>
      <td class="num">${r.m.top10 != null ? r.m.top10.toFixed(0) + '%' : '—'}</td><td>${chip(r.m.health)}</td>
      <td><a class="jade" href="/radar#${esc(r.m.token)}">Details →</a></td></tr>`).join('')
      : `<tr><td colspan="8">No token from the ANT Radar in this wallet. <a class="jade" href="/radar">Browse the Radar →</a></td></tr>`;
    d('pawnote').textContent = `Checked ${memes.length} ANT-paired tokens${nDust ? ` · ${nDust} dust balance${nDust > 1 ? 's' : ''} under $0.01 hidden` : ''} · Radar updated ${F.ago(rad.updated)} · values use Radar prices, so thin pools can overstate them.`;
  };
  if (!held.length) { finish([]); return; }
  multicall(held.map((h) => call.decimals(h.m.token))).then((r) => finish(r.map((x) => (big(x) != null ? Number(big(x)) : 18)))).catch(() => finish([]));
}

async function paintGame() {
  let best = null, name = null;
  try { best = +localStorage.getItem('an:best') || null; name = localStorage.getItem('an:name'); } catch (e) {}
  d('game').innerHTML = best ? esc(String(best)) + '<small>pts</small>' : 'Not played';
  d('gamep').innerHTML = best ? 'On this device · <a class="jade" href="/game">Play again</a>' : '30 seconds, catch golden ants · <a class="jade" href="/game">Play</a>';
  if (!name) return;
  try {
    const t = await api('/api/game/top', { key: 'app-top', any: true });
    const i = (t.top || []).findIndex((x) => x.name === name);
    if (i >= 0) d('gamep').innerHTML = `#${i + 1} in Top paws this week as ${esc(name)} · <a class="jade" href="/game">Play</a>`;
  } catch (e) {}
}

// ---------------- start ----------------
addEventListener('an:config', () => { if (view.addr) read(); });
setInterval(() => { if (view.addr && document.visibilityState === 'visible') read(); }, 120000);
(async () => {
  paintWallets();
  setTimeout(paintWallets, 600); // late EIP-6963 announcements
  const q = new URLSearchParams(location.search).get('a');
  const restored = await restore();
  if (q && ADDR.test(q) && (!restored || q.toLowerCase() !== window.AW.addr)) { view.addr = q.toLowerCase(); view.mine = false; setUrl(view.addr); }
  show();
})();
