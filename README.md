# Antponette ($ANTPONETTE)

**The cat that only holds ANT.** A cat meme token on Robinhood Chain (chain id 4663), launched on [Pons](https://ponsfamily.com) and paired with ETH. The mascot's theme is ANT, the Robinhood stock token for Anthropic, PBC.

Live site: **https://antponette.family**

- **Cat Vault:** the Pons launch sets fees recipient to creator with a 2% creator tax. The fee goes to the Cat Vault, `0xF939657D35a4dEd2fe018f42b5f47DAc6dF4C52B` (also the deployer), the project's own public wallet that funds the team and the build. Live balance and every move at [/vault](https://antponette.family/vault). There are no holder payouts.
- **ANT Radar:** every token paired with ANT on Robinhood Chain, with a documented health read ([/radar](https://antponette.family/radar)).
- **Dashboard:** connect a wallet, address only, no signature. It shows your $ANTPONETTE balance, share and value at the Pons price, your ANT and ETH, and the Paw check of ANT-paired memes ([/app](https://antponette.family/app)).
- **Catch the ant:** a 30-second browser game with weekly Top paws ([/game](https://antponette.family/game)).
- **Verify:** every address, the live Pons settings, copy-paste API calls and data sources ([/verify](https://antponette.family/verify)).

The contract address appears only in the hero of the live site. Buy links always go to `https://ponsfamily.com/launchpad/<contract address>`. All times are UTC.

## API (read-only JSON, CORS open)

```
GET  https://antponette.family/api/radar?filter=all&sort=volume
GET  https://antponette.family/api/pair/<token or pool address>
GET  https://antponette.family/api/ant
GET  https://antponette.family/api/pons
GET  https://antponette.family/api/vault
GET  https://antponette.family/api/game/top
POST https://antponette.family/api/mcp   (MCP, Streamable HTTP, JSON-RPC 2.0)
```

MCP tools: `ant_radar`, `pair_health`, `ant_price`, `pons_settings`, `cat_vault`. See [llms.txt](llms.txt) and the [docs](https://antponette.family/docs).

## Data sources

- Robinhood Chain RPC (publicnode) and Blockscout
- Pons public API (launch settings)
- DexScreener and GeckoTerminal (pools, prices)

## Layout

| Path | What |
|---|---|
| `src/` | site pages and docs (static HTML/CSS/JS) |
| `build.py` | site build, stdlib only: `python3 -I build.py` → `dist/` |
| `engine/src/` | Cloudflare Pages worker: radar, pair health, Pons settings, vault, game, MCP |
| `engine/build.py` | worker build → `engine/dist/_worker.js` |
| `engine/schema.sql` | D1 schema |
| `config.js` | the only source for token data (contract address, vault, creator tax, fees recipient, quote, links) |
| `assets/`, `vendor/` | images, fonts, third-party libraries |

## Disclaimer

Antponette is an independent meme. It is not affiliated with Anthropic, Robinhood or Pons. Art: original oil-painting style works made for this project.

MIT License.
