import { keccak256, encodeAbiParameters, parseAbiParameters, type Hex } from 'viem';
import type { ExecutionTimeline } from '../types/index.js';
import type { NormalizedEvent } from '../normalizer/EventNormalizer.js';

/** GATE-L5-004 evidence bundle (RULE-L5-ARB-02 six-field commitment) */
export interface DisputeEvidenceBundle {
  bundleId: Hex;
  contractId: Hex;
  disputeId: Hex;
  eventLog: NormalizedEvent[];
  timelineDigest: Hex;
  bundleHash: Hex;
  assembledAt: number;
}

export interface DisputeBundleInputs {
  aiOutputHash: Hex;
  zkProofHash: Hex;
  oracleDataHash: Hex;
  conditionVersionHash: Hex;
  promptHash: Hex;
  modelVersion: Hex;
}

export class DisputeBundler {
  static commitment(inputs: DisputeBundleInputs): Hex {
    return keccak256(
      encodeAbiParameters(
        parseAbiParameters('bytes32, bytes32, bytes32, bytes32, bytes32, bytes32'),
        [
          inputs.aiOutputHash,
          inputs.zkProofHash,
          inputs.oracleDataHash,
          inputs.conditionVersionHash,
          inputs.promptHash,
          inputs.modelVersion,
        ],
      ),
    );
  }

  assemble(
    contractId: Hex,
    disputeId: Hex,
    timeline: ExecutionTimeline,
    events: NormalizedEvent[],
    inputs: DisputeBundleInputs,
    assembledAt: number,
  ): DisputeEvidenceBundle {
    const bundleHash = DisputeBundler.commitment(inputs);
    return {
      bundleId: keccak256(encodeAbiParameters(parseAbiParameters('bytes32, bytes32'), [contractId, disputeId])),
      contractId,
      disputeId,
      eventLog: events,
      timelineDigest: timeline.digest,
      bundleHash,
      assembledAt,
    };
  }
}
