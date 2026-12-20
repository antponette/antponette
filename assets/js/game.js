/* Antponette · Catch the ant. 30 s canvas game: golden ants +1, jade ants +5, rugs −3 (and a short stun).
   Server session (/api/game/session) → play → /api/game/submit. Fixed 60 Hz simulation, drawn at the display rate. */
import { $, esc, api, F, reduce } from './core.js';

const LEN = 30, STEP = 1 / 60;
const NAME_KEY = 'an:name', BEST_KEY = 'an:best';

function drawAnt(c, x, y, s, rot, jade, t) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  const body = c.createLinearGradient(-6, -14, 6, 14);
  if (jade) { body.addColorStop(0, '#f4fff9'); body.addColorStop(.45, '#8fe3bf'); body.addColorStop(1, '#2f5e4c'); }
  else { body.addColorStop(0, '#ffe9b0'); body.addColorStop(.45, '#cfa451'); body.addColorStop(1, '#6b4f1c'); }
  c.strokeStyle = jade ? '#9fe9c9' : '#d8b062'; c.lineWidth = 1.1; c.lineCap = 'round';
  const wig = Math.sin(t * 18) * .25;
  for (const sd of [-1, 1]) for (let i = -1; i <= 1; i++) {   // six legs
    c.beginPath(); c.moveTo(0, i * 4); c.lineTo(sd * 7, i * 4 - 2 + (i === 0 ? wig * 4 * sd : 0)); c.lineTo(sd * 10, i * 5 + 3 + wig * 2 * i); c.stroke();
  }
  c.beginPath(); c.moveTo(-1.5, -9); c.quadraticCurveTo(-5, -16, -8, -17 + wig * 2); c.moveTo(1.5, -9); c.quadraticCurveTo(5, -16, 8, -17 - wig * 2); c.stroke();  // antennae
  c.fillStyle = body;
  c.beginPath(); c.ellipse(0, -7, 3.2, 3, 0, 0, 7); c.fill();       // head
  c.beginPath(); c.ellipse(0, -1, 2.6, 3.6, 0, 0, 7); c.fill();     // thorax
  c.beginPath(); c.ellipse(0, 7, 4.6, 6, 0, 0, 7); c.fill();        // abdomen
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-1.5, 5, 1.3, 2.2, -.3, 0, 7); c.fill();
  c.restore();
}
function drawRug(c, x, y, s, rot) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  c.fillStyle = '#a8322a'; c.fillRect(-13, -9, 26, 18);
  c.strokeStyle = '#e8b15a'; c.lineWidth = 1.2; c.strokeRect(-10.5, -6.5, 21, 13);
  c.fillStyle = '#e8b15a'; c.beginPath(); c.moveTo(0, -4); c.lineTo(5, 0); c.lineTo(0, 4); c.lineTo(-5, 0); c.closePath(); c.fill();
  c.strokeStyle = '#d9c7a0'; c.lineWidth = .9;
  for (let i = -8; i <= 8; i += 2.6) { c.beginPath(); c.moveTo(-13, i * .9); c.lineTo(-16, i * .9); c.moveTo(13, i * .9); c.lineTo(16, i * .9); c.stroke(); }
  c.restore();
}
function drawPaw(c, x, y, w, stun, t) {
  c.save(); c.translate(x, y);
  // velvet sleeve + lace cuff
  const sl = c.createLinearGradient(0, -10, 0, 80); sl.addColorStop(0, '#26262b'); sl.addColorStop(1, '#0e0e10');
  c.fillStyle = sl; c.beginPath(); c.moveTo(-w * .42, 80); c.lineTo(-w * .36, 8); c.quadraticCurveTo(0, -4, w * .36, 8); c.lineTo(w * .42, 80); c.fill();
  c.fillStyle = '#efe9df';
  for (let i = -5; i <= 5; i++) { c.beginPath(); c.arc(i * w * .07, 6 + Math.sin(i + t * 2) * .6, w * .055, Math.PI, 0); c.fill(); }
  // paw
  const pg = c.createRadialGradient(-6, -18, 2, 0, -10, w * .4); pg.addColorStop(0, stun ? '#d9a39b' : '#b9b4ad'); pg.addColorStop(1, stun ? '#7c4a44' : '#5d5955');
  c.fillStyle = pg; c.beginPath(); c.ellipse(0, -8, w * .3, w * .2, 0, 0, 7); c.fill();
  c.fillStyle = '#2c2a28'; c.globalAlpha = .5;
  for (const k of [-1, 0, 1]) { c.beginPath(); c.ellipse(k * w * .1, -14, 1.2, 5, k * .2, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.fillStyle = '#e7b3b0';
  for (const k of [-1.5, -.5, .5, 1.5]) { c.beginPath(); c.ellipse(k * w * .085, -w * .19, w * .035, w * .04, 0, 0, 7); c.fill(); }
  c.restore();
}

export function mountGame(stage, opts = {}) {
  if (!stage) return;
  stage.innerHTML = `<canvas aria-label="Catch the ant game"></canvas>
    <div class="stage__hud"><span>SCORE <b data-g="score">000</b></span><span data-g="time">0:30</span></div>
    <div class="stage__over" data-g="over"><div>
      <h3 data-g="title">Catch the ant</h3><p data-g="sub">Move with your mouse or finger. Golden ants +1, jade ants +5, rugs −3.</p>
      <div data-g="form" hidden class="stage__form"><input class="inp" data-g="name" maxlength="16" placeholder="Your name for Top paws" aria-label="Name for the leaderboard"><button class="btn btn--j" type="button" data-g="submit">Post score</button></div>
      <p class="fine" data-g="msg" style="margin-top:10px"></p>
      <div class="cta" style="justify-content:center;margin-top:14px"><button class="btn btn--j btn--lg" type="button" data-g="play">Play ▸</button></div>
    </div></div>`;
  const cv = stage.querySelector('canvas'), c = cv.getContext('2d');
  const g = (k) => stage.querySelector(`[data-g="${k}"]`);
  let W = 0, H = 0, dpr = 1;
  const S = { mode: 'idle', t: 0, score: 0, caught: 0, rugs: 0, items: [], px: .5, tx: .5, stun: 0, spawn: 0, session: null, acc: 0, last: 0, fx: [], posted: false };
  function size() { const r = stage.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  size(); addEventListener('resize', size);
  const setX = (clientX) => { const r = stage.getBoundingClientRect(); S.tx = Math.max(.06, Math.min(.94, (clientX - r.left) / r.width)); };
  stage.addEventListener('pointermove', (e) => setX(e.clientX));
  stage.addEventListener('pointerdown', (e) => { setX(e.clientX); });
  stage.addEventListener('touchmove', (e) => { if (S.mode === 'play') e.preventDefault(); }, { passive: false });
  addEventListener('keydown', (e) => { if (S.mode !== 'play') return; if (e.key === 'ArrowLeft') S.tx = Math.max(.06, S.tx - .08); if (e.key === 'ArrowRight') S.tx = Math.min(.94, S.tx + .08); });

  function spawn() {
    const p = S.t / LEN, r = Math.random();
    const kind = r < .2 + p * .08 ? 'rug' : r < .29 + p * .06 ? 'jade' : 'gold';
    S.items.push({ kind, x: .06 + Math.random() * .88, y: -.05, vy: (.28 + Math.random() * .16 + p * .28) * (kind === 'jade' ? 1.25 : 1), rot: Math.random() * 6.28, vr: (Math.random() - .5) * 3, sway: Math.random() * 6.28 });
  }
  function step(dt) {
    S.t += dt;
    S.px += (S.tx - S.px) * Math.min(1, dt * (S.stun > 0 ? 3 : 14));
    S.stun = Math.max(0, S.stun - dt);
    S.spawn -= dt;
    if (S.spawn <= 0) { spawn(); S.spawn = Math.max(.34, .78 - S.t * .014) * (.75 + Math.random() * .5); }
    const pawY = (H - 44) / H, reach = Math.max(.07, 60 / W);
    for (const it of S.items) {
      it.y += it.vy * dt; it.rot += it.vr * dt; it.sway += dt * 2; it.x += Math.sin(it.sway) * .02 * dt;
      if (!it.done && it.y > pawY - .05 && it.y < pawY + .03 && Math.abs(it.x - S.px) < reach) {
        it.done = true;
        if (it.kind === 'rug') { S.score = Math.max(0, S.score - 3); S.rugs++; S.stun = .55; S.fx.push({ x: it.x, y: it.y, txt: '−3', col: '#ff7a6b', t: 0 }); }
        else { const v = it.kind === 'jade' ? 5 : 1; S.score += v; S.caught++; S.fx.push({ x: it.x, y: it.y, txt: '+' + v, col: it.kind === 'jade' ? '#8fe3bf' : '#e9c98a', t: 0 }); }
      }
    }
    S.items = S.items.filter((it) => !it.done && it.y < 1.1);
    for (const f of S.fx) f.t += dt; S.fx = S.fx.filter((f) => f.t < .8);
    if (S.t >= LEN) end();
  }
  function draw(time) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    // floor glow
    const gl = c.createRadialGradient(W / 2, H, 10, W / 2, H, H * .8); gl.addColorStop(0, 'rgba(143,227,191,.10)'); gl.addColorStop(1, 'rgba(143,227,191,0)');
    c.fillStyle = gl; c.fillRect(0, 0, W, H);
    const sc = Math.max(.9, Math.min(1.35, W / 600));
    for (const it of S.items) {
      const x = it.x * W, y = it.y * H;
      if (it.kind === 'rug') drawRug(c, x, y, sc, it.rot * .4);
      else { c.save(); c.shadowColor = it.kind === 'jade' ? 'rgba(143,227,191,.6)' : 'rgba(207,174,103,.55)'; c.shadowBlur = 14; drawAnt(c, x, y, sc * (it.kind === 'jade' ? 1.15 : 1), it.rot * .3 + Math.PI, it.kind === 'jade', time); c.restore(); }
    }
    drawPaw(c, S.px * W, H - 30, Math.min(170, W * .3), S.stun > 0, time);
    c.font = '600 18px "Geist Mono", monospace'; c.textAlign = 'center';
    for (const f of S.fx) { c.globalAlpha = 1 - f.t / .8; c.fillStyle = f.col; c.fillText(f.txt, f.x * W, f.y * H - 20 - f.t * 40); }
    c.globalAlpha = 1;
    if (S.stun > 0) { c.fillStyle = `rgba(255,122,107,${S.stun * .18})`; c.fillRect(0, 0, W, H); }
  }
  function hud() { g('score').textContent = String(S.score).padStart(3, '0'); const left = Math.max(0, Math.ceil(LEN - S.t)); g('time').textContent = '0:' + String(left).padStart(2, '0'); }
  function loop(ts) {
    if (S.mode !== 'play') return;
    const now = ts / 1000; let dt = Math.min(.25, now - (S.last || now)); S.last = now; S.acc += dt;
    while (S.acc >= STEP && S.mode === 'play') { step(STEP); S.acc -= STEP; }
    draw(now); hud();
    if (S.mode === 'play') requestAnimationFrame(loop);
  }
  async function play() {
    g('play').disabled = true; g('msg').textContent = '';
    S.session = null; S.posted = false;
    try { S.session = await api('/api/game/session', { method: 'POST', body: {}, key: 'gs' }); }
    catch (e) { g('msg').textContent = 'Playing offline: ' + e.message + ' Scores from this game cannot be posted.'; }
    Object.assign(S, { mode: 'play', t: 0, score: 0, caught: 0, rugs: 0, items: [], fx: [], stun: 0, spawn: .2, acc: 0, last: 0 });
    g('over').hidden = true; g('play').disabled = false;
    requestAnimationFrame(loop);
  }
  function end() {
    S.mode = 'over';
    const best = Math.max(+localStorage.getItem(BEST_KEY) || 0, S.score); localStorage.setItem(BEST_KEY, best);
    g('title').textContent = S.score + (S.score === 1 ? ' ant' : ' ants');
    g('sub').textContent = `Caught ${S.caught}, hit ${S.rugs} rug${S.rugs === 1 ? '' : 's'}. Your best: ${best}.`;
    g('form').hidden = !S.session; g('name').value = localStorage.getItem(NAME_KEY) || '';
    g('play').textContent = 'Play again ▸';
    g('over').hidden = false;
    if (opts.onEnd) opts.onEnd(S.score);
  }
  async function submit() {
    if (!S.session || S.posted) return;
    const name = g('name').value.trim();
    g('submit').disabled = true; g('msg').textContent = 'Posting…';
    try {
      const r = await api('/api/game/submit', { method: 'POST', body: { id: S.session.id, score: S.score, caught: S.caught, rugs: S.rugs, name }, key: 'gsub' });
      S.posted = true; if (name) localStorage.setItem(NAME_KEY, r.name);
      g('msg').textContent = `Posted as ${r.name}: #${r.rank} this week (week of ${r.week}, UTC).`; g('form').hidden = true;
      if (opts.onPosted) opts.onPosted(r);
    } catch (e) { g('msg').textContent = e.message; }
    g('submit').disabled = false;
  }
  g('play').addEventListener('click', play);
  g('submit').addEventListener('click', submit);
  g('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  // idle scene: a few ants drifting behind the title
  const idle = { items: Array.from({ length: 7 }, (_, i) => ({ kind: i === 3 ? 'jade' : i === 5 ? 'rug' : 'gold', x: .1 + i * .13, y: .2 + (i % 3) * .22, rot: i, vr: .3 })) };
  let idleOn = true;
  function idleLoop(ts) {
    if (S.mode === 'play' || !idleOn) return;
    const t = ts / 1000;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    for (const it of idle.items) { const y = (it.y + Math.sin(t * .6 + it.rot) * .02) * H, x = it.x * W; if (it.kind === 'rug') drawRug(c, x, y, 1, Math.sin(t + it.rot) * .2); else drawAnt(c, x, y, 1.1, Math.sin(t * .8 + it.rot) * .5 + Math.PI, it.kind === 'jade', reduce ? 0 : t); }
    drawPaw(c, W / 2, H - 30, Math.min(170, W * .3), false, t);
    if (!reduce && S.mode !== 'over') requestAnimationFrame(idleLoop);
  }
  new IntersectionObserver((es) => { const e = es[es.length - 1]; idleOn = e.isIntersecting; if (idleOn && S.mode === 'idle') requestAnimationFrame(idleLoop); }).observe(stage);
}

export async function mountLeaderboard(el, opts = {}) {
  if (!el) return;
  async function load() {
    try {
      const d = await api('/api/game/top', { key: 'top' });
      const me = localStorage.getItem(NAME_KEY);
      const rows = d.top || [];
      el.innerHTML = rows.length ? rows.slice(0, opts.n || 10).map((r) => `<div><span class="r">${String(r.rank).padStart(2, '0')}</span><span class="nm ${r.name === me ? 'me' : ''}">${esc(r.name)}</span><span class="sc">${String(r.score).padStart(3, '0')}</span></div>`).join('')
        : '<div><span class="r">01</span><span class="nm mute" style="white-space:normal">No scores yet this week. Be the first paw.</span><span class="sc">—</span></div>';
      if (opts.onData) opts.onData(d);
    } catch (e) { el.innerHTML = `<div><span class="nm mute">Leaderboard unavailable: ${esc(e.message)}</span></div>`; }
  }
  await load();
  setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
  return load;
}
