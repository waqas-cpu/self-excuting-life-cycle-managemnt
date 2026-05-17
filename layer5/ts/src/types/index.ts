import type { Address, Hex } from 'viem';

export type AuditLane = 'CTL' | 'ING' | 'COR' | 'DED' | 'ARC' | 'EXP';
export type AuditLaneState = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export type AuditEventKind =
  | 'ExecutionInitiated'
  | 'TransactionSubmitted'
  | 'TransactionConfirmed'
  | 'SettlementComplete'
  | 'ContractSettled'
  | 'ProofArchived'
  | 'RegulatoryReportGenerated'
  | 'RollbackExecuted'
  | 'IdempotencyViolation'
  | 'StateTransitioned'
  | 'ConditionTriggered'
  | 'CorrectionAppended'
  | 'ProofAnchored'
  | 'StorageLinked'
  | 'ReportAnchored'
  | 'DisputeRaised'
  | 'PanelVoteCast'
  | 'DisputeResolved'
  | 'PanelConvened'
  | 'DisputeEscalatedToDAO'
  | 'TimelineAnchored';

export interface AuditLogEntry {
  kind: AuditEventKind;
  contractId: Hex;
  blockNumber: bigint;
  txHash: Hex;
  logIndex: number;
  layer?: 'L4' | 'L5';
  l5Contract?: string;
  args: Record<string, unknown>;
}

export interface ExecutionTimeline {
  contractId: Hex;
  batchId?: Hex;
  executionTxHash?: Hex;
  proofId?: Hex;
  reportCid?: Hex;
  events: AuditLogEntry[];
  digest: Hex;
}

export interface SepoliaL5Deployments {
  chainId: number;
  immutableEventLog: Address;
  eventSourcing: Address;
  auditTrailRegistry: Address;
  zkProofAnchor: Address;
  regulatoryRegistry: Address;
  disputeResolution: Address;
  settlementHub: Address;
  auditCoordinator: Address;
  deployer: Address;
}

export interface SepoliaL4Deployments {
  executionEngine: Address;
  zkProofArchive: Address;
  regulatoryReporter: Address;
}

