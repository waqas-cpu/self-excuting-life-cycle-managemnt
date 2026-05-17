import { describe, it, expect } from 'vitest';
import { encodeEventTopics, keccak256, type Hex } from 'viem';
import { immutableEventLogAbi } from '../src/abis/l5Abis.js';
import { L5_KIND_BY_EVENT } from '../src/indexer/l5EventKinds.js';

const CID = '0x3217ff8f9a87ccad3d9779c07ce3bb7fd73d48275338cc0038ca9acced1901cf' as Hex;

describe('L5 event ABIs', () => {
  it('StateTransitioned topic is decodable', () => {
    const topics = encodeEventTopics({
      abi: immutableEventLogAbi,
      eventName: 'StateTransitioned',
      args: {
        contractId: CID,
        fromState: 8,
        toState: 9,
        timestamp: 1n,
        triggerHash: keccak256('trigger'),
        zkProofCommitment: keccak256('zk'),
      },
    });
    expect(topics[0]).toBeDefined();
    expect(L5_KIND_BY_EVENT.StateTransitioned).toBe('StateTransitioned');
  });
});
