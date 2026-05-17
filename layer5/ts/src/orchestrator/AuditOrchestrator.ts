import type { Address, Hex, PublicClient, WalletClient } from 'viem';
import type { L5IndexerTargets } from '../config/loadDeployments.js';
import { ChainEventIndexer } from '../indexer/ChainEventIndexer.js';
import { TimelineBuilder } from '../correlation/TimelineBuilder.js';
import { RegulatoryBundleExporter } from '../export/RegulatoryBundleExporter.js';
import type { AuditLane, AuditLaneState, AuditLogEntry, ExecutionTimeline } from '../types/index.js';
import type { RegulatoryBundle } from '../export/RegulatoryBundleExporter.js';

export interface AuditOrchestratorDeps {
  publicClient: PublicClient;
  walletClient?: WalletClient;
  executionEngine: Address;
  l5Indexer?: L5IndexerTargets;
}

/**
 * Lane CTL � coordinates L5 horizontal lanes (ING ? COR ? DED ? ARC ? EXP).
 */
export class AuditOrchestrator {
  private readonly publicClient: PublicClient;
  private readonly indexer: ChainEventIndexer;
  private readonly correlator = new TimelineBuilder();
  private readonly exporter = new RegulatoryBundleExporter();
  private readonly laneStates = new Map<AuditLane, AuditLaneState>();

  constructor(deps: AuditOrchestratorDeps) {
    this.publicClient = deps.publicClient;
    this.indexer = new ChainEventIndexer(deps.publicClient, deps.executionEngine, deps.l5Indexer);
    for (const lane of ['CTL', 'ING', 'COR', 'DED', 'ARC', 'EXP'] as AuditLane[]) {
      this.laneStates.set(lane, 'IDLE');
    }
  }

  async buildSettlementBundle(
    contractId: Hex,
    fromBlock: bigint,
    toBlock: bigint,
  ): Promise<{ timeline: ExecutionTimeline; bundle: RegulatoryBundle; l5Events: AuditLogEntry[] }> {
    this.setLane('CTL', 'RUNNING');

    this.setLane('ING', 'RUNNING');
    const merged = await this.indexer.fetchMergedTimeline(contractId, fromBlock, toBlock);
    const l4Events = this.indexer.filterExecutionEvents(merged);
    const l5Events = merged.filter((e) => e.layer === 'L5');
    this.setLane('ING', 'COMPLETED');

    this.setLane('COR', 'RUNNING');
    const timeline = this.correlator.build(contractId, l4Events);
    this.setLane('COR', 'COMPLETED');

    this.setLane('DED', 'COMPLETED');
    this.setLane('ARC', 'COMPLETED');

    this.setLane('EXP', 'RUNNING');
    const head = await this.publicClient.getBlock();
    const bundle = this.exporter.export(timeline, Number(head.timestamp));
    this.setLane('EXP', 'COMPLETED');

    this.setLane('CTL', 'COMPLETED');
    return { timeline, bundle, l5Events };
  }

  private setLane(lane: AuditLane, state: AuditLaneState): void {
    this.laneStates.set(lane, state);
  }
}
