import type { Address, Hex } from 'viem';

export type Lane = 'CTL' | 'TXB' | 'AUTH' | 'NET' | 'FIN' | 'SFT';
export type LaneState = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export type ExecutionFsmState =
  | 'IDLE'
  | 'PREPARING'
  | 'AUTHORIZING'
  | 'SUBMITTING'
  | 'MEMPOOL'
  | 'CONFIRMING'
  | 'FINALIZED'
  | 'ROLLED_BACK'
  | 'FAILED';

export interface Obligation {
  token: Address;
  partitionId: Hex;
  to: Address;
  value: bigint;
  data: Hex;
  obligationType: number;
}

export interface ExecutionRequest {
  contractId: Hex;
  obligationHash: Hex;
  oracleSnapshotHash: Hex;
  zkProof: Hex;
  obligations: Obligation[];
  disputeDeadline: bigint;
}

export interface TransactionRequest {
  readonly to: Address;
  readonly value: bigint;
  readonly data: Hex;
  readonly gasLimit: bigint;
  readonly maxFeePerGas: bigint;
  readonly maxPriorityFeePerGas: bigint;
  readonly nonce: number;
  readonly chainId: number;
  readonly type: 'eip1559';
}

export interface ExecutionContext {
  readonly executionId: Hex;
  readonly contractId: Hex;
  readonly obligation: Obligation;
  readonly zkProof: Hex;
  readonly laneStates: Map<Lane, LaneState>;
  readonly createdAt: number;
  readonly deadline: number;
}

export interface ExecutionBundle {
  contractId: Hex;
  transactions: TransactionRequest[];
  batchId: Hex;
  eip712Digest: Hex;
}

export interface SettlementResult {
  status: 'confirmed' | 'reverted' | 'stuck' | 'timeout';
  txHash: Hex;
  contractId: Hex;
  revertReason?: string;
  confirmationDepth?: number;
  gasUsed?: bigint;
}
