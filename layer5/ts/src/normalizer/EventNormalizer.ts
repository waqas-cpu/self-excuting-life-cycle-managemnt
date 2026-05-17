import { keccak256, encodePacked, type Hex } from 'viem';
import type { AuditLogEntry, AuditEventKind } from '../types/index.js';

/** GATE-L5-001 off-chain normalizer (vertical decomp 2.1.1 EventNormalizer) */
export interface NormalizedEvent {
  eventId: Hex;
  contractId: Hex;
  eventType: AuditEventKind;
  blockNumber: bigint;
  transactionHash: Hex;
  logIndex: number;
  timestamp: number;
  payload: Record<string, unknown>;
}

export class EventNormalizer {
  normalize(entry: AuditLogEntry, chainId: number): NormalizedEvent {
    const eventId = keccak256(
      encodePacked(
        ['bytes32', 'string', 'uint256', 'uint256'],
        [entry.contractId, entry.kind, entry.blockNumber, BigInt(entry.logIndex)],
      ),
    );
    const tsArg = entry.args.timestamp;
    const timestamp =
      typeof tsArg === 'bigint'
        ? Number(tsArg)
        : typeof tsArg === 'number'
          ? tsArg
          : Number(entry.blockNumber);

    return {
      eventId,
      contractId: entry.contractId,
      eventType: entry.kind,
      blockNumber: entry.blockNumber,
      transactionHash: entry.txHash,
      logIndex: entry.logIndex,
      timestamp,
      payload: entry.args,
      ...{ chainId },
    } as NormalizedEvent & { chainId: number };
  }

  batch(entries: AuditLogEntry[], chainId: number): NormalizedEvent[] {
    return entries.map((e) => this.normalize(e, chainId));
  }
}
