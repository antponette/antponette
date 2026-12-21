# Antponette ($ANTPONETTE)

**The cat that only holds ANT.** A cat meme on Robinhood Chain (chain id 4663). It launches on [Pons](https://ponsfamily.com) paired with ANT, the Robinhood stock token for Anthropic, PBC.

Live site: **https://antponette.family**

- **Paw payouts:** Pons pays holders their share of trading fees in ANT.
- **Cat Vault:** the 2.9% creator tax goes to the public Cat Vault, the project's own wallet that funds the team and the build. Every move is shown at [/vault](https://antponette.family/vault).
- **ANT Radar:** every token paired with ANT on Robinhood Chain, with a documented health read ([/radar](https://antponette.family/radar)).
- **Dashboard:** connect a wallet, address only, no signature. It shows your balance, estimated ANT per payout and the Paw check ([/app](https://antponette.family/app)).
- **Catch the ant:** a 30-second browser game with weekly Top paws ([/game](https://antponette.family/game)).
- **Verify:** every address, the live Pons settings, copy-paste API calls and data sources ([/verify](https://antponette.family/verify)).

The contract address appears only in the hero of the live site. Buy links always go to `https://ponsfamily.com/launchpad/<contract address>`. All times are UTC.

## API (read-only JSON, CORS open)

```
GET  https://antponette.family/api/radar?filter=all&sort=volume
GET  https://antponette.family/api/pair/<token or pool address>
GET  https://antponette.family/api/ant
GET  https://antponette.family/api/payouts
GET  https://antponette.family/api/vault
GET  https://antponette.family/api/game/top
POST https://antponette.family/api/mcp   (MCP, Streamable HTTP, JSON-RPC 2.0)
```

MCP tools: `ant_radar`, `pair_health`, `ant_price`, `paw_payouts`, `cat_vault`. See [llms.txt](llms.txt) and the [docs](https://antponette.family/docs).

## Data sources

- Robinhood Chain RPC (publicnode) and Blockscout
- Pons public API (launches, trades, payouts)
- DexScreener and GeckoTerminal (pools, prices)

## Layout

| Path | What |
|---|---|
| `src/` | site pages and docs (static HTML/CSS/JS) |
| `build.py` | site build, stdlib only: `python3 -I build.py` → `dist/` |
| `engine/src/` | Cloudflare Pages worker: radar, pair health, payouts, vault, game, MCP |
| `engine/build.py` | worker build → `engine/dist/_worker.js` |
| `engine/schema.sql` | D1 schema |
| `config.js` | the only source for token data (contract address, links, wallets, launch time) |
| `assets/`, `vendor/` | images, fonts, third-party libraries |

## Disclaimer

Antponette is an independent meme. It is not affiliated with Anthropic, Robinhood or Pons. Art: original oil-painting style works made for this project.

MIT License.
