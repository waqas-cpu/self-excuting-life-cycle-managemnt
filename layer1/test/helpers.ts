import type { Hex } from "../src/interfaces/DataTypes.js";
import type { OracleDataPoint } from "../src/models/schemas.js";

export const H64: Hex = `0x${"aa".repeat(32)}` as Hex;
export const H130: Hex = `0x${"bb".repeat(65)}` as Hex;

export function makePoint(over: Partial<OracleDataPoint> = {}): OracleDataPoint {
  return {
    source: "oracle-src-a",
    value: 100n,
    timestamp: 1_700_000_000_000,
    attestation: H130,
    confidence: 0.95,
    metadata: {
      rawPayloadHash: H64,
      adapterType: "custom",
      quorumCount: 1,
    },
    ...over,
  };
}
