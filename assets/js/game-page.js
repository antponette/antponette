/* Antponette · /game page. */
import { $, esc } from './core.js';
import { mountGame, mountLeaderboard } from './game.js';

let lb = null;
const best = () => { try { return +localStorage.getItem('an:best') || 0; } catch (e) { return 0; } };
const paintBest = () => { const el = $('[data-best]'); if (el) el.textContent = 'Your best on this device: ' + (best() || '—'); };
mountGame($('[data-stage]'), { onEnd: paintBest, onPosted: () => lb && lb() });
mountLeaderboard($('[data-lb]'), { n: 10, onData: (d) => { const w = $('[data-week]'); if (w && d && d.week) w.textContent = esc(d.week); } }).then((f) => (lb = f));
paintBest();
