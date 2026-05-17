import { describe, it, expect } from 'vitest';
import { keccak256, toHex } from 'viem';
import { TransactionBuilder } from './TransactionBuilder.js';
import type { ExecutionRequest } from '../types/index.js';

describe('TransactionBuilder', () => {
  it('rejects empty obligations', async () => {
    const builder = new TransactionBuilder({} as never, {
      chainId: 1,
      executionEngineAddress: '0x0000000000000000000000000000000000000001',
    });

    const req: ExecutionRequest = {
      contractId: keccak256(toHex('c')),
      obligationHash: keccak256(toHex('o')),
      oracleSnapshotHash: keccak256(toHex('snap')),
      zkProof: '0x01',
      obligations: [],
      disputeDeadline: 0n,
    };

    await expect(builder.buildExecutionBundle(req)).rejects.toMatchObject({ code: 1000 });
  });
});
