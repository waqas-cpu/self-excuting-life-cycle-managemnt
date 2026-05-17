import type { PublicClient } from 'viem';
import { Layer4Error, L4_ERROR_CODES } from '../errors/Layer4Error.js';
import { GAS_STRATEGY } from '../constants.js';
import type { TransactionRequest } from '../types/index.js';

export class GasOptimizer {
  constructor(private readonly publicClient: PublicClient) {}

  async enrich(tx: Omit<TransactionRequest, 'gasLimit' | 'maxFeePerGas' | 'maxPriorityFeePerGas'>): Promise<TransactionRequest> {
    const estimated = await this.publicClient.estimateGas({
      account: tx.to,
      to: tx.to,
      value: tx.value,
      data: tx.data,
    });

    const gasLimit = BigInt(
      Math.min(
        Number((estimated * 125n) / 100n),
        Number(GAS_STRATEGY.maxGasPerTx),
      ),
    );

    const block = await this.publicClient.getBlock();
    const baseFee = block.baseFeePerGas ?? 0n;
    const maxPriorityFeePerGas = await this.publicClient.estimateMaxPriorityFeePerGas().catch(() => 1_000_000n);
    let maxFeePerGas = baseFee * 2n + maxPriorityFeePerGas;

    if (maxFeePerGas > GAS_STRATEGY.maxFeePerGasCap) {
      throw new Layer4Error(
        L4_ERROR_CODES.ERR_GO_GAS_CAP_EXCEEDED,
        'maxFeePerGas exceeds cap',
        tx.to as `0x${string}`,
      );
    }

    return {
      ...tx,
      gasLimit,
      maxFeePerGas,
      maxPriorityFeePerGas,
    };
  }

  bumpGas(maxFeePerGas: bigint, attempt: number): bigint {
    if (attempt >= GAS_STRATEGY.maxRetries) {
      throw new Layer4Error(L4_ERROR_CODES.ERR_GO_MAX_RETRIES_EXHAUSTED, 'Max gas retries', '0x');
    }
    return BigInt(Math.floor(Number(maxFeePerGas) * GAS_STRATEGY.retryGasBump ** attempt));
  }
}
