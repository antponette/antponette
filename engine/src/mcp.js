/* ANTPONETTE engine · MCP server at /api/mcp (alias /mcp): Streamable HTTP, JSON-RPC 2.0, JSON responses, stateless, read-only. */

const MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const RO = { readOnlyHint: true, openWorldHint: true };
const MCP_TOOLS = [
  { name: 'ant_radar', title: 'ANT Radar', annotations: RO,
    description: 'Every token paired with ANT (the Robinhood stock token for Anthropic, PBC) on Robinhood Chain, with liquidity, 24h volume, price change, age, holders and a transparent health read (Hot, Steady, Thin, Quiet, Rug watch, Dead). Method: https://antponette.family/radar#method',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      filter: { type: 'string', enum: ['all', 'new', 'hot', 'steady', 'thin', 'quiet', 'rug_watch', 'dead', 'pons', 'payouts'], description: 'new = pool younger than 24h; pons = launched on Pons; payouts = other ANT-paired Pons tokens whose launch pays their holders in ANT. Default all.' },
      sort: { type: 'string', enum: ['volume', 'liquidity', 'fdv', 'age', 'change', 'holders'], description: 'Default volume (24h).' },
      query: { type: 'string', description: 'Match symbol, name or address prefix' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: '1 to 100. Default 25.' } } } },
  { name: 'pair_health', title: 'Pair health', annotations: RO,
    description: 'Health read for one ANT-paired token or pool, with the exact reasons, every ANT pool it has, Pons settings when it launched on Pons, and links.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['address'], properties: {
      address: { type: 'string', description: 'Token address (0x + 40 hex) or pool id (0x + 40 or 64 hex)' } } } },
  { name: 'ant_price', title: 'ANT price', annotations: RO,
    description: 'ANT stock token on Robinhood Chain: USD price from its deepest USDG pool, 24h volume and liquidity across the ANT/USDG, ANT/WETH and other non-meme legs, plus the 24h volume of ANT-paired memes.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'pons_settings', title: 'Pons launch settings', annotations: RO,
    description: 'Pons launch settings read live from the Pons API for $ANTPONETTE (or any Pons token you pass): protocol, stage, quote token, fees recipient, creator tax and creator recipient. For $ANTPONETTE it also checks them against the site config (quote ETH, fees recipient creator, 2% creator tax to the Cat Vault).',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      token: { type: 'string', description: 'Optional Pons token address. Default $ANTPONETTE.' } } } },
  { name: 'cat_vault', title: 'Cat Vault', annotations: RO,
    description: 'The Cat Vault is the $ANTPONETTE deployer and creator wallet that receives the 2% creator tax. Returns its address, live ETH / ANT / $ANTPONETTE balances read from the chain, and the Pons settings check.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
];
const compactPair = (r) => ({ symbol: r.symbol, name: r.name, token: r.token, pool: r.pool, dex: r.dex, pools: r.pools, age_hours: r.age_h, fdv_usd: r.fdv,
  liquidity_usd: r.liq, volume_24h_usd: r.vol24, change_24h_pct: r.chg24, change_6h_pct: r.chg6, buys_24h: r.buys24, sells_24h: r.sells24, holders: r.holders,
  top10_pct: r.top10, health: r.health, reasons: r.reasons, pons: r.pons, pays_holders_in_ant: r.paysHolders, stale: r.stale });

async function mcpTool(env, ctx, name, a) {
  a = a && typeof a === 'object' ? a : {};
  if (name === 'ant_radar') {
    const snap = await radarSnap(env, ctx);
    const f = a.filter === 'rug_watch' ? 'rug' : a.filter;
    const v = radarView(snap, { filter: f, sort: a.sort, q: a.query, limit: Number.isInteger(a.limit) ? clampInt(a.limit, 1, 100) : 25 });
    return { updated_utc: v.updated ? new Date(v.updated * 1000).toISOString() : null, total: v.total, counts: v.counts, ant: v.ant, pairs: v.pairs.map(compactPair), method: SITE_URL + '/radar#method' };
  }
  if (name === 'pair_health') {
    const d = await pairDetail(env, ctx, a.address);
    return { ...d, pair: d.pair ? compactPair(d.pair) : null, method: SITE_URL + '/radar#method' };
  }
  if (name === 'ant_price') return antView(env, ctx);
  if (name === 'pons_settings' || name === 'paw_payouts') return ponsView(env, a.token);
  if (name === 'cat_vault') return vaultView(env);
  throw new E(400, 'bad_request', 'Unknown tool: ' + name);
}

async function mcpOne(env, ctx, msg) {
  const isNote = !msg || msg.id === undefined, id = isNote ? null : msg.id;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return isNote ? null : bad(-32600, 'Invalid request');
  if (isNote) return null;
  const p = msg.params || {};
  switch (msg.method) {
    case 'initialize':
      return ok({ protocolVersion: MCP_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : MCP_VERSIONS[1], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'antponette', title: 'Antponette · ANT Radar', version: VERSION },
        instructions: 'Read-only data about memes paired with ANT (the Robinhood stock token for Anthropic, PBC) on Robinhood Chain: the ANT Radar with a documented health read and ANT price, plus $ANTPONETTE (a cat meme paired with ETH on Pons): its live Pons settings and the Cat Vault, the creator wallet that receives the 2% creator tax. Numbers come from DexScreener, GeckoTerminal, Pons and the chain; each answer says when it was updated. Health reads are signals from public data, not verdicts.' });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: MCP_TOOLS });
    case 'tools/call': {
      const name = String(p.name || '');
      if (!MCP_TOOLS.some((t) => t.name === name)) return bad(-32602, 'Unknown tool: ' + name);
      try {
        const data = await mcpTool(env, ctx, name, p.arguments);
        return ok({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError: false });
      } catch (e) {
        const m = e instanceof E ? e.message : 'The tool failed. Try again.';
        if (!(e instanceof E)) console.log('mcp tool error', String(e && e.message || e).slice(0, 200));
        return ok({ content: [{ type: 'text', text: m }], isError: true });
      }
    }
    case 'resources/list': return ok({ resources: [] });
    case 'resources/templates/list': return ok({ resourceTemplates: [] });
    case 'prompts/list': return ok({ prompts: [] });
    default: return bad(-32601, 'Method not found: ' + msg.method);
  }
}
async function mcp(env, ctx, request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'DELETE') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET') return J({ error: { message: 'This MCP server answers POST JSON-RPC (Streamable HTTP, JSON responses). No event stream is offered.', code: 'method_not_allowed' } }, 405, { allow: 'POST, OPTIONS' });
  if (request.method !== 'POST') return J({ error: { message: 'POST JSON-RPC to /api/mcp.', code: 'method_not_allowed' } }, 405);
  limit('mcp|' + clientIp(request), 120, 60000);
  const t = await request.text();
  if (t.length > 200000) return J({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large' } }, 413);
  const body = jp(t, undefined);
  if (body === undefined) return J({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  const list = Array.isArray(body) ? body.slice(0, 20) : [body];
  const out = (await Promise.all(list.map((m) => mcpOne(env, ctx, m)))).filter(Boolean);
  const h = {};
  if (list.some((m) => m && m.method === 'initialize')) h['mcp-session-id'] = randHex(16);
  if (!out.length) return new Response(null, { status: 202, headers: { ...CORS, ...h } });
  return J(Array.isArray(body) ? out : out[0], 200, h);
}
