/* Antponette · the ONLY source of token data for the site. Scripts edit this file (tools/ca.py, launch.py, deploy.py reads it).
   Empty = "coming soon". Times are UTC. */
window.ANTPONETTE = {
  name: 'Antponette',
  ticker: 'ANTPONETTE',
  chainId: 4663,
  contractAddress: '0x9F0bD4677E8665e7Fd9376cFB8B092745e14F6Aa',                 // $ANTPONETTE CA, set by ca.py at launch (only shown in the home hero)
  vault: '0xF939657D35a4dEd2fe018f42b5f47DAc6dF4C52B', // Cat Vault = deployer + Pons creator recipient: receives the 2% creator tax
  team: [                              // extra team wallets, if any: { address: '0x…', label: 'Dev wallet' } (the deployer is the vault)
  ],
  launchAt: '2026-12-21T18:00:00Z',    // ISO UTC launch time; the hero shows it only from announceFrom until the CA is set
  announceFrom: '2026-12-21T16:00:00Z', // ISO UTC: before this the site shows no time at all
  creatorTaxBps: 200,                  // 2% creator tax → Cat Vault (as set in the Pons launch, read back on /verify)
  feesRecipient: 'creator',            // Pons fees recipient = creator → Cat Vault. No holder distributor, no holder payouts
  quote: 'ETH',                        // Pons quote token: $ANTPONETTE/ETH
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
