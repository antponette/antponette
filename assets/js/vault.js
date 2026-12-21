/* Antponette · /vault: Cat Vault card + full log, Pons settings check (read live, compared with config.js). */
import { $, esc, F, cfg, ADDR, EXPLORER } from './core.js';
import { mountVault, taxPct } from './money-ui.js';

const root = $('[data-vault]');
mountVault(root, { moves: 25, onData: paint });

function paint(v) {
  // team wallets (config.team); the deployer is the Cat Vault itself
  const tl = $('[data-team-list]');
  const team = (v && v.team && v.team.length ? v.team : (cfg().team || [])).filter((t) => ADDR.test(t.address || ''));
  const vault = cfg().vault;
  if (tl) tl.innerHTML = (ADDR.test(vault || '') ? `<a href="${EXPLORER()}/address/${esc(vault)}" target="_blank" rel="noopener">Deployer = Cat Vault · <span translate="no">${esc(F.short(vault))}</span><span>Explorer ↗</span></a>` : '')
    + team.map((t) => `<a href="${EXPLORER()}/address/${esc(t.address)}" target="_blank" rel="noopener">${esc(t.label || 'Team wallet')} · <span translate="no">${esc(F.short(t.address))}</span><span>Explorer ↗</span></a>`).join('');
  // Pons settings check
  const chipEl = $('[data-vx="chip"]'), list = $('[data-vx="list"]');
  if (!v || !v.set || !v.pons) return;
  const p = v.pons, c = cfg();
  const tx = c.creatorTaxBps, rc = c.feesRecipient || 'creator', qt = c.quote || 'ETH';
  const line = (ok, text, val) => `<li><span class="${ok ? 'jade' : 'dn'}">${ok ? '✓' : '✕'}</span> ${text} <b class="${ok ? '' : 'dn'}">${esc(val)}</b></li>`;
  const okTax = p.creatorTaxBps === tx, okRc = p.recipient === rc, okQ = p.quote === qt;
  const okAll = p.matchesVault && okTax && okRc && okQ;
  list.innerHTML = line(p.matchesVault, 'Pons creator recipient = Cat Vault', p.creatorRecipient ? F.short(p.creatorRecipient) : '—')
    + line(okTax, `Creator tax = ${tx} bps (${taxPct()})`, p.creatorTaxBps != null ? p.creatorTaxBps + ' bps' : '—')
    + line(okRc, 'Fees recipient = Creator', p.recipient || '—')
    + line(okQ, `Quote token = ${esc(qt)}`, p.quote || '—');
  chipEl.textContent = okAll ? '● All match' : '● Mismatch'; chipEl.className = 'chip ' + (okAll ? 'j' : 'chip--rug');
}
