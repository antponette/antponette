/* Antponette · /radar page. */
import { $, F, countTo } from './core.js';
import { mountRadar } from './radar-ui.js';

const S = (k) => $(`[data-s="${k}"]`);
mountRadar($('[data-radar]'), {
  full: true,
  onData(d) {
    const a = d.ant || {}, c = d.counts || {};
    countTo(S('antPrice'), a.price, (v) => (v == null ? '—' : '$' + v.toFixed(2)));
    S('antChg').textContent = F.pct(a.chg24, 2); S('antChg').className = F.cls(a.chg24);
    countTo(S('antVol'), a.vol24, (v) => F.usd(v));
    countTo(S('tracked'), c.tracked, (v) => String(Math.round(v || 0)));
    S('new24').textContent = c.new24 ?? '—'; S('memeVol').textContent = F.usd(a.memeVol24);
    S('rug').textContent = c['Rug watch'] ?? '—'; S('dead').textContent = c.Dead ?? '—'; S('pay').textContent = c.payingHolders ?? '—';
  },
});
