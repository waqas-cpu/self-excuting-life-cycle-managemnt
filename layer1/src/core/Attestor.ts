import type { BatchSigner } from "../interfaces/IAttestationEngine.js";
import type { DeduplicatedDataPoint, AttestedDataPoint } from "../interfaces/DataTypes.js";
import { canonicalJson } from "../utils/canonicalJson.js";
import { keccakUtf8 } from "../utils/hash.js";

export class Attestor {
  constructor(private readonly signer: BatchSigner) {}

  async attestPoint(
    p: DeduplicatedDataPoint,
    _nowMs: number
  ): Promise<AttestedDataPoint> {
    const msg = canonicalJson({
      sourceId: p.sourceId,
      timestamp: p.timestamp,
      value: p.value,
      valueType: p.valueType,
      unit: p.unit,
      rawHash: p.rawHash,
      sources: p.sources,
      outlierStatus: p.outlierStatus,
      confidenceScore: p.confidenceScore.toString(),
      schemaVersion: p.schemaVersion,
      metadata: p.metadata,
    });
    const attestationHash = keccakUtf8(msg);
    const signature = await this.signer.signHash(attestationHash);
    const attestorPubKey = await this.signer.getPublicKey();
    return {
      ...p,
      attestationHash,
      signature,
      attestorPubKey,
    };
  }
}
