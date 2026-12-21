/* Antponette · Cat Vault + verify rows (home, /vault, /verify). $ANTPONETTE is paired with ETH; fees recipient = creator → Cat Vault. No holder payouts. */
import { $, $$, esc, F, api, cfg, ADDR, EXPLORER, countTo } from './core.js';

export const taxPct = () => { const b = cfg().creatorTaxBps; return b != null ? (b / 100) + '%' : '—'; };

export async function mountVault(root, opts = {}) {
  if (!root) return null;
  const q = (k) => $(`[data-v="${k}"]`, root);
  let data = null;
  async function load() {
    try {
      data = await api('/api/vault', { key: 'vault' });
      if (q('tax')) q('tax').textContent = taxPct() + ' of each trade';
      if (!data.set) {
        if (q('eth')) q('eth').textContent = '—';
        if (q('addr')) q('addr').textContent = '—';
      } else {
        if (q('eth')) countTo(q('eth'), data.eth, (v) => F.tok(v ?? 0, 4));
        if (q('ant')) q('ant').textContent = data.ant != null ? F.tok(data.ant, 4) + ' ANT' : '—';
        if (q('tok')) q('tok').textContent = data.token != null ? F.n(data.token, 0) : '—';
        if (q('addr')) q('addr').innerHTML = `<a href="${esc(data.explorer)}" target="_blank" rel="noopener">${esc(F.short(data.address))} ↗</a>`;
        if (q('chip')) { q('chip').textContent = '● Public wallet'; q('chip').className = 'chip j'; }
        if (q('log') && opts.log !== false) loadMoves(q('log'), data.address, opts.moves || 4);
      }
      if (opts.onData) opts.onData(data);
    } catch (e) { if (!e.superseded && q('eth')) q('eth').textContent = '—'; }
  }
  addEventListener('an:config', load);
  await load();
  setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
  return () => data;
}

// vault moves: Blockscout v2 from the browser (it answers browsers, not servers). ERC-20 transfers + ETH transactions.
export async function loadMoves(el, address, n = 4) {
  try {
    const B = EXPLORER() + '/api/v2/addresses/' + address;
    const [tt, tx] = await Promise.all([fetch(B + '/token-transfers?type=ERC-20').then((r) => r.ok ? r.json() : { items: [] }), fetch(B + '/transactions').then((r) => r.ok ? r.json() : { items: [] })]);
    const rows = [];
    for (const t of tt.items || []) {
      const dec = +((t.total && t.total.decimals) || (t.token && t.token.decimals) || 18), v = t.total && t.total.value ? Number(t.total.value) / 10 ** dec : null;
      const inbound = (t.to && t.to.hash || '').toLowerCase() === address.toLowerCase();
      rows.push({ at: Date.parse(t.timestamp) / 1000, tx: t.transaction_hash, text: `${inbound ? 'In' : 'Out'} · ${F.tok(v, 4)} ${esc((t.token && t.token.symbol) || '?')}` });
    }
    for (const t of tx.items || []) {
      const v = Number(t.value || 0) / 1e18; if (!v) continue;
      const inbound = (t.to && t.to.hash || '').toLowerCase() === address.toLowerCase();
      rows.push({ at: Date.parse(t.timestamp) / 1000, tx: t.hash, text: `${inbound ? 'In' : 'Out'} · ${F.tok(v, 5)} ETH` });
    }
    rows.sort((a, b) => b.at - a.at);
    el.innerHTML = rows.length ? rows.slice(0, n).map((r) => `<a href="${EXPLORER()}/tx/${esc(r.tx)}" target="_blank" rel="noopener">${r.text}<span>${F.utc(r.at)} ↗</span></a>`).join('')
      : '<div>No moves yet<span>—</span></div>';
  } catch (e) { el.innerHTML = '<div>The explorer did not answer. Open the wallet on the explorer instead.<span>—</span></div>'; }
}

// verify rows ([data-vr] text + [data-vra] action chips) from config.js
export function paintVerify(root = document) {
  const c = cfg(), ex = EXPLORER();
  const set = (k, html, actions) => { const a = $(`[data-vr="${k}"]`, root), b = $(`[data-vra="${k}"]`, root); if (a) a.innerHTML = html; if (b) b.innerHTML = actions || ''; };
  const chips = (addr) => `<a class="chip" href="${ex}/address/${addr}" target="_blank" rel="noopener">Explorer ↗</a><button class="chip" type="button" data-copy="${addr}"><span data-lbl>Copy</span></button>`;
  if (ADDR.test(c.contractAddress || '')) set('token', `<a href="/#top">Shown in the homepage hero</a>`, `<a class="chip" href="${ex}/token/${c.contractAddress}" target="_blank" rel="noopener">Explorer ↗</a><a class="chip" href="https://ponsfamily.com/launchpad/${c.contractAddress}" target="_blank" rel="noopener">Pons ↗</a>`);
  if (ADDR.test(c.vault || '')) { set('vault', esc(c.vault), chips(c.vault)); set('deployer', esc(c.vault) + '<br><small class="mute">Same wallet as the Cat Vault</small>', chips(c.vault)); }
  const team = (c.team || []).filter((t) => ADDR.test(t.address || ''));
  if (team.length) set('team', team.map((t) => `${esc(t.label || 'Team wallet')}: ${esc(t.address)}`).join('<br>'), team.map((t) => `<a class="chip" href="${ex}/address/${t.address}" target="_blank" rel="noopener">${esc((t.label || 'Wallet').split(' ')[0])} ↗</a>`).join(''));
  $$('[data-tax]', root).forEach((el) => { el.textContent = taxPct(); });
  if (c.links && c.links.github) set('gh', esc(c.links.github.replace(/^https?:\/\//, '')), `<a class="chip" href="${esc(c.links.github)}" target="_blank" rel="noopener">GitHub ↗</a>`);
}
addEventListener('an:config', () => paintVerify());
