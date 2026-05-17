import type { AttestedPacket } from "@layer0/core";

export type QuorumResult = {
  agreed: boolean;
  sources: number;
  coefficientOfVariation: number;
};

const WINDOW_MS = 5_000;

type Entry = { packet: AttestedPacket; t: number };

export class QuorumTracker {
  private buckets = new Map<string, Entry[]>();

  private keyForQuorum(p: AttestedPacket): string {
    if (p.domain === "FINANCIAL") {
      const parts = p.subSource.split("-");
      const asset = parts.slice(2).join("-") || p.subSource;
      return `fin:${asset}`;
    }
    if (p.domain === "PROTOCOL") {
      return `proto:${p.subSource}`;
    }
    return p.subSource;
  }

  prune(now: number): void {
    for (const [k, arr] of this.buckets) {
      const next = arr.filter((e) => now - e.t <= WINDOW_MS);
      if (next.length === 0) this.buckets.delete(k);
      else this.buckets.set(k, next);
    }
  }

  push(packet: AttestedPacket, now: number): void {
    this.prune(now);
    const k = this.keyForQuorum(packet);
    const arr = this.buckets.get(k) ?? [];
    arr.push({ packet, t: now });
    this.buckets.set(k, arr);
  }

  checkQuorum(packets: AttestedPacket[]): QuorumResult {
    if (packets.length < 2) {
      return { agreed: false, sources: packets.length, coefficientOfVariation: 0 };
    }
    const values = packets.map((p) => p.value);
    const mean =
      values.reduce((a, b) => a + b, 0n) / BigInt(values.length);
    if (mean === 0n) {
      return { agreed: true, sources: packets.length, coefficientOfVariation: 0 };
    }
    let varSum = 0n;
    for (const v of values) {
      const d = v - mean;
      varSum += d * d;
    }
    const variance = varSum / BigInt(values.length);
    const sigma = bigintSqrt(variance);
    const cv = Number(sigma) / Number(mean);
    const agreed = cv < 0.001;
    return {
      agreed,
      sources: packets.length,
      coefficientOfVariation: cv,
    };
  }

  /** After push, evaluate last window for this packet's quorum group */
  evaluateFor(packet: AttestedPacket, now: number): QuorumResult {
    this.prune(now);
    const k = this.keyForQuorum(packet);
    const arr = this.buckets.get(k) ?? [];
    const recent = arr.filter((e) => now - e.t <= WINDOW_MS).map((e) => e.packet);
    return this.checkQuorum(recent);
  }
}

function bigintSqrt(n: bigint): bigint {
  if (n < 0n) return 0n;
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (n / x + x) / 2n;
  }
  return x;
}
