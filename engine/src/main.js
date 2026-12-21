/* ANTPONETTE engine · router. Everything outside /api/* (and /mcp) is the static site (env.ASSETS). */

const EDGE = (s) => ({ 'cache-control': `public, max-age=${s}, s-maxage=${s}` });

async function route(request, env, ctx) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/', m = request.method;
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (path === '/api/mcp' || path === '/mcp') return mcp(env, ctx, request);
  limit('api|' + clientIp(request), 240, 60000);
  if (path === '/api/radar' && m === 'GET') {
    const snap = await radarSnap(env, ctx);
    const q = Object.fromEntries(url.searchParams);
    return J(radarView(snap, q), 200, EDGE(15));
  }
  if (path === '/api/radar/suggest' && m === 'POST') return J(await suggestPools(env, request, await readJson(request)));
  if (path.startsWith('/api/pair/') && m === 'GET') return J(await pairDetail(env, ctx, decodeURIComponent(path.slice(10))), 200, EDGE(15));
  if (path === '/api/ant' && m === 'GET') return J(await antView(env, ctx), 200, EDGE(30));
  if ((path === '/api/pons' || path === '/api/payouts') && m === 'GET') return J(await ponsView(env, url.searchParams.get('token')), 200, EDGE(60));   // /api/payouts: old name, same answer
  if (path === '/api/vault' && m === 'GET') return J(await vaultView(env), 200, EDGE(20));
  if (path === '/api/config' && m === 'GET') return J(await publicConfig(env), 200, EDGE(30));
  if (path === '/api/game/session' && m === 'POST') return J(await gameSession(env, request));
  if (path === '/api/game/submit' && m === 'POST') return J(await gameSubmit(env, request, await readJson(request, 4000)));
  if (path === '/api/game/top' && m === 'GET') return J(await gameTop(env, url.searchParams.get('week')), 200, EDGE(10));
  if (path === '/api/status' && m === 'GET') {
    const [log, gtOk, gtBack] = await Promise.all([metaGet(env, 'radar:log'), metaGet(env, 'gt:last_ok'), metaGet(env, 'gt:backoff')]);
    const snap = await radarSnap(env, ctx);
    return J({ ok: true, version: VERSION, radar: { updated: snap ? snap.updated : null, pairs: snap ? snap.pairs.length : 0, lastRefresh: log ? jp(log.v, null) : null },
      geckoterminal: { lastOk: gtOk ? +gtOk.v : null, backoffUntil: gtBack ? +gtBack.v : null }, now: nowS() });
  }
  if (path.startsWith('/api/')) return J({ error: { message: 'No such endpoint. See /docs.', code: 'not_found' } }, 404);
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // after the domain is live: *.pages.dev (production alias only, not hash previews) → canonical host
    if (env.CANONICAL_HOST && url.hostname.endsWith('.pages.dev') && url.hostname.split('.').length === 3) {
      return Response.redirect('https://' + env.CANONICAL_HOST + url.pathname + url.search, 301);
    }
    if (url.pathname.startsWith('/api/') || url.pathname === '/mcp') {
      try { return (await route(request, env, ctx)) || J({ error: { message: 'Not found', code: 'not_found' } }, 404); }
      catch (e) { return errorResponse(e); }
    }
    const res = await env.ASSETS.fetch(request);
    const dev = url.hostname.endsWith('.pages.dev') && !res.headers.get('x-robots-tag');   // hash previews etc. are never indexed
    const cc = res.headers.get('cache-control') || 'public, max-age=0, must-revalidate';
    const html = (res.headers.get('content-type') || '').startsWith('text/html') && !/no-transform/.test(cc);
    if (dev || html) {
      const r2 = new Response(res.body, res);
      if (dev) r2.headers.set('X-Robots-Tag', 'noindex');
      // no-transform on pages: the zone must not inject scripts (analytics beacon) that the strict CSP would block anyway
      if (html) r2.headers.set('Cache-Control', cc + ', no-transform');
      return r2;
    }
    return res;
  },
};
