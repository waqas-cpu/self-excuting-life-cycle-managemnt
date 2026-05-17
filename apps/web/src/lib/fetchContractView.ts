import {
  ChainEventIndexer,
  TimelineBuilder,
  RegulatoryBundleExporter,
  type AuditLogEntry,
} from '@layer5/audit-trail/client';
import { createPublicClient, http, type Hex, type PublicClient } from 'viem';
import { sepolia } from 'viem/chains';
import { l4Deploy, l5Deploy } from '@/config/deployments';
import { fsmLabel } from '@/config/fsm';

const engineAbi = [
  {
    type: 'function',
    name: 'fsmState',
    inputs: [{ name: 'contractId', type: 'bytes32' }],
    outputs: [{ type: 'uint8' }],
    stateMutability: 'view',
  },
] as const;

const eventLogAbi = [
  {
    type: 'function',
    name: 'transitionCount',
    inputs: [{ name: 'contractId', type: 'bytes32' }],
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
] as const;

/** Many public Sepolia RPCs reject eth_getLogs ranges above 50_000 blocks. */
const MAX_LOG_BLOCK_RANGE = 49_000n;
const HINT_LOOKBACK = 12_000n;
const HINT_LOOKAHEAD = 37_000n;

/** Window for log scans — keeps range ≤ MAX_LOG_BLOCK_RANGE. */
export function resolveLogBlockRange(
  head: bigint,
  executionBlockHint?: bigint,
): { from: bigint; to: bigint } {
  if (executionBlockHint !== undefined && executionBlockHint > 0n) {
    let from =
      executionBlockHint > HINT_LOOKBACK ? executionBlockHint - HINT_LOOKBACK : 0n;
    let to = executionBlockHint + HINT_LOOKAHEAD;
    if (to > head) to = head;
    if (to <= from) to = from + 1n;
    if (to - from > MAX_LOG_BLOCK_RANGE) {
      to = from + MAX_LOG_BLOCK_RANGE;
      if (to > head) {
        to = head;
        from = head > MAX_LOG_BLOCK_RANGE ? head - MAX_LOG_BLOCK_RANGE : 0n;
      }
    }
    return { from, to };
  }

  const from = head > MAX_LOG_BLOCK_RANGE ? head - MAX_LOG_BLOCK_RANGE : 0n;
  return { from, to: head };
}

export interface ContractView {
  contractId: Hex;
  fsmState: number;
  fsmLabel: string;
  l5Transitions: bigint;
  events: AuditLogEntry[];
  l4Events: AuditLogEntry[];
  l5Events: AuditLogEntry[];
  timelineDigest: Hex | null;
  bundleJson: string | null;
  headBlock: bigint;
}

export function createSepoliaClient(rpcUrl: string): PublicClient {
  return createPublicClient({ chain: sepolia, transport: http(rpcUrl) });
}

export async function fetchContractView(
  client: PublicClient,
  contractId: Hex,
  executionBlockHint?: bigint,
): Promise<ContractView> {
  const head = await client.getBlockNumber();
  const { from, to } = resolveLogBlockRange(head, executionBlockHint);

  const [fsmState, l5Transitions] = await Promise.all([
    client.readContract({
      address: l4Deploy.contractEngine,
      abi: engineAbi,
      functionName: 'fsmState',
      args: [contractId],
    }),
    client.readContract({
      address: l5Deploy.immutableEventLog,
      abi: eventLogAbi,
      functionName: 'transitionCount',
      args: [contractId],
    }),
  ]);

  const indexer = new ChainEventIndexer(client, l4Deploy.executionEngine, {
    immutableEventLog: l5Deploy.immutableEventLog,
    zkProofAnchor: l5Deploy.zkProofAnchor,
    regulatoryRegistry: l5Deploy.regulatoryRegistry,
    disputeResolution: l5Deploy.disputeResolution,
    auditTrailRegistry: l5Deploy.auditTrailRegistry,
  });

  const merged = await indexer.fetchMergedTimeline(contractId, from, to);
  const l4Events = indexer.filterExecutionEvents(merged);
  const l5Events = merged.filter((e) => e.layer === 'L5');

  let timelineDigest: Hex | null = null;
  let bundleJson: string | null = null;
  try {
    const timeline = new TimelineBuilder().build(contractId, l4Events);
    timelineDigest = timeline.digest;
    const block = await client.getBlock();
    const bundle = new RegulatoryBundleExporter().export(timeline, Number(block.timestamp));
    bundleJson = JSON.stringify(bundle, null, 2);
  } catch {
    /* incomplete L4 event set on chain index */
  }

  return {
    contractId,
    fsmState: Number(fsmState),
    fsmLabel: fsmLabel(Number(fsmState)),
    l5Transitions,
    events: merged,
    l4Events,
    l5Events,
    timelineDigest,
    bundleJson,
    headBlock: head,
  };
}
