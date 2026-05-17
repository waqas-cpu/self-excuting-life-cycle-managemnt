import type { Hex, PublicClient } from 'viem';
import { CONFIRMATION_DEPTH, POLL_INTERVAL_MS } from '../constants.js';
import { Layer4Error, L4_ERROR_CODES } from '../errors/Layer4Error.js';
import type { SettlementResult } from '../types/index.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ConfirmationTracker {
  constructor(
    private readonly publicClient: PublicClient,
    private readonly requiredConfirmations = CONFIRMATION_DEPTH,
    private readonly pollIntervalMs = POLL_INTERVAL_MS,
    private readonly stuckBlockThreshold = 50,
  ) {}

  async track(txHash: Hex, contractId: Hex): Promise<SettlementResult> {
    const submittedAtBlock = await this.publicClient.getBlockNumber();
    let currentDepth = 0;

    while (currentDepth < this.requiredConfirmations) {
      await sleep(this.pollIntervalMs);

      const receipt = await this.publicClient.getTransactionReceipt({ hash: txHash }).catch(() => null);
      const currentBlock = await this.publicClient.getBlockNumber();

      if (!receipt) {
        if (currentBlock - submittedAtBlock > BigInt(this.stuckBlockThreshold)) {
          return { status: 'stuck', txHash, contractId };
        }
        continue;
      }

      if (receipt.status === 'reverted') {
        return {
          status: 'reverted',
          txHash,
          contractId,
          revertReason: 'on-chain revert',
        };
      }

      currentDepth = Number(currentBlock - receipt.blockNumber);
      if (currentDepth >= this.requiredConfirmations) {
        return {
          status: 'confirmed',
          txHash,
          contractId,
          confirmationDepth: currentDepth,
          gasUsed: receipt.gasUsed,
        };
      }
    }

    throw new Layer4Error(
      L4_ERROR_CODES.ERR_SCR_CONFIRMATION_TIMEOUT,
      'Confirmation timeout',
      contractId,
    );
  }
}
