/* ANTPONETTE engine · Paw payouts (Pons holder payouts in ANT), the Cat Vault (creator wallet, RPC balances), ANT price, public config. */

async function payoutsView(env, tokenArg) {
  const c = await cfg(env);
  let addr = c.ca || EXAMPLE_PONS, example = !c.ca;
  if (tokenArg) {
    const t = lowAddr(tokenArg);
    if (!t) throw new E(400, 'bad_address', 'token must be 0x + 40 hex.');
    addr = t; example = !c.ca && t === EXAMPLE_PONS;
    if (c.ca && t === c.ca) example = false;
  }
  return cached('payouts:' + addr, 90000, async () => {
    const [l, p] = await Promise.all([ponsLaunch(addr), ponsPayouts(addr)]);
    const key = 'payouts:' + addr;
    if (!l) {
      const old = await metaGet(env, key);
      if (old) return { ...jp(old.v, {}), stale: true };
      if (c.ca && addr === c.ca) return { example: false, pending: true, token: { address: addr }, note: 'Pons has not indexed this token yet. Payouts appear here as soon as it does.' };
      throw new E(404, 'not_found', 'Pons does not know this token.');
    }
    const recent = (p || []).filter((x) => x.to === 'holders');
    const now = nowS();
    const last24 = recent.filter((x) => x.at && now - x.at < DAY);
    const last10 = recent.slice(0, 10);
    const avg = last10.length ? last10.reduce((a, x) => a + (x.ant || 0), 0) / last10.length : null;
    let gaps = [];
    for (let i = 1; i < Math.min(recent.length, 21); i++) if (recent[i - 1].at && recent[i].at) gaps.push(recent[i - 1].at - recent[i].at);
    gaps = gaps.filter((g) => g > 0).sort((a, b) => a - b);
    const v = {
      example, label: example ? 'EXAMPLE — how Pons holder payouts look (Clawd)' : null,
      token: { address: addr, name: l.name, symbol: l.symbol, stage: l.stage, quote: l.quote, supply: l.supply, created: l.created, deployer: l.deployer },
      settings: { recipient: l.fees.recipient, creatorTaxBps: l.creatorTaxBps, creatorRecipient: l.fees.creatorRecipient, distributor: l.fees.distributor },
      totals: { payouts: l.fees.payouts, distributedAnt: l.quote === 'ANT' ? l.fees.distributedQuote : null, distributedQuote: l.fees.distributedQuote,
        lastPayoutAt: l.fees.lastPayoutAt, antUsd: l.quote === 'ANT' ? l.quoteUsd : null },
      window: { last24hCount: last24.length, last24hAnt: sig(last24.reduce((a, x) => a + (x.ant || 0), 0), 6), avgAntLast10: sig(avg, 6),
        medianGapSec: gaps.length ? gaps[Math.floor(gaps.length / 2)] : null },
      recent: recent.slice(0, 20).map((x) => ({ ant: sig(x.ant, 6), usd: r2(x.usd), at: x.at, tx: x.tx })),
      source: 'ponsfamily.com/api/launches/' + addr, updated: now,
    };
    try { await metaSet(env, key, JSON.stringify(v)); } catch (e) {}
    return v;
  });
}

async function vaultView(env) {
  const c = await cfg(env);
  const team = c.team.map((t) => ({ ...t, explorer: `${EXPLORER}/address/${t.address}` }));
  if (!c.vault) return { set: false, address: null, team, note: 'The Cat Vault address is published here before launch.' };
  return cached('vault', 30000, async () => {
    const calls = [{ method: 'eth_getBalance', params: [c.vault, 'latest'] }, balCall(ANT, c.vault)];
    if (c.ca) calls.push(balCall(c.ca, c.vault), { method: 'eth_call', params: [{ to: c.ca, data: '0x18160ddd' }, 'latest'] });
    const r = await rpc(calls);
    const out = { set: true, address: c.vault, explorer: `${EXPLORER}/address/${c.vault}`, eth: sig(units(hexBig(r[0])), 8), ant: sig(units(hexBig(r[1])), 8),
      token: c.ca ? sig(units(hexBig(r[2])), 10) : null, tokenSupply: c.ca ? sig(units(hexBig(r[3])), 12) : null, team, updated: nowS() };
    if (c.ca) {
      try {
        const l = await cached('ponsl:' + c.ca, 120000, () => ponsLaunch(c.ca));
        if (l) out.pons = { creatorRecipient: l.fees.creatorRecipient, creatorTaxBps: l.creatorTaxBps, recipient: l.fees.recipient, matchesVault: l.fees.creatorRecipient === c.vault };
      } catch (e) {}
    }
    return out;
  });
}

async function antView(env, ctx) {
  const snap = await radarSnap(env, ctx);
  if (!snap) throw new E(503, 'warming_up', 'Warming up. Try again in a minute.', { retryAfter: 30 });
  return { ...snap.ant, symbol: 'ANT', name: 'Anthropic, PBC Class A Common Stock • Robinhood Token', decimals: 18,
    note: 'ANT is the Robinhood stock token for Anthropic, PBC on Robinhood Chain. Robinhood\'s own terms describe what it represents.',
    pairsTracked: snap.counts.tracked, updated: snap.updated };
}

async function publicConfig(env) {
  const c = await cfg(env);
  return { chainId: CHAIN_ID, token: c.ca, buy: c.ca ? 'https://ponsfamily.com/launchpad/' + c.ca : null, vault: c.vault, team: c.team, ant: ANT,
    example: { payouts: EXAMPLE_PONS }, explorer: EXPLORER, version: VERSION };
}
