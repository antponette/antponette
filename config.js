/* Antponette · the ONLY source of token data for the site. Scripts edit this file (tools/ca.py, launch.py, deploy.py reads it).
   Empty = "coming soon". Times are UTC. */
window.ANTPONETTE = {
  name: 'Antponette',
  ticker: 'ANTPONETTE',
  chainId: 4663,
  contractAddress: '',                 // $ANTPONETTE CA, set by ca.py at launch (only shown in the home hero)
  vault: '',                           // Cat Vault = creator wallet that receives the 2.9% creator tax (published before launch)
  team: [                              // every team wallet, published before launch: { address: '0x…', label: 'Dev wallet' }
  ],
  launchAt: '2026-12-22T18:00:00Z',    // ISO UTC launch time; the hero shows it only from announceFrom until the CA is set
  announceFrom: '2026-12-22T16:00:00Z', // ISO UTC: before this the site shows no time at all
  creatorTaxBps: 290,                  // 2.9% creator tax → Cat Vault (set in the Pons launch form)
  feesRecipient: 'holders',            // Pons trading-fee share → holders, paid in ANT by Pons' own distributor
  links: {
    x: 'https://x.com/antponette',                             // https://x.com/antponette (launch.py x=…)
    telegram: 'https://t.me/antponette',                      // https://t.me/antponette (launch.py tg=…)
    github: 'https://github.com/antponette/antponette',                        // https://github.com/<org>/antponette (launch.py gh=…)
    pons: '',                          // empty = https://ponsfamily.com/launchpad/<contractAddress>
  },
  ant: '0xbbb6c29bcc3a1028a2b54310df73f4f7a3bcb373',
  rpc: ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org', 'https://rpc.mainnet.chain.robinhood.com'],
  explorer: 'https://robinhoodchain.blockscout.com',
};
