import type {
  AnchoredPacket,
  AttestedPacket,
  DeadLetterEvent,
  NormalizedPacket,
  RawDataPacket,
  ScoredPacket,
} from "./types.js";

export interface IVerticalBus {
  publishRaw(packet: RawDataPacket): void;
  subscribeRaw(callback: (p: RawDataPacket) => void): () => void;
  publishNormalized(packet: NormalizedPacket): void;
  subscribeNormalized(callback: (p: NormalizedPacket) => void): () => void;
  publishAttested(packet: AttestedPacket): void;
  subscribeAttested(callback: (p: AttestedPacket) => void): () => void;
  publishScored(packet: ScoredPacket): void;
  subscribeScored(callback: (p: ScoredPacket) => void): () => void;
  publishAnchored(packet: AnchoredPacket): void;
  subscribeAnchored(callback: (p: AnchoredPacket) => void): () => void;
  publishDeadLetter(packet: unknown, reason: string, stage: string): void;
  subscribeDeadLetter(callback: (e: DeadLetterEvent) => void): () => void;
}

export class InMemoryVerticalBus implements IVerticalBus {
  private raw: Array<(p: RawDataPacket) => void> = [];
  private norm: Array<(p: NormalizedPacket) => void> = [];
  private att: Array<(p: AttestedPacket) => void> = [];
  private scored: Array<(p: ScoredPacket) => void> = [];
  private anchored: Array<(p: AnchoredPacket) => void> = [];
  private dl: Array<(e: DeadLetterEvent) => void> = [];

  publishRaw(packet: RawDataPacket): void {
    for (const cb of this.raw) cb(packet);
  }
  subscribeRaw(callback: (p: RawDataPacket) => void): () => void {
    this.raw.push(callback);
    return () => {
      const i = this.raw.indexOf(callback);
      if (i >= 0) this.raw.splice(i, 1);
    };
  }
  publishNormalized(packet: NormalizedPacket): void {
    for (const cb of this.norm) cb(packet);
  }
  subscribeNormalized(callback: (p: NormalizedPacket) => void): () => void {
    this.norm.push(callback);
    return () => {
      const i = this.norm.indexOf(callback);
      if (i >= 0) this.norm.splice(i, 1);
    };
  }
  publishAttested(packet: AttestedPacket): void {
    for (const cb of this.att) cb(packet);
  }
  subscribeAttested(callback: (p: AttestedPacket) => void): () => void {
    this.att.push(callback);
    return () => {
      const i = this.att.indexOf(callback);
      if (i >= 0) this.att.splice(i, 1);
    };
  }
  publishScored(packet: ScoredPacket): void {
    for (const cb of this.scored) cb(packet);
  }
  subscribeScored(callback: (p: ScoredPacket) => void): () => void {
    this.scored.push(callback);
    return () => {
      const i = this.scored.indexOf(callback);
      if (i >= 0) this.scored.splice(i, 1);
    };
  }
  publishAnchored(packet: AnchoredPacket): void {
    for (const cb of this.anchored) cb(packet);
  }
  subscribeAnchored(callback: (p: AnchoredPacket) => void): () => void {
    this.anchored.push(callback);
    return () => {
      const i = this.anchored.indexOf(callback);
      if (i >= 0) this.anchored.splice(i, 1);
    };
  }
  publishDeadLetter(packet: unknown, reason: string, stage: string): void {
    const ev: DeadLetterEvent = {
      packet,
      reason,
      stage,
      timestamp: Date.now(),
    };
    for (const cb of this.dl) cb(ev);
  }
  subscribeDeadLetter(callback: (e: DeadLetterEvent) => void): () => void {
    this.dl.push(callback);
    return () => {
      const i = this.dl.indexOf(callback);
      if (i >= 0) this.dl.splice(i, 1);
    };
  }
}
