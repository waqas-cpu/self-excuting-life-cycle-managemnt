/**
 * Layer 4 TypeScript operator � full on-chain cycle via ExecutionEngine (Sepolia).
 * Usage: set SEPOLIA_RPC_URL + DEPLOYER_PRIVATE_KEY in layer4/.env, then:
 *   npm run operator:sepolia
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keccak256, toHex, type Hex } from 'viem';

import { buildSepoliaConfig, parseSepoliaDeployment } from '../config/sepolia.js';
import { SepoliaExecutionOperator } from '../operator/SepoliaExecutionOperator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const layer4Root = join(__dirname, '../..');

function loadEnv(): void {
  const envPath = join(layer4Root, '.env');
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key) process.env[key] = value;
  }
}

async function main(): Promise<void> {
  loadEnv();

  const rpcUrl = process.env.SEPOLIA_RPC_URL;
  const privateKey = process.env.DEPLOYER_PRIVATE_KEY as Hex | undefined;
  if (!rpcUrl || !privateKey) {
    throw new Error('Missing SEPOLIA_RPC_URL or DEPLOYER_PRIVATE_KEY in layer4/.env');
  }

  const deploymentPath = join(layer4Root, 'deployments', 'sepolia.json');
  const deployment = parseSepoliaDeployment(JSON.parse(readFileSync(deploymentPath, 'utf8')));
  const config = buildSepoliaConfig(deployment, rpcUrl);

  const contractId = keccak256(toHex(process.env.L4_CONTRACT_ID ?? 'sepolia-ts-operator-v3'));
  const operator = SepoliaExecutionOperator.fromPrivateKey(config, privateKey);

  console.log('Contract ID:', contractId);
  console.log('ExecutionEngine:', config.executionEngineAddress);
  console.log('--- prepare (submitExecution + recordSubmission) ---');

  const prepared = await operator.prepare({ contractId });
  console.log('submitExecution tx:', operator.explorerUrl(prepared.submitTxHash));
  console.log('batchId:', prepared.batchId);
  console.log('executionBlock:', prepared.executionBlock.toString());

  console.log('--- waiting 12 blocks ---');
  await operator.waitForConfirmations(prepared.executionBlock);

  console.log('--- confirm (confirmSettlement -> SETTLED) ---');
  const done = await operator.confirm(prepared);
  console.log('confirmSettlement tx:', operator.explorerUrl(done.confirmTxHash));
  console.log('fsmState:', done.fsmState, '(9 = SETTLED)');
  console.log('Layer 4 operator cycle complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
