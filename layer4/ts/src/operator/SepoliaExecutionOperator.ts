import {
  type Account,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  http,
  keccak256,
  toHex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import {
  contractEngineAbi,
  executionAuthorizerAbi,
  executionEngineAbi,
  identityRegistryAbi,
} from '../contracts/abis.js';
import type { SepoliaRuntimeConfig } from '../config/sepolia.js';
import { sepoliaTxUrl } from '../config/sepolia.js';

/** L3 ContractState.TRIGGERED */
const FSM_TRIGGERED = 4;
/** L3 ContractState.SETTLEMENT_PENDING */
const FSM_SETTLEMENT_PENDING = 8;
/** L3 ContractState.SETTLED */
const FSM_SETTLED = 9;

const ORACLE_HASH = keccak256(toHex('sepolia-oracle-snapshot'));
const INPUT_HASH = ORACLE_HASH;
const OUTPUT_COMMITMENT = `0x${'0'.repeat(63)}1` as Hex;
/** Gate 4.1.5: proof bytes are globally unique on ExecutionEngine � derive per contract. */
function zkProofFor(contractId: Hex): Hex {
  return keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'string' }], [contractId, 'l4-proof']));
}
const BENEFICIARY = '0x0000000000000000000000000000000000000B0b' as Address;
const PARTITION_ONE = `0x${'0'.repeat(62)}01` as Hex;

export interface OperatorCycleInput {
  contractId: Hex;
  beneficiary?: Address;
}

export interface OperatorPrepareResult {
  contractId: Hex;
  batchId: Hex;
  execId: Hex;
  obligationHash: Hex;
  safeTxHash: Hex;
  executionBlock: bigint;
  submitTxHash: Hex;
  recordTxHash: Hex;
}

export interface OperatorConfirmResult {
  contractId: Hex;
  fsmState: number;
  confirmTxHash: Hex;
}

export class SepoliaExecutionOperator {
  private readonly publicClient: PublicClient;
  private readonly walletClient: WalletClient;

  constructor(
    private readonly config: SepoliaRuntimeConfig,
    account: Account,
  ) {
    const transport = http(config.rpcUrl);
    this.publicClient = createPublicClient({ chain: config.chain, transport });
    this.walletClient = createWalletClient({
      account,
      chain: config.chain,
      transport,
    });
  }

  static fromPrivateKey(config: SepoliaRuntimeConfig, privateKey: Hex): SepoliaExecutionOperator {
    return new SepoliaExecutionOperator(config, privateKeyToAccount(privateKey));
  }

  async runFullCycle(input: OperatorCycleInput): Promise<OperatorConfirmResult> {
    const prepared = await this.prepare(input);
    await this.waitForConfirmations(prepared.executionBlock);
    return this.confirm(prepared);
  }

  async prepare(input: OperatorCycleInput): Promise<OperatorPrepareResult> {
    const beneficiary = input.beneficiary ?? BENEFICIARY;
    const obligationHash = this.computeObligationHash(beneficiary);
    const d = this.config.deployment;

    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account required');

    await this.writeContract({
      account,
      chain: this.config.chain,
      address: d.identityRegistry as Address,
      abi: identityRegistryAbi,
      functionName: 'setVerified',
      args: [beneficiary, true],
    });

    await this.writeContract({
      account,
      chain: this.config.chain,
      address: d.executionAuthorizer as Address,
      abi: executionAuthorizerAbi,
      functionName: 'setObligationHash',
      args: [input.contractId, obligationHash],
    });

    await this.writeContract({
      account,
      chain: this.config.chain,
      address: d.contractEngine as Address,
      abi: contractEngineAbi,
      functionName: 'governanceSetState',
      args: [input.contractId, FSM_TRIGGERED],
    });

    const now = await this.publicClient.getBlock();
    const disputeDeadline = (now.timestamp ?? 0n) - 1n;

    const zkProof = zkProofFor(input.contractId);

    const request = {
      contractId: input.contractId,
      currentState: FSM_TRIGGERED,
      obligationHash,
      oracleSnapshotHash: ORACLE_HASH,
      zkProof,
      publicInputs: [] as readonly bigint[],
      inputHash: INPUT_HASH,
      outputCommitment: OUTPUT_COMMITMENT,
      disputeDeadline,
      activeChallenge: false,
      obligations: [
        {
          token: '0x0000000000000000000000000000000000000000' as Address,
          partitionId: PARTITION_ONE,
          to: beneficiary,
          value: 0n,
          data: '0x' as Hex,
          obligationType: 1,
        },
      ],
    };

    const submitTxHash = await this.writeContract({
      account,
      chain: this.config.chain,
      address: this.config.executionEngineAddress,
      abi: executionEngineAbi,
      functionName: 'submitExecution',
      args: [request],
    });

    const safeTxHash = keccak256(
      encodeAbiParameters(
        [{ type: 'string' }, { type: 'uint256' }],
        ['sepolia-operator-safe-tx', BigInt(Date.now())],
      ),
    );

    const executionBlock = await this.publicClient.getBlockNumber();

    const recordTxHash = await this.writeContract({
      account,
      chain: this.config.chain,
      address: this.config.executionEngineAddress,
      abi: executionEngineAbi,
      functionName: 'recordSubmission',
      args: [input.contractId, safeTxHash, 0n, 500_000n, 30_000_000_000n],
    });

    const fsm = await this.readFsmState(input.contractId);
    if (fsm !== FSM_SETTLEMENT_PENDING) {
      throw new Error(`Expected SETTLEMENT_PENDING (8), got ${fsm}`);
    }

    const batchId = keccak256(
      encodeAbiParameters(
        [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }],
        [input.contractId, obligationHash, await this.publicClient.getBlockNumber()],
      ),
    );
    const execId = keccak256(
      encodeAbiParameters(
        [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }],
        [input.contractId, obligationHash, 0n],
      ),
    );

    return {
      contractId: input.contractId,
      batchId,
      execId,
      obligationHash,
      safeTxHash,
      executionBlock,
      submitTxHash,
      recordTxHash,
    };
  }

  async confirm(prepared: OperatorPrepareResult): Promise<OperatorConfirmResult> {
    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account required');

    const confirmTxHash = await this.writeContract({
      account,
      chain: this.config.chain,
      address: this.config.executionEngineAddress,
      abi: executionEngineAbi,
      functionName: 'confirmSettlement',
      args: [
        prepared.contractId,
        prepared.safeTxHash,
        prepared.executionBlock,
        BigInt(this.config.confirmationsRequired),
        100_000n,
        0n,
        zkProofFor(prepared.contractId),
        INPUT_HASH,
        OUTPUT_COMMITMENT,
        toHex('sepolia-ts-operator-regulatory-report'),
      ],
    });

    const fsmState = await this.readFsmState(prepared.contractId);
    if (fsmState !== FSM_SETTLED) {
      throw new Error(`Expected SETTLED (9), got ${fsmState}`);
    }

    return { contractId: prepared.contractId, fsmState, confirmTxHash };
  }

  async waitForConfirmations(executionBlock: bigint): Promise<void> {
    const target = executionBlock + BigInt(this.config.confirmationsRequired);
    while (true) {
      const current = await this.publicClient.getBlockNumber();
      if (current >= target) return;
      await sleep(12_000);
    }
  }

  async readFsmState(contractId: Hex): Promise<number> {
    const state = await this.publicClient.readContract({
      address: this.config.deployment.contractEngine as Address,
      abi: contractEngineAbi,
      functionName: 'fsmState',
      args: [contractId],
    });
    return Number(state);
  }

  private computeObligationHash(beneficiary: Address): Hex {
    const encoded = encodeAbiParameters(
      [
        {
          type: 'tuple[]',
          components: [
            { type: 'address', name: 'token' },
            { type: 'bytes32', name: 'partitionId' },
            { type: 'address', name: 'to' },
            { type: 'uint256', name: 'value' },
            { type: 'bytes', name: 'data' },
            { type: 'uint8', name: 'obligationType' },
          ],
        },
      ],
      [
        [
          {
            token: '0x0000000000000000000000000000000000000000' as Address,
            partitionId: PARTITION_ONE,
            to: beneficiary,
            value: 0n,
            data: '0x' as Hex,
            obligationType: 1,
          },
        ],
      ],
    );
    return keccak256(encoded);
  }

  private async writeContract(
    params: Parameters<WalletClient['writeContract']>[0],
  ): Promise<Hex> {
    const hash = await this.walletClient.writeContract(params);
    await this.publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  explorerUrl(txHash: Hex): string {
    return sepoliaTxUrl(txHash);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
