/* Antponette · /vault: Cat Vault card + full log, Pons settings check, team wallets, Paw payouts. */
import { $, esc, F, cfg, ADDR, EXPLORER } from './core.js';
import { mountVault, mountPayouts } from './money-ui.js';

const root = $('[data-vault]');
mountVault(root, { moves: 25, onData: paint });
mountPayouts($('#payouts'), { rows: 20 });

function paint(v) {
  // team wallets
  const tl = $('[data-team-list]');
  const team = (v && v.team && v.team.length ? v.team : (cfg().team || [])).filter((t) => ADDR.test(t.address || ''));
  if (tl) tl.innerHTML = team.length ? team.map((t) => `<a href="${EXPLORER()}/address/${esc(t.address)}" target="_blank" rel="noopener">${esc(t.label || 'Team wallet')} · <span translate="no">${esc(F.short(t.address))}</span><span>Explorer ↗</span></a>`).join('')
    : '<div>Every dev wallet is published here before launch<span>—</span></div>';
  // Pons settings check (after CA + vault)
  const chipEl = $('[data-vx="chip"]'), list = $('[data-vx="list"]');
  if (!v || !v.set || !v.pons) return;
  const p = v.pons;
  const line = (ok, text, val) => `<li><span class="${ok ? 'jade' : 'dn'}">${ok ? '✓' : '✕'}</span> ${text} <b class="${ok ? '' : 'dn'}">${esc(val)}</b></li>`;
  const tx = cfg().creatorTaxBps;
  const okAll = p.matchesVault && p.creatorTaxBps === tx && p.recipient === 'holders';
  list.innerHTML = line(p.matchesVault, 'Pons creator recipient = Cat Vault', p.creatorRecipient ? F.short(p.creatorRecipient) : '—')
    + line(p.creatorTaxBps === tx, `Creator tax = ${tx} bps (${tx / 100}%)`, p.creatorTaxBps != null ? p.creatorTaxBps + ' bps' : '—')
    + line(p.recipient === 'holders', 'Fees recipient = Holders', p.recipient || '—');
  chipEl.textContent = okAll ? '● All match' : '● Mismatch'; chipEl.className = 'chip ' + (okAll ? 'j' : 'chip--rug');
}
