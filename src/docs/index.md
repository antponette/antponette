---
title: Antponette docs
nav: Overview
order: 1
description: What Antponette is, what each page does, and where every number comes from.
lead: What Antponette is, what each page does, and where every number comes from. For builders there is a free read-only [API](/docs/api) and an [MCP server](/docs/mcp).
---
## What it is

**Antponette ($ANTPONETTE)** is a cat meme on Robinhood Chain, launched on Pons and paired with **ANT**, the Robinhood stock token for Anthropic, PBC. Three things make it more than a picture:

- **Paw payouts.** The Pons launch sets fees recipient to Holders, so Pons' own distributor pays holders their share of trading fees in ANT. Nothing to claim.
- **The Cat Vault.** The 2.9% creator tax goes to a public creator wallet. It is the project's own wallet and pays for the team and the build. Every move is posted with its transaction.
- **The ANT Radar.** A free live board of every token paired with ANT, with a health read from fixed public rules.

Independent meme. Not affiliated with Anthropic, Robinhood or Pons.

## Pages

| Page | What it does |
| --- | --- |
| [Home](/) | The contract address (hero only), live numbers, every section in short |
| [ANT Radar](/radar) | Every ANT-paired meme with liquidity, volume, top-10 share and a health read |
| [Dashboard](/app) | Connect a wallet (address only) or paste any address: balance, share, payout estimate, ANT, Paw check |
| [Cat Vault](/vault) | Vault balance and every move, Pons settings check, team wallets, Paw payouts |
| [Token](/token) | How to buy, where fees go, FAQ |
| [Catch the ant](/game) | 30-second browser game with a weekly Top paws board |
| [Roadmap](/roadmap) | Every item labelled LIVE, NEXT or PLANNED |
| [Verify](/verify) | Every address, Pons settings read live, copy-paste calls, data sources |

## The contract address

The contract address appears in **one place only**: the homepage hero, next to its Pons link. The buy link is always `https://ponsfamily.com/launchpad/<CA>`. An address anywhere else (a reply, a DM, a copied page) is not ours.

## Where the numbers come from

| Data | Source | Refresh |
| --- | --- | --- |
| ANT pairs, prices, liquidity, volume | DexScreener pair API, GeckoTerminal pool lists | about a minute |
| Holders and top-10 share | GeckoTerminal token info | every few hours per token |
| Pons settings and holder payouts | Pons API (`ponsfamily.com/api/launches/<token>`) | 90 seconds |
| Vault and wallet balances | Robinhood Chain RPC (publicnode, drpc) | 20–30 seconds |
| Vault history | Blockscout, loaded by your browser | on page load |

Times on this site are UTC. GeckoTerminal allows about 30 calls a minute shared by everyone, so the server uses it sparingly, and on the Radar page your browser may fill a missing row straight from GeckoTerminal (marked BROWSER).

## The health read

Six labels from fixed rules, first match wins: **Dead**, **Rug watch**, **Hot**, **Quiet**, **Thin**, **Steady**, plus **Waiting** when a pool has no fresh read yet. The thresholds are listed on [the Radar](/radar#method) and returned by the API in `health`. A label is a signal from public data, not a verdict on anyone.

## Wallets and privacy

The dashboard uses EIP-6963 to find wallets in your browser (MetaMask, Rabby, Coinbase Wallet, OKX Wallet, Trust Wallet and others). Connecting asks for your **address only**: no signature, no transaction, no approval. Disconnect drops it and asks the wallet to forget the permission. You can also paste any address and read it without connecting.
