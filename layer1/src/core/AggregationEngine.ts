import type { Hex } from "../interfaces/DataTypes.js";
import type { OracleDataPoint } from "../models/schemas.js";
import type { AggregatedValue } from "../models/schemas.js";
import { AggregatedValueSchema } from "../models/schemas.js";
import { keccakCanonicalJson } from "../utils/hash.js";
import {
  isWithinThreeSigma,
  medianBigInt,
  computeAgreementScore,
} from "../utils/aggregationMath.js";

export function sortPointsDeterministic(points: OracleDataPoint[]): OracleDataPoint[] {
  return [...points].sort((a, b) => {
    if (a.source === b.source) return a.timestamp - b.timestamp;
    return a.source < b.source ? -1 : 1;
  });
}

/** Gate 4.2 - bigint-only; requires at least 2 sources or throws */
export function rejectOutliers(points: OracleDataPoint[]): OracleDataPoint[] {
  const values = points.map((p) => p.value);
  return points.filter((_, i) => isWithinThreeSigma(values[i], values));
}

/** Gate 4.1 - deterministic stake-agnostic median + proof hash over full attestations */
export function aggregate(
  dataKey: Hex,
  points: OracleDataPoint[],
  nowSec: number
): AggregatedValue {
  if (points.length < 2) throw new Error("AGG: minimum 2 sources");
  if (points.length > 10) throw new Error("AGG: maximum 10 sources");
  const sorted = sortPointsDeterministic(points);
  const filtered = rejectOutliers(sorted);
  if (filtered.length < 2) throw new Error("AGG: outlier rejection removed too many sources");
  const values = filtered.map((p) => p.value);
  const weightedMedian = medianBigInt(values);
  const confidence = computeAgreementScore(values, weightedMedian);
  const proofPayload = filtered.map((p) => ({
    source: p.source,
    value: p.value.toString(10),
    timestamp: p.timestamp,
    attestation: p.attestation,
    confidence: Math.max(0, Math.min(100, Math.round(p.confidence * 100))),
  }));
  const proofHash = keccakCanonicalJson(proofPayload);
  return AggregatedValueSchema.parse({
    dataKey,
    value: weightedMedian,
    timestamp: nowSec,
    sourceCount: filtered.length,
    confidence,
    proofHash,
  });
}

export function verifyAggregationReproducibility(
  dataKey: Hex,
  points: OracleDataPoint[],
  nowSec: number
): boolean {
  const a = aggregate(dataKey, points, nowSec).proofHash;
  const b = aggregate(dataKey, [...points].reverse(), nowSec).proofHash;
  return a === b;
}
