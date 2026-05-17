/**
 * Layer 2 (Groq) -> Layer 3 submitEvaluation on Sepolia.
 *
 * Prereqs: layer4/.env (SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY), layer2/.env (GROQ_API_KEY)
 * Usage (from layer2): npm run build && npm run l2-l3:sepolia
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  http,
  keccak256,
  parseAbi,
  toHex,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';

import { runLlmEvaluation } from '../dist/lib/evaluator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const layer2Root = join(__dirname, '..');
const layer4Root = join(layer2Root, '../layer4');

const CONTRACT_ID = keccak256(toHex('sepolia-l2-groq-v1'));
const CONDITION_ID = keccak256(toHex('sepolia-l2-groq-condition'));

const S1 = keccak256(toHex('sepolia-oracle-1'));
const S2 = keccak256(toHex('sepolia-oracle-2'));
const S3 = keccak256(toHex('sepolia-oracle-3'));

const engineAbi = parseAbi([
  'function registeredOracles(bytes32 source) view returns (bool)',
  'function registerOracleSource(bytes32 source, address signer, uint256 maxAge)',
  'function fsmState(bytes32 contractId) view returns (uint8)',
  'function governanceSetState(bytes32 contractId, uint8 newState)',
  'function submitEvaluation(bytes32 contractId, (bytes32 conditionId, bytes32 inputHash, bool met, uint256 confidenceBps, bytes32 outputCommitment, bytes zkProof, uint256[] publicInputs, bytes32 modelVersion, uint256 evaluatedAt, (bytes32 source, bytes32 hash, bytes attestation, uint256 timestamp, uint256 confidence)[] evidence, string reasoningURI, bool hasMultiModelConsensus) packet) returns (bool transitionApproved, uint8 nextState)',
  'function disputeDeadline(bytes32 contractId) view returns (uint256)',
  'function disputeWindowSeconds() view returns (uint256)',
]);

const registryAbi = parseAbi([
  'function getConditionHash(bytes32 contractId) view returns (bytes32)',
  'function registerCondition(bytes32 contractId, bytes32 conditionId, bytes32 modelVersion)',
]);

function loadEnvFile(path: string): void {
  const raw = readFileSync(path, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

async function main(): Promise<void> {
  loadEnvFile(join(layer4Root, '.env'));
  loadEnvFile(join(layer2Root, '.env'));

  const rpcUrl = process.env.SEPOLIA_RPC_URL;
  const pk = process.env.DEPLOYER_PRIVATE_KEY as Hex | undefined;
  if (!rpcUrl || !pk) {
    throw new Error('Set SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY in layer4/.env');
  }
  if (!process.env.GROQ_API_KEY?.length) {
    throw new Error('Set GROQ_API_KEY in layer2/.env');
  }

  const deployPath = join(layer4Root, 'deployments/sepolia.json');
  const deploy = JSON.parse(readFileSync(deployPath, 'utf8')) as {
    contractEngine: Hex;
    conditionRegistry: Hex;
    modelVersion: Hex;
  };

  const account = privateKeyToAccount(pk);
  const publicClient = createPublicClient({ chain: sepolia, transport: http(rpcUrl) });
  const wallet = createWalletClient({ account, chain: sepolia, transport: http(rpcUrl) });

  const block = await publicClient.getBlock();
  const ts = Number(block.timestamp);

  const h1 = keccak256(toHex('sepolia-groq-dp1'));
  const h2 = keccak256(toHex('sepolia-groq-dp2'));
  const h3 = keccak256(toHex('sepolia-groq-dp3'));

  const sig1 = await account.sign({ hash: h1 });
  const sig2 = await account.sign({ hash: h2 });
  const sig3 = await account.sign({ hash: h3 });

  const oraclePoints = [
    { source: 'sepolia-oracle-1', value: 150n, timestamp: ts, attestation: sig1, confidence: 0.92, roundId: 1n },
    { source: 'sepolia-oracle-2', value: 155n, timestamp: ts, attestation: sig2, confidence: 0.94, roundId: 2n },
    { source: 'sepolia-oracle-3', value: 160n, timestamp: ts, attestation: sig3, confidence: 0.96, roundId: 3n },
  ];

  console.log('--- Layer 2: Groq evaluation ---');
  const { result: evalResult, rawResponse } = await runLlmEvaluation({
    contractId: CONTRACT_ID,
    conditionSummary:
      'Contract condition: all three oracle sources must report metric value >= 100. Threshold is clearly met if every source value is 100 or higher.',
    oraclePoints,
    logsRoot: join(layer2Root, 'logs'),
  });

  console.log('met:', evalResult.met, 'confidence:', evalResult.confidence);
  console.log('reasoningHash:', evalResult.reasoningHash);
  console.log('publicInputHash (outputCommitment):', evalResult.publicInputHash);

  const confidenceBps = Math.round(evalResult.confidence * 10_000);
  if (evalResult.met && confidenceBps < 7500) {
    throw new Error(`L3 rejects met=true below 7500 bps (got ${confidenceBps})`);
  }
  const needsConsensus = evalResult.met && confidenceBps >= 7500 && confidenceBps < 9500;

  const evidence = [
    { source: S1, hash: h1, attestation: sig1, timestamp: BigInt(ts), confidence: 8500n },
    { source: S2, hash: h2, attestation: sig2, timestamp: BigInt(ts), confidence: 8800n },
    { source: S3, hash: h3, attestation: sig3, timestamp: BigInt(ts), confidence: 9000n },
  ] as const;

  const inputHash = keccak256(
    encodeAbiParameters(
      [
        {
          type: 'tuple[]',
          components: [
            { name: 'source', type: 'bytes32' },
            { name: 'hash', type: 'bytes32' },
            { name: 'attestation', type: 'bytes' },
            { name: 'timestamp', type: 'uint256' },
            { name: 'confidence', type: 'uint256' },
          ],
        },
        { type: 'bytes32' },
      ],
      [evidence, deploy.modelVersion],
    ),
  );

  const outputCommitment = evalResult.publicInputHash;
  const publicInputs = [BigInt(outputCommitment)];

  console.log('--- Layer 3: on-chain setup + submitEvaluation ---');

  for (const [source, label] of [
    [S1, 'oracle-1'],
    [S2, 'oracle-2'],
    [S3, 'oracle-3'],
  ] as const) {
    const reg = await publicClient.readContract({
      address: deploy.contractEngine,
      abi: engineAbi,
      functionName: 'registeredOracles',
      args: [source],
    });
    if (!reg) {
      const hash = await wallet.writeContract({
        address: deploy.contractEngine,
        abi: engineAbi,
        functionName: 'registerOracleSource',
        args: [source, account.address, 7n * 24n * 60n * 60n],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      console.log('registered', label, hash);
    }
  }

  const cond = await publicClient.readContract({
    address: deploy.conditionRegistry,
    abi: registryAbi,
    functionName: 'getConditionHash',
    args: [CONTRACT_ID],
  });
  if (cond === '0x0000000000000000000000000000000000000000000000000000000000000000') {
    const hash = await wallet.writeContract({
      address: deploy.conditionRegistry,
      abi: registryAbi,
      functionName: 'registerCondition',
      args: [CONTRACT_ID, CONDITION_ID, deploy.modelVersion],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log('registerCondition', hash);
  }

  const stateBefore = await publicClient.readContract({
    address: deploy.contractEngine,
    abi: engineAbi,
    functionName: 'fsmState',
    args: [CONTRACT_ID],
  });

  const statePath = join(layer4Root, 'deployments/sepolia-l2-groq-state.json');
  const FSM_TRIGGERED = 4;
  const FSM_SETTLEMENT_PENDING = 8;
  const FSM_SETTLED = 9;

  if (stateBefore >= FSM_SETTLEMENT_PENDING) {
    console.log(
      `fsmState ${stateBefore}  L2/L3 already advanced (? SETTLEMENT_PENDING). Skipping submitEvaluation.`,
    );
    console.log('Continue with: layer4/scripts/sepolia-groq-l4-l5.ps1');
    return;
  }

  if (stateBefore === FSM_TRIGGERED) {
    console.log('fsmState TRIGGERED (4)  skipping submitEvaluation (re-run safe).');
    console.log('Continue with: layer4/scripts/sepolia-groq-l4-l5.ps1');
    return;
  }

  const state = stateBefore;
  if (state !== 3) {
    const hash = await wallet.writeContract({
      address: deploy.contractEngine,
      abi: engineAbi,
      functionName: 'governanceSetState',
      args: [CONTRACT_ID, 3],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log('governanceSetState -> MONITORING (3)', hash);
  }

  const packet = {
    conditionId: CONDITION_ID,
    inputHash,
    met: evalResult.met,
    confidenceBps: BigInt(confidenceBps),
    outputCommitment,
    zkProof: '0x01' as Hex,
    publicInputs,
    modelVersion: deploy.modelVersion,
    evaluatedAt: BigInt(ts),
    evidence: [...evidence],
    reasoningURI: 'sepolia-l2-groq-v1',
    hasMultiModelConsensus: needsConsensus,
  };

  const submitHash = await wallet.writeContract({
    address: deploy.contractEngine,
    abi: engineAbi,
    functionName: 'submitEvaluation',
    args: [CONTRACT_ID, packet],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: submitHash });

  const fsmAfter = await publicClient.readContract({
    address: deploy.contractEngine,
    abi: engineAbi,
    functionName: 'fsmState',
    args: [CONTRACT_ID],
  });
  const ddl = await publicClient.readContract({
    address: deploy.contractEngine,
    abi: engineAbi,
    functionName: 'disputeDeadline',
    args: [CONTRACT_ID],
  });

  const outDir = join(layer4Root, 'deployments');
  mkdirSync(outDir, { recursive: true });

  let preserved: Record<string, unknown> = {};
  try {
    preserved = JSON.parse(readFileSync(statePath, 'utf8')) as Record<string, unknown>;
  } catch {
    /* first run */
  }
  const l4Keys = ['txHash', 'executionBlock', 'batchId', 'execId', 'obligationHash'] as const;
  const l4Preserve = Object.fromEntries(
    l4Keys.filter((k) => preserved[k] !== undefined).map((k) => [k, preserved[k]]),
  );

  writeFileSync(
    statePath,
    JSON.stringify(
      {
        contractId: CONTRACT_ID,
        conditionId: CONDITION_ID,
        inputHash,
        outputCommitment,
        confidenceBps,
        met: evalResult.met,
        hasMultiModelConsensus: needsConsensus,
        modelVersion: deploy.modelVersion,
        disputeDeadline: ddl.toString(),
        fsmState: Number(fsmAfter),
        submitTxHash: submitHash,
        groqRawResponsePreview: rawResponse.slice(0, 500),
        ...l4Preserve,
      },
      null,
      2,
    ),
  );

  console.log('submitEvaluation tx:', `https://sepolia.etherscan.io/tx/${submitHash}`);
  console.log('fsmState after:', fsmAfter, '(4 = TRIGGERED)');
  console.log('disputeDeadline:', ddl.toString());
  console.log('state written:', statePath);
  console.log('status:', receipt.status === 'success' && fsmAfter === 4 ? 'OK' : 'CHECK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
