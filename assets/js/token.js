/* Antponette · /token: lazy three.js coin in the header. */
import { $ } from './core.js';
const box = $('[data-coin3d]');
if (box) {
  const go = () => import('./coin3d.js').then((m) => m.mountCoin(box)).catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 600);
}
