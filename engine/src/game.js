/* ANTPONETTE engine · Catch the ant: server-issued sessions (random id, start time, one submit), sane score caps, weekly Top paws.
   Weeks run Monday 00:00 UTC → Sunday 23:59 UTC. Names: 2–16 letters, digits, space, _ . - (or blank → "anon cat"). */

const GAME = { secs: 30, minElapsed: 28, maxElapsed: 900, maxScore: 260, sessionsPer10m: 40, submitsPer10m: 30 };
const BAD = /(fuck|shit|cunt|nigg|fag|rape|hitler|nazi|porn|sex|kill)/i;

function weekOf(t = nowS()) {
  const mon = Math.floor((t - 4 * DAY) / (7 * DAY)) * 7 * DAY + 4 * DAY;   // 1970-01-01 was a Thursday
  return { key: new Date(mon * 1000).toISOString().slice(0, 10), start: mon, end: mon + 7 * DAY };
}
function cleanName(n) {
  const s = String(n || '').replace(/\s+/g, ' ').trim();
  if (!/^[A-Za-z0-9 _.\-]{2,16}$/.test(s) || BAD.test(s)) return null;
  return s;
}

async function gameSession(env, request) {
  limit('gs|' + clientIp(request), GAME.sessionsPer10m, 600000);
  const id = randHex(16), now = nowS(), ip = await ipHash(request);
  await env.DB.prepare('INSERT INTO sessions (id, ip, started, used) VALUES (?, ?, ?, 0)').bind(id, ip, now).run();
  if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM sessions WHERE started < ?').bind(now - 2 * DAY).run();
  return { id, started: now, seconds: GAME.secs, week: weekOf(now).key };
}

async function gameSubmit(env, request, b) {
  limit('gsub|' + clientIp(request), GAME.submitsPer10m, 600000);
  const id = String(b.id || '');
  if (!/^[0-9a-f]{32}$/.test(id)) throw new E(400, 'bad_session', 'Start a new game first.');
  const s = await env.DB.prepare('SELECT id, ip, started, used FROM sessions WHERE id = ?').bind(id).first();
  if (!s) throw new E(404, 'bad_session', 'That game was not started here. Start a new one.');
  if (s.used) throw new E(409, 'used', 'This game already has a score.');
  const now = nowS(), el = now - s.started;
  if (el < GAME.minElapsed) throw new E(400, 'too_fast', 'A game lasts 30 seconds. Finish it first.');
  if (el > GAME.maxElapsed) throw new E(410, 'expired', 'That game is too old. Start a new one.');
  const score = Number(b.score);
  if (!Number.isInteger(score) || score < 0) throw new E(400, 'bad_score', 'Score must be a whole number.');
  if (score > GAME.maxScore) throw new E(400, 'bad_score', 'That score is beyond what 30 seconds allows.');
  const caught = clampInt(b.caught, 0, 999), rugs = clampInt(b.rugs, 0, 999);
  if (score > caught * 5) throw new E(400, 'bad_score', 'Score and catches do not add up.');
  const name = b.name == null || String(b.name).trim() === '' ? 'anon cat' : cleanName(b.name);
  if (!name) throw new E(400, 'bad_name', 'Names are 2–16 letters, digits, spaces, _ . or -, and polite.');
  const upd = await env.DB.prepare('UPDATE sessions SET used = 1 WHERE id = ? AND used = 0').bind(id).run();
  if (!upd.meta || !upd.meta.changes) throw new E(409, 'used', 'This game already has a score.');
  const wk = weekOf(now);
  await env.DB.prepare('INSERT INTO scores (week, name, score, caught, rugs, at, ip, sid) VALUES (?,?,?,?,?,?,?,?)').bind(wk.key, name, score, caught, rugs, now, s.ip, id).run();
  forget('top:' + wk.key);
  const top = await gameTop(env, wk.key);
  const better = await env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT name, MAX(score) AS best FROM scores WHERE week = ? GROUP BY name) WHERE best > ?').bind(wk.key, score).first();
  return { ok: true, name, score, week: wk.key, rank: (better ? better.n : 0) + 1, top: top.top };
}

async function gameTop(env, weekKey) {
  const wk = weekKey && /^\d{4}-\d{2}-\d{2}$/.test(weekKey) ? { key: weekKey, start: Date.parse(weekKey + 'T00:00:00Z') / 1000 } : weekOf();
  return cached('top:' + wk.key, 15000, async () => {
    const r = await env.DB.prepare('SELECT name, MAX(score) AS score, MIN(at) AS at, COUNT(*) AS games FROM scores WHERE week = ? GROUP BY name ORDER BY score DESC, at ASC LIMIT 10').bind(wk.key).all();
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE week = ?').bind(wk.key).first();
    return { week: wk.key, start: wk.start, end: wk.start + 7 * DAY, games: n ? n.n : 0,
      top: (r.results || []).map((x, i) => ({ rank: i + 1, name: x.name, score: x.score, at: x.at })) };
  });
}
