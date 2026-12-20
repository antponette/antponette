/* Antponette · docs: highlight the current section in "On this page". */
import { $$ } from './core.js';

const links = $$('.dtoc a');
if (links.length && 'IntersectionObserver' in window) {
  const map = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { links.forEach((a) => a.classList.remove('on')); const a = map.get(e.target.id); if (a) a.classList.add('on'); }
  }, { rootMargin: '-20% 0px -70% 0px' });
  for (const id of map.keys()) { const h = document.getElementById(id); if (h) io.observe(h); }
}
