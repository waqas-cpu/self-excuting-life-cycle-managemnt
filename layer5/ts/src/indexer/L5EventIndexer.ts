import {
  decodeEventLog,
  type Abi,
  type Address,
  type Hex,
  type Log,
  type PublicClient,
} from 'viem';
import type { AuditLogEntry } from '../types/index.js';
import type { L5IndexerTargets } from '../config/loadDeployments.js';
import {
  auditTrailRegistryAbi,
  disputeResolutionAbi,
  immutableEventLogAbi,
  regulatoryRegistryAbi,
  zkProofAnchorAbi,
} from '../abis/l5Abis.js';
import { L5_KIND_BY_EVENT } from './l5EventKinds.js';

type SourceContract =
  | 'immutableEventLog'
  | 'zkProofAnchor'
  | 'regulatoryRegistry'
  | 'disputeResolution'
  | 'auditTrailRegistry';

/** GATE-L5-001..004: index L5 contract logs for a contractId. */
export class L5EventIndexer {
  constructor(
    private readonly client: PublicClient,
    private readonly targets: L5IndexerTargets,
  ) {}

  async fetchEvents(contractId: Hex, fromBlock: bigint, toBlock: bigint): Promise<AuditLogEntry[]> {
    const specs: { source: SourceContract; address: Address; abi: Abi }[] = [
      { source: 'immutableEventLog', address: this.targets.immutableEventLog, abi: immutableEventLogAbi },
      { source: 'zkProofAnchor', address: this.targets.zkProofAnchor, abi: zkProofAnchorAbi },
      { source: 'regulatoryRegistry', address: this.targets.regulatoryRegistry, abi: regulatoryRegistryAbi },
      { source: 'disputeResolution', address: this.targets.disputeResolution, abi: disputeResolutionAbi },
    ];
    if (this.targets.auditTrailRegistry) {
      specs.push({
        source: 'auditTrailRegistry',
        address: this.targets.auditTrailRegistry,
        abi: auditTrailRegistryAbi,
      });
    }

    const entries: AuditLogEntry[] = [];
    for (const spec of specs) {
      const logs = await this.client.getLogs({
        address: spec.address,
        fromBlock,
        toBlock,
      });
      for (let i = 0; i < logs.length; i++) {
        const entry = this.tryNormalize(logs[i]!, i, spec.abi, spec.source);
        if (entry && entry.contractId === contractId) entries.push(entry);
      }
    }

    return entries.sort((a, b) => {
      if (a.blockNumber === b.blockNumber) return a.logIndex - b.logIndex;
      return Number(a.blockNumber - b.blockNumber);
    });
  }

  private tryNormalize(
    log: Log,
    logIndex: number,
    abi: Abi,
    l5Contract: SourceContract,
  ): AuditLogEntry | null {
    try {
      const decoded = decodeEventLog({ abi, data: log.data, topics: log.topics });
      const eventName = decoded.eventName;
      if (!eventName) return null;
      const kind = L5_KIND_BY_EVENT[eventName];
      if (!kind) return null;

      const args = decoded.args as unknown as Record<string, unknown>;
      const contractId = args.contractId as Hex | undefined;
      if (!contractId) return null;

      return {
        kind,
        contractId,
        blockNumber: log.blockNumber ?? 0n,
        txHash: log.transactionHash ?? '0x',
        logIndex,
        layer: 'L5',
        l5Contract,
        args,
      };
    } catch {
      return null;
    }
  }
}
