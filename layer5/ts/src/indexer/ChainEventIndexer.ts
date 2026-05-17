import {
  decodeEventLog,
  type Address,
  type Hex,
  type Log,
  type PublicClient,
} from 'viem';
import type { L5IndexerTargets } from '../config/loadDeployments.js';
import { L5EventIndexer } from './L5EventIndexer.js';
import type { AuditEventKind, AuditLogEntry } from '../types/index.js';

const executionEngineAbi = [
  {
    type: 'event',
    name: 'ExecutionInitiated',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'batchId', type: 'bytes32', indexed: true },
      { name: 'obligationsCount', type: 'uint256', indexed: false },
      { name: 'executor', type: 'address', indexed: true },
      { name: 'timestamp', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TransactionSubmitted',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'txHash', type: 'bytes32', indexed: true },
      { name: 'nonce', type: 'uint256', indexed: false },
      { name: 'gasLimit', type: 'uint256', indexed: false },
      { name: 'maxFeePerGas', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TransactionConfirmed',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'txHash', type: 'bytes32', indexed: true },
      { name: 'blockNumber', type: 'uint256', indexed: false },
      { name: 'confirmationDepth', type: 'uint256', indexed: false },
      { name: 'gasUsed', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'ContractSettled',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'txHash', type: 'bytes32', indexed: false },
    ],
  },
] as const;

const KIND_BY_EVENT: Record<string, AuditEventKind> = {
  ExecutionInitiated: 'ExecutionInitiated',
  TransactionSubmitted: 'TransactionSubmitted',
  TransactionConfirmed: 'TransactionConfirmed',
  ContractSettled: 'ContractSettled',
};

const L4_EXECUTION_KINDS = new Set<AuditEventKind>([
  'ExecutionInitiated',
  'TransactionSubmitted',
  'TransactionConfirmed',
  'ContractSettled',
]);

/** L4 ExecutionEngine + optional L5 gate contracts. */
export class ChainEventIndexer {
  private readonly l5Indexer?: L5EventIndexer;

  constructor(
    private readonly client: PublicClient,
    private readonly executionEngine: Address,
    l5Targets?: L5IndexerTargets,
  ) {
    if (l5Targets) this.l5Indexer = new L5EventIndexer(client, l5Targets);
  }

  async fetchL4Timeline(contractId: Hex, fromBlock: bigint, toBlock: bigint): Promise<AuditLogEntry[]> {
    return this.fetchTimeline(contractId, fromBlock, toBlock);
  }

  async fetchMergedTimeline(contractId: Hex, fromBlock: bigint, toBlock: bigint): Promise<AuditLogEntry[]> {
    const l4 = await this.fetchTimeline(contractId, fromBlock, toBlock);
    if (!this.l5Indexer) return l4;
    const l5 = await this.l5Indexer.fetchEvents(contractId, fromBlock, toBlock);
    return [...l4, ...l5].sort((a, b) => {
      if (a.blockNumber === b.blockNumber) return a.logIndex - b.logIndex;
      return Number(a.blockNumber - b.blockNumber);
    });
  }

  /** L4 execution events only (settlement bundle correlation). */
  filterExecutionEvents(events: AuditLogEntry[]): AuditLogEntry[] {
    return events.filter((e) => L4_EXECUTION_KINDS.has(e.kind));
  }

  async fetchTimeline(contractId: Hex, fromBlock: bigint, toBlock: bigint): Promise<AuditLogEntry[]> {
    const logs = await this.client.getLogs({
      address: this.executionEngine,
      fromBlock,
      toBlock,
    });

    const entries: AuditLogEntry[] = [];
    for (let i = 0; i < logs.length; i++) {
      const entry = this.tryNormalize(logs[i]!, i);
      if (entry && entry.contractId === contractId) entries.push(entry);
    }
    return entries;
  }

  private tryNormalize(log: Log, logIndex: number): AuditLogEntry | null {
    try {
      const decoded = decodeEventLog({
        abi: executionEngineAbi,
        data: log.data,
        topics: log.topics,
      });
      const kind = KIND_BY_EVENT[decoded.eventName];
      if (!kind) return null;
      const args = decoded.args as Record<string, unknown> & { contractId: Hex };
      return {
        kind,
        contractId: args.contractId,
        blockNumber: log.blockNumber ?? 0n,
        txHash: log.transactionHash ?? '0x',
        logIndex,
        layer: 'L4',
        args,
      };
    } catch {
      return null;
    }
  }
}
