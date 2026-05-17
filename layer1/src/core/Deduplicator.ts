import { keccak256, stringToBytes } from "viem";
import type { Hex } from "../interfaces/DataTypes.js";
import type { NormalizedDataPoint, DeduplicatedDataPoint, OutlierStatus } from "../interfaces/DataTypes.js";
import { meanBigInt, stdDevBigInt } from "../utils/fixedPointMath.js";
import { DEDUPE_WINDOW_MS } from "../config/layer1.config.js";

export type DedupeState = {
  rejectedForAudit: NormalizedDataPoint[];
};

function dedupeKey(sourceId: string, value: string, timestampSec: number): Hex {
  const body = `${sourceId}|${value}|${timestampSec}`;
  return keccak256(stringToBytes(body)) as Hex;
}

/**
 * 60s sliding dedupe (vertical R4.2) + 3-sigma outlier status (horizontal: flag, do not drop).
 */
export class Deduplicator {
  private readonly window = new Map<Hex, number>();
  private readonly history = new Map<string, bigint[]>();

  deduplicate(
    points: NormalizedDataPoint[],
    nowMs: number
  ): { deduplicated: DeduplicatedDataPoint[]; rejected: NormalizedDataPoint[] } {
    const rejected: NormalizedDataPoint[] = [];
    const out: DeduplicatedDataPoint[] = [];
    const cutoff = nowMs - DEDUPE_WINDOW_MS;
    for (const [k, t] of this.window) {
      if (t < cutoff) this.window.delete(k);
    }
    for (const p of points) {
      const k = dedupeKey(p.sourceId, p.value, p.timestamp);
      const seenAt = this.window.get(k);
      if (seenAt !== undefined && seenAt >= cutoff) {
        rejected.push(p);
        continue;
      }
      this.window.set(k, nowMs);
      const v = BigInt(p.value);
      const hist = this.history.get(p.sourceId) ?? [];
      hist.push(v);
      if (hist.length > 30) hist.splice(0, hist.length - 30);
      this.history.set(p.sourceId, hist);
      const status = classifyOutlier(v, hist);
      out.push({
        ...p,
        sources: [p.sourceId],
        outlierStatus: status,
        confidenceScore: status === "CONSENSUS" ? 0.98 : status === "ACCEPTABLE" ? 0.9 : 0.75,
        mergedAt: nowMs,
      });
    }
    return { deduplicated: out, rejected };
  }
}

function classifyOutlier(value: bigint, history: bigint[]): OutlierStatus {
  if (history.length < 3) return "ACCEPTABLE";
  const m = meanBigInt(history);
  const s = stdDevBigInt(history);
  if (s === 0n) return value === m ? "CONSENSUS" : "OUTLIER";
  const d = value > m ? value - m : m - value;
  if (d <= s) return "CONSENSUS";
  if (d <= 2n * s) return "ACCEPTABLE";
  if (d <= 3n * s) return "OUTLIER";
  return "REJECTED";
}
