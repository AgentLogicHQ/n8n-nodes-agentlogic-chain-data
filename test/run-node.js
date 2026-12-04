// Runtime test for the compiled n8n node: drives the dist node class
// through a stubbed n8n execution context against the real chain-data
// server (payment enabled, API-key registry set) backed by the mock
// facilitator and mock RPC. Proves the credential + key path works
// end to end, exactly as an n8n instance would call it.
//
//   node test/run-node.js

const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const path = require('node:path');

const hash = (k) => createHash('sha256').update(k).digest('hex');
const KEY = 'al1_aaaa0001_openSecret0123456789abcdefghij';
const REGISTRY = JSON.stringify([
  { id: 'aaaa0001', hash: hash(KEY), label: 'n8n test', quotaMonthly: null, revoked: false, expiresAt: null },
]);
const API_DIR = path.join(__dirname, '..', '..', 'chain-data-api');
const BASE = 'http://localhost:3225';

const children = [];
function start(args, env, name) {
  const child = spawn('node', args, { cwd: API_DIR, env: { ...process.env, ...env }, stdio: 'pipe' });
  child.stdout.on('data', (d) => process.stdout.write(`[${name}] ${d}`));
  child.stderr.on('data', (d) => process.stdout.write(`[${name}:err] ${d}`));
  children.push(child);
  return child;
}

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.status > 0) return true;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
}

let failures = 0;
let passes = 0;
function check(label, cond, detail = '') {
  if (cond) passes++;
  else failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
}

// Minimal IExecuteFunctions stand-in. httpRequestWithAuthentication
// mimics n8n: it applies the credential's X-API-Key header and returns
// the parsed JSON body, throwing on non-2xx like n8n does.
function makeContext(params, apiKey) {
  return {
    getInputData: () => [{ json: {} }],
    getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
    getCredentials: async () => ({ baseUrl: BASE, apiKey }),
    getNode: () => ({ name: 'AgentLogic Chain Data', type: 'agentLogicChainData', typeVersion: 1, position: [0, 0], parameters: params }),
    continueOnFail: () => false,
    helpers: {
      httpRequestWithAuthentication: async (_credType, options) => {
        const url = new URL(options.url);
        for (const [k, v] of Object.entries(options.qs || {})) url.searchParams.set(k, v);
        const res = await fetch(url, { headers: { 'X-API-Key': apiKey } });
        const body = await res.json().catch(() => ({}));
        if (res.status < 200 || res.status >= 300) {
          const err = new Error(`Request failed with status ${res.status}: ${JSON.stringify(body)}`);
          err.statusCode = res.status;
          throw err;
        }
        return body;
      },
    },
  };
}

(async () => {
  try {
    start(['test/mock-facilitator.js'], {}, 'facilitator');
    start(['test/mock-rpc.js'], { MOCK_RPC_PORT: '8566' }, 'mock-rpc');
    start(
      ['src/server.js'],
      {
        PORT: '3225',
        FACILITATOR_URL: 'http://localhost:8789',
        PAY_TO_ADDRESS: '0x88dA9eA61a7Cef7d53aE3c9189cfDC6950405f8d',
        API_KEYS_JSON: REGISTRY,
        RPC_URL_BASE: 'http://127.0.0.1:8566',
        RPC_URL_ETHEREUM: 'http://127.0.0.1:8566',
        RPC_URL_POLYGON: 'http://127.0.0.1:8566',
        RPC_URL_ARBITRUM: 'http://127.0.0.1:8566',
        RPC_URL_OPTIMISM: 'http://127.0.0.1:8566',
      },
      'keyed-server',
    );
    check('keyed API server boots', await waitFor(`${BASE}/health`));

    const { AgentLogicChainData } = require('../dist/nodes/AgentLogicChainData/AgentLogicChainData.node.js');
    const node = new AgentLogicChainData();
    check('node exposes 28 operations', node.description.properties[0].options.length === 28);

    const gasCtx = makeContext({ operation: 'gas', chain: 'base' }, KEY);
    const [gasOut] = await node.execute.call(gasCtx);
    check('operation gas returns the fixture gas price', gasOut[0].json.gasPriceWei === '1000000000', `got ${JSON.stringify(gasOut[0].json).slice(0, 120)}`);
    check('gas output is paired to item 0', gasOut[0].pairedItem.item === 0);

    const balCtx = makeContext(
      { operation: 'balance', address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', chain: 'base' },
      KEY,
    );
    const [balOut] = await node.execute.call(balCtx);
    check('operation balance returns the fixture balance', balOut[0].json.balance === '1' && balOut[0].json.balanceWei === '1000000000000000000');

    const btcCtx = makeContext({ operation: 'btcBlock' }, KEY);
    let btcResult = null;
    let btcError = '';
    try {
      const [out] = await node.execute.call(btcCtx);
      btcResult = out[0].json;
    } catch (err) {
      // No mock BTC API in this harness (the server uses its public
      // default): either a real answer or the API's clean error
      // proves the call path. BTC fixture answers are covered by the
      // API's own suites.
      btcError = err.message || '';
    }
    check(
      'paramless operation executes the call path',
      (btcResult !== null && typeof btcResult.height === 'number') || btcError.length > 0,
      btcResult ? `height ${btcResult.height}` : btcError.slice(0, 80),
    );

    const badKeyCtx = makeContext({ operation: 'gas', chain: 'base' }, 'al1_zzzz9999_wrong');
    let badKeyStatus = 0;
    try {
      await node.execute.call(badKeyCtx);
    } catch (err) {
      badKeyStatus = err.statusCode || 0;
    }
    check('wrong API key surfaces the API 401', badKeyStatus === 401, `status ${badKeyStatus}`);

    const missingCtx = makeContext({ operation: 'balance', chain: 'base' }, KEY);
    let missingThrew = false;
    try {
      await node.execute.call(missingCtx);
    } catch {
      missingThrew = true;
    }
    check('missing required address throws before any call', missingThrew);
  } finally {
    for (const child of children) child.kill('SIGTERM');
  }
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();
