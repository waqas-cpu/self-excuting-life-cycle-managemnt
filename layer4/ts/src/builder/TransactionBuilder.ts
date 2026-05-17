import {
  type Address,
  type Hex,
  type PublicClient,
  encodeFunctionData,
  keccak256,
  concat,
  toHex,
} from 'viem';
import { Layer4Error, L4_ERROR_CODES } from '../errors/Layer4Error.js';
import { EIP712_DOMAIN } from '../constants.js';
import { GasOptimizer } from '../gas/GasOptimizer.js';
import type { ExecutionBundle, ExecutionRequest, Obligation, TransactionRequest } from '../types/index.js';

const erc1400TransferAbi = [
  {
    name: 'transferByPartition',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'partition', type: 'bytes32' },
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'data', type: 'bytes' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

export interface TransactionBuilderConfig {
  chainId: number;
  executionEngineAddress: Address;
  safeAddress?: Address;
}

export class TransactionBuilder {
  private readonly gasOptimizer: GasOptimizer;
  private nonceCounter = 0;

  constructor(
    private readonly publicClient: PublicClient,
    private readonly config: TransactionBuilderConfig,
  ) {
    this.gasOptimizer = new GasOptimizer(publicClient);
  }

  async buildExecutionBundle(request: ExecutionRequest): Promise<ExecutionBundle> {
    if (request.obligations.length === 0) {
      throw new Layer4Error(L4_ERROR_CODES.ERR_TB_INVALID_CALLDATA, 'No obligations', request.contractId);
    }

    if (this.publicClient.chain?.id && this.publicClient.chain.id !== this.config.chainId) {
      throw new Layer4Error(
        L4_ERROR_CODES.ERR_TB_CHAIN_ID_MISMATCH,
        'Chain ID mismatch',
        request.contractId,
      );
    }

    const partialTxs = request.obligations.map((ob, index) =>
      this.buildObligationTx(request.contractId, ob, index),
    );

    const transactions: TransactionRequest[] = [];
    for (const partial of partialTxs) {
      const enriched = await this.gasOptimizer.enrich(partial);
      await this.preflightSimulate(enriched);
      transactions.push(enriched);
    }

    const batchId = keccak256(concat([request.contractId, toHex(Date.now())]));
    const eip712Digest = this.buildEIP712Digest(request.contractId, request.obligations);

    return { contractId: request.contractId, transactions, batchId, eip712Digest };
  }

  buildObligationCalldata(obligation: Obligation): Hex {
    return encodeFunctionData({
      abi: erc1400TransferAbi,
      functionName: 'transferByPartition',
      args: [obligation.partitionId, obligation.to, obligation.value, obligation.data],
    });
  }

  private buildObligationTx(contractId: Hex, obligation: Obligation, _index: number): Omit<
    TransactionRequest,
    'gasLimit' | 'maxFeePerGas' | 'maxPriorityFeePerGas'
  > {
    if (obligation.token === '0x0000000000000000000000000000000000000000' && obligation.value > 0n) {
      throw new Layer4Error(
        L4_ERROR_CODES.ERR_TB_INVALID_CALLDATA,
        'Native ETH transfer requires explicit approval',
        contractId,
      );
    }

    const data = obligation.data.length > 2 ? obligation.data : this.buildObligationCalldata(obligation);

    return {
      to: obligation.token,
      value: 0n,
      data,
      nonce: this.getNextNonce(),
      chainId: this.config.chainId,
      type: 'eip1559',
    };
  }

  private getNextNonce(): number {
    const n = this.nonceCounter;
    this.nonceCounter += 1;
    return n;
  }

  private buildEIP712Digest(contractId: Hex, obligations: Obligation[]): Hex {
    const payload = JSON.stringify({
      domain: { ...EIP712_DOMAIN, chainId: this.config.chainId, verifyingContract: this.config.executionEngineAddress },
      contractId,
      obligations: obligations.map((o, i) => ({ index: i, to: o.to, value: o.value.toString() })),
    });
    return keccak256(new TextEncoder().encode(payload));
  }

  private async preflightSimulate(tx: TransactionRequest): Promise<void> {
    try {
      await this.publicClient.call({
        to: tx.to,
        value: tx.value,
        data: tx.data,
        gas: tx.gasLimit,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Layer4Error(L4_ERROR_CODES.ERR_TB_PREFLIGHT_REVERT, `Preflight failed: ${message}`, tx.to);
    }
  }
}
