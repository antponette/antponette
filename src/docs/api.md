---
title: API reference
nav: API
order: 2
description: Free, read-only JSON API for the ANT Radar, ANT price, $ANTPONETTE Pons settings, the Cat Vault and the game board.
lead: Free, read-only JSON over HTTPS. No key, CORS open, about 240 requests a minute per IP. Base URL `https://antponette.family`.
---
## Overview

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/api/radar` | Every ANT-paired token with health reads |
| GET | `/api/pair/<address>` | One token or pool in detail |
| GET | `/api/ant` | ANT price, volume, liquidity |
| GET | `/api/pons` | $ANTPONETTE Pons launch settings, read live |
| GET | `/api/vault` | Cat Vault balances and Pons check |
| GET | `/api/config` | Public addresses and settings |
| GET | `/api/game/top` | This week's Top paws |
| GET | `/api/status` | Engine health |
| POST | `/api/mcp` | MCP server, see [MCP](/docs/mcp) |

Errors come back as `{"error": {"code": "...", "message": "..."}}` with a matching HTTP status. Rate-limited calls get `429` and a `retry-after` header. Timestamps are Unix seconds, UTC.

## Radar

`GET /api/radar` returns one row per token paired with ANT on Robinhood Chain. When a token has several ANT pools, the deepest pool sets price, FDV and change; liquidity, volume, buys and sells are summed.

| Query | Values | Default |
| --- | --- | --- |
| `filter` | `all`, `new`, `hot`, `steady`, `thin`, `quiet`, `rug`, `dead`, `pons`, `payouts` | `all` |
| `sort` | `volume`, `liquidity`, `fdv`, `age`, `change`, `holders` | `volume` |
| `q` | symbol, name or address prefix | none |
| `limit` | 1–300 | 300 |

```bash
curl -s "https://antponette.family/api/radar?filter=hot&limit=5"
```

Each item in `pairs` has `token`, `symbol`, `name`, `pool`, `dex`, `pools`, `created`, `age_h`, `price`, `fdv`, `liq`, `vol24`, `vol6`, `vol1`, `chg1`, `chg6`, `chg24`, `buys24`, `sells24`, `holders`, `top10`, `pons`, `paysHolders`, `health`, `reasons`, `src` and `t` (when the numbers were read). The response also carries `ant` (price, change and volume of ANT itself), `counts` per label and `health` (the thresholds in use).

## Pair

`GET /api/pair/<address>` takes a token address (0x + 40 hex) or a pool id (0x + 40 or 64 hex) and returns the row, every ANT pool of that token with its own numbers, Pons settings when it launched on Pons, and links.

```bash
curl -s "https://antponette.family/api/pair/0x3ddeea73a656cb789d5cd70f292071b14e9d8579"
```

## ANT

`GET /api/ant` returns the ANT stock token's USD price from its deepest USDG pool, 24 h change, 24 h volume and liquidity across its non-meme legs (ANT/USDG, ANT/WETH and similar), and the 24 h volume of ANT-paired memes.

## Pons

`GET /api/pons` returns the $ANTPONETTE launch as Pons reports it: `token` (protocol, stage, quote, price, supply, deployer), `settings` (`recipient`, `creatorTaxBps`, `creatorRecipient`, `distributor`), `holderPayouts` and, for $ANTPONETTE, `expected` and `checks` against the site's `config.js` (quote ETH, fees recipient creator, 200 bps, creator recipient = Cat Vault). Pass `?token=0x…` to read any Pons token. The old path `/api/payouts` answers the same.

```bash
curl -s "https://antponette.family/api/pons"
```

## Vault

`GET /api/vault` returns the Cat Vault address (the deployer and Pons creator recipient) with ETH, ANT and $ANTPONETTE balances read from the chain, the creator tax, and a check of the live Pons settings (creator recipient, creator tax, fees recipient, quote).

## Config

`GET /api/config` returns the chain id, token contract, buy link, quote token, vault, creator tax, fees recipient, team wallets, the ANT address and the explorer. It mirrors the site's `config.js`.

## Game

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/game/session` | none; starts a 30-second round |
| POST | `/api/game/submit` | `{"id", "score", "caught", "rugs", "name"}` once the round is over |
| GET | `/api/game/top` | `?week=YYYY-MM-DD` (a Monday), optional |

A score only counts after a full round, once per round, and can't exceed what 30 seconds allows. Weeks start Monday 00:00 UTC.
