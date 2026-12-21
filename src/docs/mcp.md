---
title: MCP server
nav: MCP
order: 3
description: Read-only MCP server for AI agents and assistants: ANT Radar, pair health, ANT price, $ANTPONETTE Pons settings and the Cat Vault.
lead: Give any MCP-capable AI agent live, read-only access to the ANT Radar. Streamable HTTP at `https://antponette.family/api/mcp`, no key.
---
## Endpoint

| Field | Value |
| --- | --- |
| URL | `https://antponette.family/api/mcp` (alias `/mcp`) |
| Transport | Streamable HTTP, JSON responses, stateless |
| Protocol versions | `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` |
| Auth | none |
| Tools | 5, all read-only |

## Tools

| Tool | What it answers |
| --- | --- |
| `ant_radar` | Every token paired with ANT, filtered and sorted: `filter` (all, new, hot, steady, thin, quiet, rug_watch, dead, pons, payouts = Pons tokens that pay their holders in ANT), `sort`, `query`, `limit` |
| `pair_health` | Health read for one token or pool with the exact reasons: `address` |
| `ant_price` | ANT price, 24 h volume and liquidity |
| `pons_settings` | Pons launch settings read live (quote, fees recipient, creator tax, creator recipient): optional `token`, default $ANTPONETTE |
| `cat_vault` | The Cat Vault's live balances and the Pons settings check |

Example prompts: "Which ANT pairs are on Rug watch right now?", "Is 0x… healthy?", "How much ETH is in the Antponette Cat Vault?"

## Cursor

Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "antponette": { "url": "https://antponette.family/api/mcp" }
  }
}
```

## VS Code

Add to `.vscode/mcp.json`, then start it from the MCP view:

```json
{
  "servers": {
    "antponette": { "type": "http", "url": "https://antponette.family/api/mcp" }
  }
}
```

## Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "antponette": { "serverUrl": "https://antponette.family/api/mcp" }
  }
}
```

## Other clients

Any client that speaks MCP over streamable HTTP can use the URL directly, including desktop assistants and agent frameworks that accept a remote server URL. For clients that only launch local commands, bridge it with `mcp-remote`:

```json
{
  "mcpServers": {
    "antponette": { "command": "npx", "args": ["-y", "mcp-remote", "https://antponette.family/api/mcp"] }
  }
}
```

To try it by hand, run the MCP Inspector and connect to the URL with the Streamable HTTP transport:

```bash
npx @modelcontextprotocol/inspector
```

## Raw JSON-RPC

```bash
curl -s -X POST https://antponette.family/api/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'

curl -s -X POST https://antponette.family/api/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"ant_radar","arguments":{"filter":"rug_watch","limit":5}}}'
```

Tool results come back as `content` with one JSON text block and the same object in `structuredContent`. Batches of up to 20 requests are accepted.
