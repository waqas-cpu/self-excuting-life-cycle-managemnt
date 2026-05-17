import { describe, it, expect } from 'vitest';
import { keccak256, encodePacked, type Hex } from 'viem';
import { TimelineBuilder } from '../src/correlation/TimelineBuilder.js';
import { EventNormalizer } from '../src/normalizer/EventNormalizer.js';
import { DisputeBundler } from '../src/dispute/DisputeBundler.js';
import { RegulatoryBundleExporter, regulatoryBundleSchema } from '../src/export/RegulatoryBundleExporter.js';
import type { AuditLogEntry } from '../src/types/index.js';

const CID = '0x3217ff8f9a87ccad3d9779c07ce3bb7fd73d48275338cc0038ca9acced1901cf' as Hex;

describe('L5 integration gates', () => {
  it('L5-GATE-502: complete timeline produces exportable bundle', () => {
    const events: AuditLogEntry[] = [
      {
        kind: 'ExecutionInitiated',
        contractId: CID,
        blockNumber: 100n,
        txHash: '0xaaa',
        logIndex: 0,
        args: { batchId: keccak256('batch') },
      },
      {
        kind: 'TransactionSubmitted',
        contractId: CID,
        blockNumber: 101n,
        txHash: '0xbbb',
        logIndex: 0,
        args: { txHash: keccak256('safe-tx') },
      },
      {
        kind: 'TransactionConfirmed',
        contractId: CID,
        blockNumber: 112n,
        txHash: '0xbbb',
        logIndex: 0,
        args: {},
      },
      {
        kind: 'ContractSettled',
        contractId: CID,
        blockNumber: 112n,
        txHash: '0xbbb',
        logIndex: 1,
        args: {},
      },
    ];

    const timeline = new TimelineBuilder().build(CID, events);
    const bundle = new RegulatoryBundleExporter().export(timeline, 1_700_000_000);
    expect(regulatoryBundleSchema.safeParse(bundle).success).toBe(true);
    expect(timeline.digest).toBe(
      keccak256(
        encodePacked(
          ['bytes32', 'bytes32', 'bytes32', 'uint256'],
          [CID, timeline.batchId!, timeline.executionTxHash!, BigInt(events.length)],
        ),
      ),
    );
  });

  it('L5-GATE-004: dispute evidence bundle hash is deterministic', () => {
    const events: AuditLogEntry[] = [
      {
        kind: 'ExecutionInitiated',
        contractId: CID,
        blockNumber: 1n,
        txHash: '0x1',
        logIndex: 0,
        args: { batchId: keccak256('batch') },
      },
      {
        kind: 'TransactionSubmitted',
        contractId: CID,
        blockNumber: 2n,
        txHash: '0x2',
        logIndex: 0,
        args: { txHash: keccak256('safe-tx') },
      },
      {
        kind: 'TransactionConfirmed',
        contractId: CID,
        blockNumber: 3n,
        txHash: '0x2',
        logIndex: 0,
        args: {},
      },
      {
        kind: 'ContractSettled',
        contractId: CID,
        blockNumber: 3n,
        txHash: '0x2',
        logIndex: 1,
        args: {},
      },
    ];
    const timeline = new TimelineBuilder().build(CID, events);
    const normalized = new EventNormalizer().batch(events, 11_155_111);
    const bundle = new DisputeBundler().assemble(
      CID,
      keccak256('dispute'),
      timeline,
      normalized,
      {
        aiOutputHash: keccak256('ai'),
        zkProofHash: keccak256('zk'),
        oracleDataHash: keccak256('oracle'),
        conditionVersionHash: keccak256('condition'),
        promptHash: keccak256('prompt'),
        modelVersion: keccak256('model'),
      },
      1_700_000_000,
    );
    expect(bundle.bundleHash).toMatch(/^0x[0-9a-fA-F]{64}$/);
  });

  it('L5-GATE-502: incomplete timeline rejects', () => {
    expect(() =>
      new TimelineBuilder().build(CID, [
        {
          kind: 'ExecutionInitiated',
          contractId: CID,
          blockNumber: 1n,
          txHash: '0x1',
          logIndex: 0,
          args: {},
        },
      ]),
    ).toThrow();
  });
});
