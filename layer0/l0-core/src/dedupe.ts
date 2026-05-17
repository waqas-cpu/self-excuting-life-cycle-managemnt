import { keccak256, stringToBytes } from "viem";
import type { Hex } from "./types.js";

/** L0-V2 dedupe: 5-minute window key */
export function normalizationDedupeKey(
  subSource: string,
  value: bigint,
  timestamp: number
): Hex {
  const body = `${subSource}|${value.toString(10)}|${timestamp}`;
  return keccak256(stringToBytes(body));
}

export class WindowedDedupe {
  private readonly windowMs: number;
  private readonly keys = new Map<Hex, number>();
  public dedupeCount = 0;

  constructor(windowMs: number) {
    this.windowMs = windowMs;
  }

  prune(now: number): void {
    const cutoff = now - this.windowMs;
    for (const [k, t] of this.keys) {
      if (t < cutoff) this.keys.delete(k);
    }
  }

  /** @returns true if duplicate (should drop) */
  isDuplicate(key: Hex, now: number): boolean {
    this.prune(now);
    if (this.keys.has(key)) {
      this.dedupeCount++;
      return true;
    }
    this.keys.set(key, now);
    return false;
  }
}

/** Integration gate: (source, timestamp) within 1000ms — keep first */
export class SourceTimestampDedupe {
  private last = new Map<string, { ts: number; at: number }>();

  /** @returns true if should drop as duplicate */
  isDuplicate(source: string, timestampMs: number, nowMs: number): boolean {
    const prev = this.last.get(source);
    if (!prev) {
      this.last.set(source, { ts: timestampMs, at: nowMs });
      return false;
    }
    if (Math.abs(timestampMs - prev.ts) <= 1000) {
      return true;
    }
    this.last.set(source, { ts: timestampMs, at: nowMs });
    return false;
  }
}
