import {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
} from 'n8n-workflow';

// One entry per Chain Data API route. `params` lists the node fields
// that become query parameters; the shared field definitions below
// carry the display options that show each field for exactly the
// operations that use it.
interface OperationDef {
	value: string;
	name: string;
	action: string;
	path: string;
	params: string[];
}

const OPERATIONS: OperationDef[] = [
	{ value: 'balance', name: 'Get Balance', action: 'Get native token balance of an address', path: '/balance', params: ['address', 'chain'] },
	{ value: 'tokenBalance', name: 'Get Token Balance', action: 'Get ERC-20 balance of an address', path: '/token-balance', params: ['address', 'token', 'chain'] },
	{ value: 'tokenInfo', name: 'Get Token Info', action: 'Get ERC-20 name, symbol, decimals and supply', path: '/token-info', params: ['token', 'chain'] },
	{ value: 'block', name: 'Get Latest Block', action: 'Get the latest block summary', path: '/block', params: ['chain'] },
	{ value: 'tx', name: 'Get Transaction', action: 'Get a transaction summary and receipt status', path: '/tx', params: ['hash', 'chain'] },
	{ value: 'ens', name: 'Resolve ENS', action: 'Resolve an ENS name or reverse-resolve an address', path: '/ens', params: ['name', 'chain'] },
	{ value: 'gas', name: 'Get Gas Prices', action: 'Get current gas price and fee suggestions', path: '/gas', params: ['chain'] },
	{ value: 'walletProfile', name: 'Get Wallet Profile', action: 'Get an agent trust read on a wallet (EVM, Bitcoin or Solana)', path: '/wallet-profile', params: ['address', 'chain', 'tokens'] },
	{ value: 'allowance', name: 'Get Allowance', action: 'Get an ERC-20 allowance with unlimited-approval flag', path: '/allowance', params: ['token', 'owner', 'spender', 'chain'] },
	{ value: 'tokenPrice', name: 'Get Token Price', action: 'Get a token spot price in USD from on-chain liquidity', path: '/token-price', params: ['token', 'chain'] },
	{ value: 'logs', name: 'Get Logs', action: 'Get contract event logs over a bounded block window', path: '/logs', params: ['address', 'topic0', 'fromBlock', 'toBlock', 'chain'] },
	{ value: 'contractRead', name: 'Contract Read', action: 'Perform a generic eth_call against any contract', path: '/contract-read', params: ['to', 'data', 'chain'] },
	{ value: 'tokenTransfers', name: 'Get Token Transfers', action: "Get an address's ERC-20 transfer history", path: '/token-transfers', params: ['address', 'tokenOptional', 'fromBlock', 'toBlock', 'chain'] },
	{ value: 'blockByNumber', name: 'Get Block by Number', action: 'Get any block by its number', path: '/block-by-number', params: ['number', 'chain'] },
	{ value: 'balances', name: 'Get Balances (All Chains)', action: "Get an address's native balance on all five chains", path: '/balances', params: ['address'] },
	{ value: 'btcBalance', name: 'Get Bitcoin Balance', action: 'Get a Bitcoin address balance', path: '/btc-balance', params: ['address'] },
	{ value: 'btcTx', name: 'Get Bitcoin Transaction', action: 'Get a Bitcoin transaction summary', path: '/btc-tx', params: ['txid'] },
	{ value: 'btcBlock', name: 'Get Bitcoin Block', action: 'Get the Bitcoin chain tip and latest block', path: '/btc-block', params: [] },
	{ value: 'btcFees', name: 'Get Bitcoin Fees', action: 'Get recommended Bitcoin fee rates', path: '/btc-fees', params: [] },
	{ value: 'btcTxs', name: 'Get Bitcoin Transactions', action: "Get a Bitcoin address's recent transactions", path: '/btc-txs', params: ['address', 'limit'] },
	{ value: 'btcMempool', name: 'Get Bitcoin Mempool', action: 'Get a compact Bitcoin mempool summary', path: '/btc-mempool', params: [] },
	{ value: 'btcUtxos', name: 'Get Bitcoin UTXOs', action: "Get a Bitcoin address's current UTXO set", path: '/btc-utxos', params: ['address'] },
	{ value: 'lnStats', name: 'Get Lightning Stats', action: 'Get Lightning Network totals', path: '/ln-stats', params: [] },
	{ value: 'lnNode', name: 'Get Lightning Node', action: 'Look up a Lightning node by public key', path: '/ln-node', params: ['pubkey'] },
	{ value: 'lnDecode', name: 'Decode Lightning Invoice', action: 'Decode a BOLT11 invoice locally', path: '/ln-decode', params: ['invoice'] },
	{ value: 'solBalance', name: 'Get Solana Balance', action: 'Get a Solana address balance', path: '/sol-balance', params: ['address'] },
	{ value: 'solTx', name: 'Get Solana Transaction', action: 'Look up a Solana transaction by signature', path: '/sol-tx', params: ['signature'] },
	{ value: 'costBasis', name: 'Get Bitcoin Cost Basis', action: 'Get a UTXO cost basis and unrealized P&L report for a Bitcoin address', path: '/cost-basis', params: ['address'] },
];

const opsWith = (field: string) =>
	OPERATIONS.filter((op) => op.params.includes(field)).map((op) => op.value);

const showFor = (field: string) => ({
	displayOptions: { show: { operation: opsWith(field) } },
});

const REQUIRED_FIELDS = new Set([
	'address',
	'token',
	'owner',
	'spender',
	'hash',
	'txid',
	'name',
	'pubkey',
	'invoice',
	'signature',
	'to',
	'data',
	'number',
]);

// Node field name -> API query parameter name.
const QUERY_KEYS: Record<string, string> = { tokenOptional: 'token' };

export class AgentLogicChainData implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AgentLogic Chain Data',
		name: 'agentLogicChainData',
		icon: 'file:agentlogic.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'On-chain data reads across Base, Ethereum, Polygon, Arbitrum, Optimism, Bitcoin, Lightning and Solana, via the AgentLogic Chain Data API',
		defaults: { name: 'AgentLogic Chain Data' },
		inputs: ['main'],
		outputs: ['main'],
		credentials: [{ name: 'agentLogicApi', required: true }],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				default: 'balance',
				options: OPERATIONS.map((op) => ({
					name: op.name,
					value: op.value,
					action: op.action,
					description: op.action,
				})),
			},
			{
				displayName: 'Address',
				name: 'address',
				type: 'string',
				default: '',
				required: true,
				placeholder: '0x... / 1... / bc1... / Solana address',
				description:
					'Wallet or contract address. EVM: 0x-prefixed, 40 hex characters. Bitcoin and Solana addresses are accepted on their own operations (and on Get Wallet Profile)',
				...showFor('address'),
			},
			{
				displayName: 'Token Contract',
				name: 'token',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				required: true,
				placeholder: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
				description: 'ERC-20 token contract address, 0x-prefixed, 40 hex characters',
				...showFor('token'),
			},
			{
				displayName: 'Token Contract (Optional Filter)',
				name: 'tokenOptional',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				placeholder: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
				description: 'Optionally restrict transfers to one ERC-20 token contract. When empty, the well-known token contracts (USDC, USDT, DAI, WETH) are scanned.',
				...showFor('tokenOptional'),
			},
			{
				displayName: 'Owner',
				name: 'owner',
				type: 'string',
				default: '',
				required: true,
				description: 'The address that granted the allowance',
				...showFor('owner'),
			},
			{
				displayName: 'Spender',
				name: 'spender',
				type: 'string',
				default: '',
				required: true,
				description: 'The address the allowance was granted to',
				...showFor('spender'),
			},
			{
				displayName: 'Transaction Hash',
				name: 'hash',
				type: 'string',
				default: '',
				required: true,
				description: 'Transaction hash, 0x-prefixed, 64 hex characters',
				...showFor('hash'),
			},
			{
				displayName: 'Bitcoin Transaction ID',
				name: 'txid',
				type: 'string',
				default: '',
				required: true,
				description: 'Bitcoin transaction ID, 64 hex characters',
				...showFor('txid'),
			},
			{
				displayName: 'ENS Name or Address',
				name: 'name',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'vitalik.eth',
				description: 'ENS name to resolve, or an address for the reverse (primary name) lookup',
				...showFor('name'),
			},
			{
				displayName: 'Lightning Node Public Key',
				name: 'pubkey',
				type: 'string',
				default: '',
				required: true,
				description: 'Lightning node public key: 66 hex characters starting 02 or 03',
				...showFor('pubkey'),
			},
			{
				displayName: 'BOLT11 Invoice',
				name: 'invoice',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'lnbc...',
				description: 'BOLT11 payment request (lnbc mainnet or lntb testnet)',
				...showFor('invoice'),
			},
			{
				displayName: 'Solana Signature',
				name: 'signature',
				type: 'string',
				default: '',
				required: true,
				description: 'Solana transaction signature (base58)',
				...showFor('signature'),
			},
			{
				displayName: 'Contract Address',
				name: 'to',
				type: 'string',
				default: '',
				required: true,
				description: 'Contract address to call, 0x-prefixed, 40 hex characters',
				...showFor('to'),
			},
			{
				displayName: 'Calldata',
				name: 'data',
				type: 'string',
				default: '',
				required: true,
				placeholder: '0x70a082310000000000000000000000000000000000000000000000000000000000000000',
				description: 'ABI-encoded calldata, 0x-prefixed even-length hex, at most 4096 bytes',
				...showFor('data'),
			},
			{
				displayName: 'Block Number',
				name: 'number',
				type: 'string',
				default: '',
				required: true,
				placeholder: '38400000',
				description: 'Block number, a non-negative integer',
				...showFor('number'),
			},
			{
				displayName: 'Extra Tokens',
				name: 'tokens',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				description:
					'Optional comma-separated ERC-20 token contract addresses to include in the profile token balance check, in addition to the well-known set',
				...showFor('tokens'),
			},
			{
				displayName: 'Topic 0 Filter',
				name: 'topic0',
				type: 'string',
				default: '',
				placeholder: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
				description: 'Optional event topic filter (topic position 0), 0x-prefixed, 64 hex characters',
				...showFor('topic0'),
			},
			{
				displayName: 'From Block',
				name: 'fromBlock',
				type: 'string',
				default: '',
				description: 'First block of the window, inclusive. Defaults relative to the chain tip (route-specific window, span capped at 10000 blocks).',
				...showFor('fromBlock'),
			},
			{
				displayName: 'To Block',
				name: 'toBlock',
				type: 'string',
				default: '',
				description: 'Last block of the window, inclusive. Defaults to the chain tip.',
				...showFor('toBlock'),
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'string',
				default: '',
				placeholder: '10',
				description: 'How many recent transactions to return, newest first. Defaults to 10, capped at 25.',
				...showFor('limit'),
			},
			{
				displayName: 'Chain',
				name: 'chain',
				type: 'options',
				default: 'base',
				options: [
					{ name: 'Arbitrum', value: 'arbitrum' },
					{ name: 'Base', value: 'base' },
					{ name: 'Ethereum', value: 'ethereum' },
					{ name: 'Optimism', value: 'optimism' },
					{ name: 'Polygon', value: 'polygon' },
				],
				description: 'Chain to read. ENS is always read on Ethereum.',
				...showFor('chain'),
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('agentLogicApi');
		const baseUrl = String(credentials.baseUrl || '').replace(/\/$/, '');

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const def = OPERATIONS.find((op) => op.value === operation);
				if (!def) {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}
				const qs: Record<string, string> = {};
				for (const field of def.params) {
					const raw = this.getNodeParameter(field, i, '') as string | number;
					const value = raw === undefined || raw === null ? '' : String(raw).trim();
					if (!value) {
						if (REQUIRED_FIELDS.has(field)) {
							throw new NodeOperationError(
								this.getNode(),
								`Parameter "${field}" is required for operation "${def.name}"`,
								{ itemIndex: i },
							);
						}
						continue;
					}
					qs[QUERY_KEYS[field] || field] = value;
				}
				const response = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'agentLogicApi',
					{
						method: 'GET',
						url: `${baseUrl}${def.path}`,
						qs,
						json: true,
					},
				);
				returnData.push({ json: response as IDataObject, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}
		return [returnData];
	}
}
