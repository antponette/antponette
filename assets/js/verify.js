/* Antponette · /verify: addresses (from config.js), Pons settings read live, curl list. */
import { $, $$, esc, F, api, cfg, ADDR, EXPLORER } from './core.js';
import { paintVerify } from './money-ui.js';

paintVerify();
const host = location.origin;
const ex = '0x3ddeea73a656cb789d5cd70f292071b14e9d8579';
const CURLS = [
  ['ANT Radar · every ANT-paired meme', `curl -s "${host}/api/radar?limit=20&sort=volume"`],
  ['One token or pool', `curl -s "${host}/api/pair/0x<token or pool address>"`],
  ['ANT price and volume', `curl -s "${host}/api/ant"`],
  ['Paw payouts (Pons)', `curl -s "${host}/api/payouts"`],
  ['Cat Vault balance', `curl -s "${host}/api/vault"`],
  ['Public config', `curl -s "${host}/api/config"`],
  ['Top paws this week', `curl -s "${host}/api/game/top"`],
  ['Engine status', `curl -s "${host}/api/status"`],
  ['MCP · list tools', `curl -s -X POST "${host}/api/mcp" -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`],
  ['MCP · call a tool', `curl -s -X POST "${host}/api/mcp" -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\\n  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"ant_radar","arguments":{"filter":"hot","limit":5}}}'`],
];
$('[data-curls]').innerHTML = CURLS.map(([t, c]) => `<div class="code"><div class="code__bar"><span>${esc(t)}</span><button class="copy" type="button" data-copy-code>Copy</button></div><pre><code>${esc(c)}</code></pre></div>`).join('');

const P = (k) => $(`[data-ps="${k}"]`);
const ok = (k, good, txt) => { const el = P(k); if (!el) return; el.className = good == null ? 'mute' : good ? 'jade' : 'dn'; el.textContent = good == null ? (txt || '') : good ? '✓ ' + (txt || 'as set') : '✕ ' + (txt || 'differs'); };
async function pons() {
  try {
    const d = await api('/api/payouts', { key: 'v-pons' });
    const s = d.settings || {}, t = d.token || {}, tot = d.totals || {};
    P('ex').hidden = !d.example; P('note').hidden = !d.example;
    P('title').textContent = d.example ? 'Pons launch settings · example token' : 'Pons launch settings · $ANTPONETTE';
    if (d.pending) { P('src').textContent = 'Pons has not indexed $ANTPONETTE yet. This fills in as soon as it does.'; return; }
    P('recipient').textContent = s.recipient || '—'; ok('recipientOk', s.recipient ? s.recipient === 'holders' : null, 'expected: holders');
    P('tax').textContent = s.creatorTaxBps != null ? s.creatorTaxBps + ' bps (' + (s.creatorTaxBps / 100) + '%)' : '—';
    const tx = cfg().creatorTaxBps;
    if (d.example) ok('taxOk', null, `$ANTPONETTE: ${tx} bps`); else ok('taxOk', s.creatorTaxBps === tx, `expected: ${tx} bps`);
    P('quote').textContent = t.quote || '—'; ok('quoteOk', t.quote ? t.quote === 'ANT' : null, 'expected: ANT');
    P('creator').innerHTML = s.creatorRecipient ? `<a class="jade" href="${EXPLORER()}/address/${esc(s.creatorRecipient)}" target="_blank" rel="noopener">${esc(F.short(s.creatorRecipient))} ↗</a>` : '—';
    const v = cfg().vault;
    if (d.example) ok('creatorOk', null, 'example token'); else ok('creatorOk', ADDR.test(v || '') && s.creatorRecipient ? s.creatorRecipient.toLowerCase() === v.toLowerCase() : null, 'expected: Cat Vault');
    P('payouts').textContent = tot.payouts != null ? F.n(tot.payouts, 0) + (tot.distributedAnt != null ? ' · ' + F.tok(tot.distributedAnt, 2) + ' ANT' : '') : '—';
    P('stage').textContent = t.stage || '—';
    P('src').innerHTML = `Source: <a class="jade" href="https://ponsfamily.com/api/launches/${esc(t.address || ex)}" target="_blank" rel="noopener">ponsfamily.com/api/launches/${esc(F.short(t.address || ex))} ↗</a> · read ${F.ago(d.updated)}`;
    // distributor row
    const dr = $('[data-vr="dist"]'), da = $('[data-vra="dist"]');
    if (s.distributor && ADDR.test(s.distributor) && !d.example) {
      dr.textContent = s.distributor; dr.classList.remove('soon');
      da.innerHTML = `<a class="chip" href="${EXPLORER()}/address/${esc(s.distributor)}" target="_blank" rel="noopener">Explorer ↗</a>`;
    }
  } catch (e) { if (!e.superseded) P('src').textContent = 'Pons did not answer: ' + e.message; }
}
pons();
addEventListener('an:config', () => { paintVerify(); pons(); });
