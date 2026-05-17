import type { AnchoredPacket } from "@layer0/core";

/** In-memory ordered log (dev). Production: Redis Streams + SSD. */
export class EventLog {
  private readonly entries: AnchoredPacket[] = [];

  append(packet: AnchoredPacket): void {
    this.entries.push(packet);
  }

  get(index: bigint): AnchoredPacket | null {
    const i = Number(index);
    if (i < 0 || i >= this.entries.length) return null;
    return this.entries[i] ?? null;
  }

  length(): bigint {
    return BigInt(this.entries.length);
  }

  *slice(from: bigint, to: bigint): Generator<AnchoredPacket> {
    const start = Number(from);
    const end = Math.min(Number(to), this.entries.length - 1);
    for (let i = start; i <= end; i++) {
      const p = this.entries[i];
      if (p) yield p;
    }
  }
}
