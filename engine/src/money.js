/* ANTPONETTE engine · Pons launch settings (read live), the Cat Vault (creator wallet, RPC balances), ANT price, public config.
   $ANTPONETTE launched on Pons paired with ETH, fees recipient = creator: the 2% creator tax goes to the Cat Vault. No holder payouts. */

const pct = (bps) => (bps == null ? null : bps / 100);
function expectedOf(c) { return { recipient: c.feesRecipient, creatorTaxBps: c.taxBps, quote: c.quote, creatorRecipient: c.vault }; }

async function ponsView(env, tokenArg) {
  const c = await cfg(env);
  let addr = c.ca;
  if (tokenArg) {
    const t = lowAddr(tokenArg);
    if (!t) throw new E(400, 'bad_address', 'token must be 0x + 40 hex.');
    addr = t;
  }
  if (!addr) throw new E(404, 'not_found', 'No token set yet.');
  const ours = !!c.ca && addr === c.ca;
  return cached('pons:' + addr, 90000, async () => {
    const key = 'pons:' + addr;
    const l = await ponsLaunch(addr);
    if (!l) {
      const old = await metaGet(env, key);
      if (old) return { ...jp(old.v, {}), stale: true };
      if (ours) return { ours, pending: true, token: { address: addr }, note: 'Pons did not answer. Try again in a minute.' };
      throw new E(404, 'not_found', 'Pons does not know this token.');
    }
    const settings = { recipient: l.fees.recipient, creatorTaxBps: l.creatorTaxBps, creatorTaxPct: pct(l.creatorTaxBps), creatorRecipient: l.fees.creatorRecipient, distributor: l.fees.distributor };
    const v = {
      ours,
      token: { address: addr, name: l.name, symbol: l.symbol, protocol: l.protocol, stage: l.stage, quote: l.quote, priceUsd: l.priceUsd, supply: l.supply, created: l.created, deployer: l.deployer },
      settings,
      holderPayouts: l.fees.recipient === 'holders',
      totals: { payouts: l.fees.payouts, distributedQuote: l.fees.distributedQuote, lastPayoutAt: l.fees.lastPayoutAt },
      source: 'ponsfamily.com/api/launches/' + addr, updated: nowS(),
    };
    if (ours) {
      const ex = expectedOf(c);
      v.expected = ex;
      v.checks = {
        recipient: ex.recipient ? settings.recipient === ex.recipient : null,
        creatorTaxBps: ex.creatorTaxBps != null ? settings.creatorTaxBps === ex.creatorTaxBps : null,
        quote: ex.quote ? l.quote === ex.quote : null,
        creatorRecipient: ex.creatorRecipient ? settings.creatorRecipient === ex.creatorRecipient : null,
      };
      v.note = settings.recipient === 'creator'
        ? 'Fees recipient is creator: the ' + pct(settings.creatorTaxBps) + '% creator tax goes to the Cat Vault (' + settings.creatorRecipient + '). There is no holder distributor and there are no holder payouts.'
        : 'Read live from Pons.';
    }
    try { await metaSet(env, key, JSON.stringify(v)); } catch (e) {}
    return v;
  });
}

async function vaultView(env) {
  const c = await cfg(env);
  const team = c.team.map((t) => ({ ...t, explorer: EXPLORER + '/address/' + t.address }));
  if (!c.vault) return { set: false, address: null, team, note: 'The Cat Vault address is not set.' };
  return cached('vault', 30000, async () => {
    const calls = [{ method: 'eth_getBalance', params: [c.vault, 'latest'] }, balCall(ANT, c.vault)];
    if (c.ca) calls.push(balCall(c.ca, c.vault), { method: 'eth_call', params: [{ to: c.ca, data: '0x18160ddd' }, 'latest'] });
    const r = await rpc(calls);
    const out = { set: true, address: c.vault, explorer: EXPLORER + '/address/' + c.vault, eth: sig(units(hexBig(r[0])), 8), ant: sig(units(hexBig(r[1])), 8),
      token: c.ca ? sig(units(hexBig(r[2])), 10) : null, tokenSupply: c.ca ? sig(units(hexBig(r[3])), 12) : null,
      role: 'Deployer and Pons creator recipient of $' + SYMBOL, creatorTaxBps: c.taxBps, creatorTaxPct: pct(c.taxBps), feesRecipient: c.feesRecipient, quote: c.quote,
      note: 'The Cat Vault receives the ' + pct(c.taxBps) + '% creator tax on $' + SYMBOL + ' trades. It is the project\'s own wallet. There are no holder payouts.',
      team, updated: nowS() };
    if (c.ca) {
      try {
        const l = await cached('ponsl:' + c.ca, 120000, () => ponsLaunch(c.ca));
        if (l) out.pons = { creatorRecipient: l.fees.creatorRecipient, creatorTaxBps: l.creatorTaxBps, recipient: l.fees.recipient, quote: l.quote, matchesVault: l.fees.creatorRecipient === c.vault };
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
  return { chainId: CHAIN_ID, token: c.ca, buy: c.ca ? 'https://ponsfamily.com/launchpad/' + c.ca : null, quote: c.quote, vault: c.vault,
    creatorTaxBps: c.taxBps, feesRecipient: c.feesRecipient, holderPayouts: false, team: c.team, ant: ANT, explorer: EXPLORER, version: VERSION };
}
