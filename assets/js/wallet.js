/* Antponette · wallet connect (window.AW): EIP-6963 discovery with each wallet's own icon, local logos for the known ones,
   install links + mobile deep links, connect = address only (eth_requestAccounts, no signature, no transaction),
   switch / add Robinhood Chain (4663, publicnode first), Disconnect (wallet_revokePermissions when supported),
   accountsChanged / chainChanged / disconnect handled, session restored after reload without a prompt (eth_accounts). */
import { cfg } from './core.js';

export const CHAIN = 4663, CHAIN_HEX = '0x1237';
const SKEY = 'an:wallet';
const host = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'antponette.family' : location.host;
const here = encodeURIComponent('https://' + host + '/app');
export const KNOWN = [
  { id: 'metamask', name: 'MetaMask', icon: '/assets/wallets/metamask.svg', rdns: ['io.metamask', 'io.metamask.flask', 'io.metamask.mobile'], flag: 'isMetaMask', install: 'https://metamask.io/download/', deep: 'https://metamask.app.link/dapp/' + host + '/app' },
  { id: 'rabby', name: 'Rabby', icon: '/assets/wallets/rabby.svg', rdns: ['io.rabby'], flag: 'isRabby', install: 'https://rabby.io/' },
  { id: 'coinbase', name: 'Coinbase Wallet', icon: '/assets/wallets/coinbase.svg', rdns: ['com.coinbase.wallet'], flag: 'isCoinbaseWallet', install: 'https://www.coinbase.com/wallet/downloads', deep: 'https://go.cb-w.com/dapp?cb_url=' + here },
  { id: 'okx', name: 'OKX Wallet', icon: '/assets/wallets/okx.svg', rdns: ['com.okex.wallet'], flag: 'isOkxWallet', install: 'https://www.okx.com/web3', deep: 'okx://wallet/dapp/url?dappUrl=' + here },
  { id: 'trust', name: 'Trust Wallet', icon: '/assets/wallets/trust.svg', rdns: ['com.trustwallet.app'], flag: 'isTrust', install: 'https://trustwallet.com/download', deep: 'https://link.trustwallet.com/open_url?coin_id=60&url=' + here },
];
export const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const found = new Map();
addEventListener('eip6963:announceProvider', (e) => { const d = e.detail; if (d && d.info && d.provider) found.set(d.info.rdns || d.info.uuid, d); });
const ask = () => dispatchEvent(new Event('eip6963:requestProvider'));
ask();

const W = window.AW = { addr: null, provider: null, wallet: null, chainId: null, listeners: new Set() };
const emit = (type, extra) => { for (const f of W.listeners) try { f(type, W, extra); } catch (e) { console.error(e); } };
export const onWallet = (f) => W.listeners.add(f);
export const onChain = () => W.chainId != null && parseInt(W.chainId, 16) === CHAIN;

export function options() {
  ask();
  const out = [], used = new Set();
  for (const [rdns, d] of found) {
    const k = KNOWN.find((w) => w.rdns.includes(rdns));
    out.push({ key: rdns, name: d.info.name || (k && k.name) || 'Wallet', icon: d.info.icon || (k && k.icon), provider: d.provider, detected: true, known: k });
    if (k) used.add(k.id);
  }
  const legacy = window.ethereum;
  if (!found.size && legacy) {
    const k = KNOWN.find((w) => legacy[w.flag]);
    out.push({ key: 'injected', name: k ? k.name : 'Browser wallet', icon: k ? k.icon : null, provider: legacy, detected: true, known: k });
    if (k) used.add(k.id);
  }
  for (const k of KNOWN) if (!used.has(k.id)) out.push({ key: k.id, name: k.name, icon: k.icon, provider: null, detected: false, known: k });
  return out;
}

function chainParams() {
  const c = cfg();
  const rpc = (c.rpc && c.rpc.length ? c.rpc : ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org']).filter((u) => /^https:\/\//.test(u));
  return { chainId: CHAIN_HEX, chainName: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: rpc, blockExplorerUrls: [c.explorer || 'https://robinhoodchain.blockscout.com'] };
}
export async function switchChain() {
  const p = W.provider; if (!p) return false;
  if (onChain()) return true;
  try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_HEX }] }); }
  catch (e) {
    if (e && e.code === 4001) { emit('chain-rejected'); return false; }
    try { await p.request({ method: 'wallet_addEthereumChain', params: [chainParams()] }); }
    catch (e2) { emit('chain-rejected'); return false; }
  }
  try { W.chainId = await p.request({ method: 'eth_chainId' }); } catch (e) {}
  emit('chain');
  return onChain();
}

function bind(p) {
  if (!p || p._anBound || !p.on) return; p._anBound = true;
  p.on('accountsChanged', (a) => {
    if (W.provider !== p) return;
    if (!a || !a.length || !/^0x[0-9a-fA-F]{40}$/.test(String(a[0]))) { disconnect(true); return; }
    const n = String(a[0]).toLowerCase();
    if (n === W.addr) return;
    W.addr = n; save(); emit('account');
  });
  p.on('chainChanged', (c) => { if (W.provider !== p) return; W.chainId = c; emit('chain'); });
  p.on('disconnect', () => { if (W.provider === p) disconnect(true); });
}
function save() { try { localStorage.setItem(SKEY, JSON.stringify({ key: W.wallet && W.wallet.key, name: W.wallet && W.wallet.name, addr: W.addr })); } catch (e) {} }

export async function connect(opt) {
  if (!opt || !opt.provider) throw new Error('No wallet found in this browser.');
  const p = opt.provider;
  let acc;
  try { acc = await p.request({ method: 'eth_requestAccounts' }); }
  catch (e) {
    if (e && (e.code === 4001 || /reject|denied|cancel/i.test(e.message || ''))) throw Object.assign(new Error('You cancelled in your wallet. Nothing was shared.'), { code: 4001 });
    if (e && e.code === -32002) throw new Error('Your wallet already has a request open. Open the wallet and answer it.');
    throw new Error((e && e.message) || 'The wallet did not answer.');
  }
  if (!acc || !acc[0]) throw new Error('The wallet returned no address.');
  W.provider = p; W.wallet = { key: opt.key, name: opt.name, icon: opt.icon }; W.addr = String(acc[0]).toLowerCase();
  try { W.chainId = await p.request({ method: 'eth_chainId' }); } catch (e) { W.chainId = null; }
  bind(p); save(); emit('connect');
  if (!onChain()) switchChain();
  return W.addr;
}

export async function disconnect(silent) {
  const p = W.provider;
  if (p && !silent) { try { await p.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }); } catch (e) {} }
  W.provider = null; W.addr = null; W.wallet = null; W.chainId = null;
  try { localStorage.removeItem(SKEY); } catch (e) {}
  emit('disconnect');
}

// reconnect after reload: only through eth_accounts (never opens a prompt)
export async function restore() {
  let s; try { s = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { s = null; }
  if (!s || !s.addr) return false;
  ask(); await new Promise((r) => setTimeout(r, 350));
  const opt = options().find((o) => o.detected && (o.key === s.key || o.name === s.name)) || options().find((o) => o.detected);
  if (!opt) return false;
  try {
    const acc = await opt.provider.request({ method: 'eth_accounts' });
    const a = acc && acc[0] ? String(acc[0]).toLowerCase() : null;
    if (!a) { localStorage.removeItem(SKEY); return false; }
    W.provider = opt.provider; W.wallet = { key: opt.key, name: opt.name, icon: opt.icon }; W.addr = a;
    try { W.chainId = await opt.provider.request({ method: 'eth_chainId' }); } catch (e) {}
    bind(opt.provider); save(); emit('connect', { restored: true });
    return true;
  } catch (e) { return false; }
}
