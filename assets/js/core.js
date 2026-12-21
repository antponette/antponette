/* Antponette · core: config (live-reloaded), links + COMING SOON dialog, hero CA block, formatting, API fetch, motion. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ADDR = /^0x[0-9a-fA-F]{40}$/;
export const cfg = () => window.ANTPONETTE || {};
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EXPLORER = () => cfg().explorer || 'https://robinhoodchain.blockscout.com';
export const ponsUrl = () => { const c = cfg(); return (c.links && c.links.pons) || (ADDR.test(c.contractAddress || '') ? 'https://ponsfamily.com/launchpad/' + c.contractAddress : ''); };

// ---------------- formatting ----------------
const nf = (d) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const F = {
  usd(v, d) {
    if (v == null || !isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return '$' + (v / 1e3).toFixed(1) + 'K';
    if (a >= 1000) return '$' + nf(0).format(v);
    if (a >= 1) return '$' + v.toFixed(d ?? 2);
    if (a === 0) return '$0';
    return '$' + v.toPrecision(3);
  },
  price(v) {
    if (v == null || !isFinite(v)) return '—'; if (v >= 1) return '$' + nf(2).format(v); if (v === 0) return '$0';
    const s = v.toFixed(20), zeros = (s.match(/^0\.(0*)/) || ['', ''])[1].length, digits = s.slice(2 + zeros, 6 + zeros).replace(/0+$/, '') || '0';
    return zeros >= 3 ? '$0.0' + String(zeros).split('').map((d) => '₀₁₂₃₄₅₆₇₈₉'[+d]).join('') + digits : '$' + v.toPrecision(4);
  },
  n(v, d = 2) { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (v / 1e3).toFixed(1) + 'K'; return nf(d).format(v); },
  tok(v, d = 4) { if (v == null || !isFinite(v)) return '—'; if (v === 0) return '0'; const a = Math.abs(v); if (a >= 1e6) return F.n(v); if (a >= 1) return nf(Math.min(d, 2)).format(v); if (a >= 1e-4) return v.toFixed(d); return v.toExponential(2); },
  pct(v, d = 1) { if (v == null || !isFinite(v)) return '—'; return (v > 0 ? '+' : v < 0 ? '−' : '') + nf(d).format(Math.abs(v)) + '%'; },
  cls(v) { return v == null ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : ''; },
  age(h) { if (h == null) return '—'; if (h < 1) return Math.max(1, Math.round(h * 60)) + 'm'; if (h < 48) return Math.round(h) + 'h'; return Math.round(h / 24) + 'd'; },
  ago(t) { if (!t) return '—'; const s = Math.max(0, Date.now() / 1000 - t); if (s < 60) return Math.round(s) + 's ago'; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; return Math.round(s / 86400) + 'd ago'; },
  utc(t, withDate = true) { if (!t) return '—'; const d = new Date(t * 1000); const hm = d.toISOString().slice(11, 16); return withDate ? d.toISOString().slice(5, 10).replace('-', '/') + ' ' + hm + ' UTC' : hm + ' UTC'; },
  short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : '—'; },
};

// ---------------- API (sequence numbers so an old answer never overwrites a newer one) ----------------
const seqs = {};
export async function api(path, opts = {}) {
  const key = opts.key || path;
  const my = (seqs[key] = (seqs[key] || 0) + 1);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), opts.timeout || 15000);
  try {
    const r = await fetch(path, { method: opts.method || 'GET', headers: opts.body ? { 'content-type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctl.signal, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (my !== seqs[key] && !opts.any) throw Object.assign(new Error('superseded'), { superseded: true });
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || 'Request failed (' + r.status + ')'), { status: r.status, retryAfter: +r.headers.get('retry-after') || null, code: j.error && j.error.code });
    return j;
  } finally { clearTimeout(t); }
}

// ---------------- toast / copy ----------------
let toastT;
export function toast(msg) {
  const el = $('[data-toast]'); if (!el) return;
  el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600);
}
export async function copy(text, btn, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  if (btn) { const lbl = btn.querySelector('[data-lbl]') || btn; const old = lbl.textContent; lbl.textContent = label; setTimeout(() => (lbl.textContent = old), 1600); }
}

// ---------------- coming soon + links ----------------
const SOON = {
  x: ['X is coming soon', 'The official X account goes live here. The button switches on by itself.'],
  telegram: ['Telegram is coming soon', 'The official Telegram goes live here. The button switches on by itself.'],
  github: ['GitHub is coming soon', 'The public source repository goes live here. The button switches on by itself.'],
  pons: ['$ANTPONETTE is not live yet', 'The contract address appears in the hero of the homepage at launch, together with the Pons link. Nowhere else.'],
};
function linkOf(k) { const c = cfg(); if (k === 'pons') return ponsUrl(); return (c.links && c.links[k]) || ''; }
export function paintLinks(root = document) {
  for (const a of $$('[data-link]', root)) {
    const u = linkOf(a.dataset.link);
    if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.classList.remove('is-soon'); }
    else { a.href = '#'; a.removeAttribute('target'); a.classList.add('is-soon'); }
  }
}
async function soon(k) {
  await reloadConfig();
  const u = linkOf(k);
  if (u) { window.open(u, '_blank', 'noopener'); return; }
  const d = $('[data-soon]'); if (!d) return;
  const [t, x] = SOON[k] || ['Coming soon', 'This link is not live yet.'];
  $('[data-soon-title]', d).textContent = t; $('[data-soon-text]', d).textContent = x;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-link]');
  if (a && a.classList.contains('is-soon')) { e.preventDefault(); soon(a.dataset.link); }
  if (e.target.closest('[data-soon-close]')) { const d = $('[data-soon]'); d.close ? d.close() : d.removeAttribute('open'); }
  const cc = e.target.closest('[data-copy-code]');
  if (cc) { const pre = cc.closest('.code').querySelector('pre'); copy(pre.innerText, cc); }
  const cp = e.target.closest('[data-copy]');
  if (cp) { e.preventDefault(); copy(cp.dataset.copy, cp); }
});

// ---------------- hero CA block (the only place the CA appears) ----------------
const COPY_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 10.5V3.6C3 3 3.4 2.6 4 2.6h6.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
// Launch-time announcement: from cfg.announceFrom until the CA is set, never before. UTC only.
// ?now=<ISO> fakes the clock for testing, but only off the production hosts.
const PROD_HOSTS = /^(www\.)?antponette\.family$|^antponette\.pages\.dev$/;
const NOW_FAKE = (() => {
  try {
    const q = new URLSearchParams(location.search).get('now');
    if (!q || PROD_HOSTS.test(location.hostname)) return 0;
    const t = Date.parse(q); return isFinite(t) ? t - Date.now() : 0;
  } catch { return 0; }
})();
export const now = () => Date.now() + NOW_FAKE;
const utcHM = (t) => { const d = new Date(t); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
export function launchNote() {
  const c = cfg(); if (ADDR.test(c.contractAddress || '')) return '';
  const at = Date.parse(c.launchAt || ''), from = Date.parse(c.announceFrom || '');
  if (!isFinite(at) || !isFinite(from) || now() < from) return '';
  return `Launches on Pons today at ${utcHM(at)} UTC`;
}
let caTimer = 0;
export function paintCA() {
  const el = $('[data-ca]'); if (!el) return;
  const c = cfg(), ca = c.contractAddress || '';
  clearTimeout(caTimer);
  if (ADDR.test(ca)) {
    if (el.dataset.shown === ca) return;
    el.dataset.shown = ca; el.classList.add('is-live'); el.classList.remove('is-soon');
    el.innerHTML = `<span class="ca__l">CA</span><span class="ca__a" translate="no">${esc(ca)}</span><button class="ca__b" type="button" data-copy="${esc(ca)}" aria-label="Copy contract address">${COPY_SVG}<span data-lbl>Copy</span></button>`;
    return;
  }
  const note = launchNote();
  if (note) {
    if (el.dataset.shown !== 'ann:' + note) {
      el.dataset.shown = 'ann:' + note; el.classList.remove('is-live'); el.classList.add('is-soon');
      el.innerHTML = `<span class="ca__l">CA</span><span class="ca__dot" aria-hidden="true"></span><span class="ca__soon ca__ann">${esc(note)}</span>`;
    }
    return;
  }
  if (el.dataset.shown !== 'soon') {
    el.dataset.shown = 'soon'; el.classList.remove('is-live', 'is-soon');
    el.innerHTML = '<span class="ca__l">CA</span><span class="ca__soon">coming soon</span><span class="ca__b">On Pons at launch</span>';
  }
  // switch to the announcement by itself if the page stays open across announceFrom
  const from = Date.parse(c.announceFrom || '');
  if (isFinite(from) && from > now()) caTimer = setTimeout(paintCA, Math.min(from - now() + 500, 6 * 3600e3));
}

// ---------------- config live reload (15 s while visible, on focus, before COMING SOON) ----------------
let lastCfg = JSON.stringify(cfg());
export function reloadConfig() {
  return new Promise((res) => {
    const s = document.createElement('script');
    s.src = '/config.js?ts=' + Date.now();
    s.onload = s.onerror = () => {
      s.remove();
      const now = JSON.stringify(cfg());
      if (now !== lastCfg) { lastCfg = now; paintLinks(); paintCA(); dispatchEvent(new CustomEvent('an:config', { detail: cfg() })); }
      res();
    };
    document.head.appendChild(s);
  });
}
setInterval(() => { if (document.visibilityState === 'visible') reloadConfig(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reloadConfig(); });

// ---------------- nav sheet ----------------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-burger]');
  const sh = $('[data-sheet]');
  if (b && sh) { const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); sh.hidden = !open; }
  else if (sh && !sh.hidden && !e.target.closest('[data-sheet]')) { sh.hidden = true; const bb = $('[data-burger]'); if (bb) bb.setAttribute('aria-expanded', 'false'); }
});

// ---------------- motion (GSAP + ScrollTrigger, local) ----------------
export function splitLines(el) {
  if (el.dataset.splitDone) return [];
  el.dataset.splitDone = '1';
  const parts = el.innerHTML.split(/<br\s*\/?>/i);
  el.innerHTML = parts.map((p) => `<span class="ln"><span>${p}</span></span>`).join('');
  return $$('.ln > span', el);
}
export function countTo(el, to, fmt, dur = 1.1) {
  if (to == null || !isFinite(to)) { el.textContent = fmt(to); return; }
  const g = window.gsap;
  if (!g || reduce) { el.textContent = fmt(to); return; }
  const from = +(el.dataset.val || 0); el.dataset.val = to;
  const o = { v: from };
  g.to(o, { v: to, duration: dur, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)) });
}
function motion() {
  const g = window.gsap, ST = window.ScrollTrigger;
  if (reduce || !g) { document.documentElement.classList.add('reduce'); return; }
  if (ST) g.registerPlugin(ST);
  for (const h of $$('[data-split]')) {
    const lines = splitLines(h);
    g.from(lines, { yPercent: 105, duration: 1, ease: 'power4.out', stagger: .08, delay: h.closest('.hero') ? .15 : .05 });
  }
  const rv = $$('.rv');
  if (ST && rv.length) {
    ST.batch(rv, { start: 'top 90%', once: true, onEnter: (b) => g.to(b, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', stagger: .07, overwrite: true }) });
    addEventListener('load', () => ST.refresh());
  } else if (rv.length) g.set(rv, { opacity: 1, y: 0 });
}

paintLinks(); paintCA();

// ---------------- living paintings: lazy, after the page has loaded, only when near the viewport ----------------
function living() {
  const els = $$('[data-living]');
  if (!els.length || reduce) return;
  const go = () => {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); import('./living.js').then((m) => m.mountLiving(e.target, e.target.dataset.living)).catch(() => {}); }
    }, { rootMargin: '300px' });
    els.forEach((el) => io.observe(el));
  };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 800));
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
}
living();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', motion); else motion();
window.AN = { cfg, api, F, toast, copy, reloadConfig, paintCA, launchNote };
