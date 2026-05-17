import { keccak256, encodePacked, type Hex, type PublicClient, type WalletClient } from 'viem';
import type {
  ExecutionContext,
  ExecutionFsmState,
  ExecutionRequest,
  Lane,
  LaneState,
  SettlementResult,
} from '../types/index.js';
import { TransactionBuilder, type TransactionBuilderConfig } from '../builder/TransactionBuilder.js';
import { ConfirmationTracker } from '../fin/ConfirmationTracker.js';
import { EXECUTION_DEADLINE_SECONDS } from '../constants.js';
import { Layer4Error, L4_ERROR_CODES } from '../errors/Layer4Error.js';

export interface OrchestratorDeps {
  publicClient: PublicClient;
  walletClient?: WalletClient;
  builderConfig: TransactionBuilderConfig;
}

/**
 * Lane 1 (CTL) — coordinates horizontal lanes per layer 4 horizontal decomposition.
 */
export class ExecutionOrchestrator {
  private readonly builder: TransactionBuilder;
  private readonly confirmer: ConfirmationTracker;
  private readonly executions = new Map<Hex, ExecutionFsmState>();

  constructor(private readonly deps: OrchestratorDeps) {
    this.builder = new TransactionBuilder(deps.publicClient, deps.builderConfig);
    this.confirmer = new ConfirmationTracker(deps.publicClient);
  }

  async execute(request: ExecutionRequest): Promise<SettlementResult> {
    const executionId = this.deriveExecutionId(request);
    const ctx = this.createContext(request, executionId);

    this.setState(executionId, 'PREPARING');
    this.setLane(ctx, 'CTL', 'RUNNING');

    try {
      const bundle = await this.runTxb(ctx, request);
      this.setLane(ctx, 'TXB', 'COMPLETED');

      this.setState(executionId, 'AUTHORIZING');
      await this.runAuth(ctx, request);
      this.setLane(ctx, 'AUTH', 'COMPLETED');

      this.setState(executionId, 'SUBMITTING');
      const txHash = await this.runNet(bundle);
      this.setLane(ctx, 'NET', 'COMPLETED');

      this.setState(executionId, 'CONFIRMING');
      const result = await this.runFin(txHash, request.contractId);
      this.setLane(ctx, 'FIN', 'COMPLETED');

      this.setLane(ctx, 'SFT', 'COMPLETED');
      this.setState(executionId, result.status === 'confirmed' ? 'FINALIZED' : 'FAILED');
      return result;
    } catch (err) {
      this.setState(executionId, 'FAILED');
      this.setLane(ctx, 'SFT', 'FAILED');
      throw err;
    }
  }

  private createContext(request: ExecutionRequest, executionId: Hex): ExecutionContext {
    const now = Math.floor(Date.now() / 1000);
    const laneStates = new Map<Lane, LaneState>([
      ['CTL', 'IDLE'],
      ['TXB', 'IDLE'],
      ['AUTH', 'IDLE'],
      ['NET', 'IDLE'],
      ['FIN', 'IDLE'],
      ['SFT', 'IDLE'],
    ]);

    return {
      executionId,
      contractId: request.contractId,
      obligation: request.obligations[0]!,
      zkProof: request.zkProof,
      laneStates,
      createdAt: now,
      deadline: now + EXECUTION_DEADLINE_SECONDS,
    };
  }

  private deriveExecutionId(request: ExecutionRequest): Hex {
    return keccak256(
      encodePacked(
        ['bytes32', 'bytes32', 'uint256'],
        [request.contractId, request.obligationHash, BigInt(request.obligations.length)],
      ),
    );
  }

  private async runTxb(ctx: ExecutionContext, request: ExecutionRequest) {
    if (Date.now() / 1000 > ctx.deadline) {
      throw new Layer4Error(L4_ERROR_CODES.ERR_SCR_CONFIRMATION_TIMEOUT, 'Orchestration deadline', ctx.executionId);
    }
    this.setLane(ctx, 'TXB', 'RUNNING');
    return this.builder.buildExecutionBundle(request);
  }

  private async runAuth(ctx: ExecutionContext, request: ExecutionRequest): Promise<void> {
    this.setLane(ctx, 'AUTH', 'RUNNING');
    if (!request.zkProof || request.zkProof === '0x') {
      throw new Layer4Error(L4_ERROR_CODES.ERR_MEG_ZK_PROOF_INVALID, 'Missing ZK proof', ctx.executionId);
    }
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (now <= request.disputeDeadline) {
      throw new Layer4Error(
        L4_ERROR_CODES.ERR_MEG_DISPUTE_WINDOW_ACTIVE,
        'Dispute window open',
        ctx.executionId,
      );
    }
  }

  private async runNet(bundle: Awaited<ReturnType<TransactionBuilder['buildExecutionBundle']>>): Promise<Hex> {
    const wallet = this.deps.walletClient;
    if (!wallet) {
      throw new Layer4Error(L4_ERROR_CODES.ERR_TB_INVALID_CALLDATA, 'Wallet client required for submit', bundle.batchId);
    }
    const tx = bundle.transactions[0]!;
    const account = wallet.account;
    if (!account) {
      throw new Layer4Error(L4_ERROR_CODES.ERR_TB_INVALID_CALLDATA, 'Wallet account required', bundle.batchId);
    }
    const hash = await wallet.sendTransaction({
      account,
      to: tx.to,
      value: tx.value,
      data: tx.data,
      gas: tx.gasLimit,
      maxFeePerGas: tx.maxFeePerGas,
      maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
      chain: wallet.chain,
    });
    return hash;
  }

  private async runFin(txHash: Hex, contractId: Hex): Promise<SettlementResult> {
    return this.confirmer.track(txHash, contractId);
  }

  private setLane(ctx: ExecutionContext, lane: Lane, state: LaneState): void {
    ctx.laneStates.set(lane, state);
  }

  private setState(executionId: Hex, state: ExecutionFsmState): void {
    this.executions.set(executionId, state);
  }
}
