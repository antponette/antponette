/* Antponette · home page. */
import { $, $$, F, countTo, reduce } from './core.js';
import { mountRadar } from './radar-ui.js';
import { mountPayouts, mountVault, paintVerify } from './money-ui.js';
import { mountGame, mountLeaderboard } from './game.js';

const S = (k) => $(`[data-s="${k}"]`);
function live(d) {
  const a = d.ant || {};
  countTo(S('antPrice'), a.price, (v) => (v == null ? '—' : '$' + v.toFixed(2)));
  const ch = S('antChg'); if (ch) { ch.textContent = ''; }
  countTo(S('antVol'), a.vol24, (v) => F.usd(v));
  countTo(S('tracked'), d.counts ? d.counts.tracked : null, (v) => (v == null ? '—' : String(Math.round(v))));
  countTo(S('rug'), d.counts ? d.counts['Rug watch'] : null, (v) => (v == null ? '—' : String(Math.round(v))));
}
mountRadar($('[data-radar]'), { limit: 6, onData: live });
mountVault($('#vault'), { onData: (v) => { const el = S('vaultAnt'); if (el) el.textContent = v.set ? F.tok(v.ant ?? 0, 2) : '0.00'; }, moves: 4 });
mountPayouts($('[data-pay]'), { rows: 7 });
mountGame($('[data-stage]'), { onPosted: () => lb && lb() });
let lb = null; mountLeaderboard($('[data-lb]'), { n: 6 }).then((f) => (lb = f));
paintVerify();

// 3D coin, lazy
const coinBox = $('[data-coin3d]');
if (coinBox) {
  coinBox.dataset.front = coinBox.dataset.front || '/assets/img/coin-face-1024.jpg';
  new IntersectionObserver((es, io) => {
    if (es[es.length - 1].isIntersecting) { io.disconnect(); import('./coin3d.js').then((m) => m.mountCoin(coinBox)).catch(() => {}); }
  }, { rootMargin: '400px' }).observe(coinBox);
}

// hero: gentle parallax on the portrait + entrance for the copy
const g = window.gsap;
if (g && !reduce) {
  g.from('.rv-h', { y: 18, opacity: 0, duration: .9, ease: 'power3.out', stagger: .08, delay: .35 });
  g.from('.hero__media', { scale: 1.06, opacity: 0, duration: 1.6, ease: 'power2.out' });
  g.from('.live__bar > *', { y: 10, opacity: 0, duration: .7, ease: 'power3.out', stagger: .06, delay: .7 });
  if (window.ScrollTrigger) g.to('.hero__media', { yPercent: 6, scale: 1.04, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: true } });
}
