import { encodePacked, keccak256, type Hex } from 'viem';
import type { AuditLogEntry, ExecutionTimeline } from '../types/index.js';
import { Layer5Error, L5_ERROR_CODES } from '../errors/Layer5Error.js';

/** L5-V2: correlate L4/L5 logs into ordered timeline + digest (L5-GATE-502). */
export class TimelineBuilder {
  build(contractId: Hex, events: AuditLogEntry[]): ExecutionTimeline {
    const sorted = [...events].sort((a, b) => {
      if (a.blockNumber === b.blockNumber) return a.logIndex - b.logIndex;
      return Number(a.blockNumber - b.blockNumber);
    });

    const initiated = sorted.find((e) => e.kind === 'ExecutionInitiated');
    const submitted = sorted.find((e) => e.kind === 'TransactionSubmitted');
    const confirmed = sorted.find((e) => e.kind === 'TransactionConfirmed');
    const settled = sorted.find((e) => e.kind === 'ContractSettled');

    if (!initiated || !submitted || !confirmed || !settled) {
      throw new Layer5Error(
        L5_ERROR_CODES.ERR_COR_INCOMPLETE_TIMELINE,
        'Missing required execution events for settlement timeline',
        contractId,
      );
    }

    const batchId = (initiated.args.batchId as Hex | undefined) ?? undefined;
    const executionTxHash = (submitted.args.txHash as Hex | undefined) ?? settled.txHash;

    const digest = keccak256(
      encodePacked(
        ['bytes32', 'bytes32', 'bytes32', 'uint256'],
        [contractId, batchId ?? '0x', executionTxHash, BigInt(sorted.length)],
      ),
    );

    return {
      contractId,
      batchId,
      executionTxHash,
      events: sorted,
      digest,
    };
  }
}
