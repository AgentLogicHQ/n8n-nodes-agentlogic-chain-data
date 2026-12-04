# n8n-nodes-agentlogic-chain-data

An n8n community node for the **AgentLogic Chain Data API**: pay-per-call
on-chain data reads for agents and workflows, across Base, Ethereum,
Polygon, Arbitrum and Optimism, plus Bitcoin, Lightning Network and
Solana.

The hosted API normally speaks x402 (USDC micropayments on Base), which
an n8n node cannot pay per call. This node therefore authenticates with
an **AgentLogic API key** instead: calls made with a key are metered
against the key's monthly quota and bypass the per-call payment.

## Installation

In n8n, go to **Settings > Community Nodes** and install:

```
n8n-nodes-agentlogic-chain-data
```

Or, for a self-hosted instance, install the package in your n8n
custom directory as described in the n8n community nodes documentation.

## Credentials

Create an **AgentLogic API** credential:

- **Base URL**: `https://chain-data-api.agentlogic.workers.dev`
  (the default; change only for a local or self-hosted deployment)
- **API Key**: your AgentLogic API key (starts with `al1_`)

API keys are issued per buyer with a monthly call quota; ask AgentLogic
for a key through the channel where you found this node. The key is
sent as the `X-API-Key` header and is never exposed in workflow data.

## Operations

All 28 Chain Data reads are available as operations, including:

- **EVM**: native and ERC-20 balances, token info, latest block, block
  by number, transaction summary, ENS resolution, gas prices, wallet
  profile (agent trust read), allowance check with unlimited-approval
  flag, on-chain token price, event logs, generic contract read,
  token transfer history, balances on all five chains in one call
- **Bitcoin**: address balance, transaction, chain tip, fee rates,
  recent transactions, mempool summary, UTXO set, and a UTXO cost
  basis / unrealized P&L report
- **Lightning**: network stats, node lookup, BOLT11 invoice decoding
  (done locally by the API, no external service)
- **Solana**: address balance and transaction lookup

Each operation returns the API's JSON answer as the item output.

## Example workflow

1. Add the **AgentLogic Chain Data** node.
2. Select your AgentLogic API credential.
3. Choose **Get Wallet Profile**, enter a counterparty wallet address,
   and run: the workflow receives the wallet's balance, outgoing
   transaction count, token balances, code-presence flag and a
   wallet-age estimate before your agent decides to pay it.

## License

MIT. The node package is a thin wrapper; the paid endpoints remain
AgentLogic's own service, metered by your API key's quota.
