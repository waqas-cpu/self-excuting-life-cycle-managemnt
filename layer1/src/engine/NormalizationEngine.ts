import type { OracleDataPoint } from "../models/schemas.js";
import { keccak256, stringToBytes } from "viem";
import type { Hex } from "../interfaces/DataTypes.js";
import { DEDUPE_WINDOW_MS } from "../config/layer1.config.js";
import { keccakCanonicalJson } from "../utils/hash.js";

/** Vertical R4 + R9.4 - deterministic ordering and 60s dedupe on L1 canonical points */
export class NormalizationEngine {
  private readonly seen = new Map<Hex, number>();

  process(points: OracleDataPoint[], nowMs: number): OracleDataPoint[] {
    const sorted = [...points].sort((a, b) =>
      a.source === b.source ? a.timestamp - b.timestamp : a.source < b.source ? -1 : 1
    );
    const cutoff = nowMs - DEDUPE_WINDOW_MS;
    for (const [k, t] of this.seen) {
      if (t < cutoff) this.seen.delete(k);
    }
    const out: OracleDataPoint[] = [];
    for (const p of sorted) {
      const k = keccak256(
        stringToBytes(`${p.source}|${p.value.toString(10)}|${p.timestamp}`)
      ) as Hex;
      const t = this.seen.get(k);
      if (t !== undefined && t >= cutoff) continue;
      this.seen.set(k, nowMs);
      out.push(p);
    }
    return out;
  }

  batchHash(points: OracleDataPoint[]): Hex {
    const sorted = [...points].sort((a, b) =>
      a.source === b.source ? a.timestamp - b.timestamp : a.source < b.source ? -1 : 1
    );
    const payload = sorted.map((p) => ({
      source: p.source,
      value: p.value.toString(10),
      timestamp: p.timestamp,
      attestation: p.attestation,
      confidence: Math.max(0, Math.min(100, Math.round(p.confidence * 100))),
      metadata: p.metadata,
    }));
    return keccakCanonicalJson(payload) as Hex;
  }
}
