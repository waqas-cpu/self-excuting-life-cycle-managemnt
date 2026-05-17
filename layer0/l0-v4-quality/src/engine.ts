import type { AttestedPacket, ScoredPacket } from "@layer0/core";
import {
  applyDomainConfidenceCap,
  attestationMultiplier,
  baseConfidence,
  quorumMultiplier,
} from "./confidence.js";
import { freshnessMultiplier } from "./staleness.js";
import { RollingOutlierTracker } from "./outlier.js";
import { QuorumTracker } from "./quorum.js";
import { stalenessFlag } from "./staleness.js";

export interface IQualityEngine {
  score(packet: AttestedPacket): ScoredPacket;
  getRollingStats(subSource: string): { mean: bigint; stdDev: bigint; n: number };
  checkQuorum(packets: AttestedPacket[]): import("./quorum.js").QuorumResult;
}

export class QualityEngine implements IQualityEngine {
  private readonly outliers = new RollingOutlierTracker();
  private readonly quorum = new QuorumTracker();

  getRollingStats(subSource: string): { mean: bigint; stdDev: bigint; n: number } {
    return this.outliers.getRollingStats(subSource);
  }

  checkQuorum(packets: AttestedPacket[]) {
    return this.quorum.checkQuorum(packets);
  }

  score(packet: AttestedPacket): ScoredPacket {
    const now = Date.now();
    const flags: string[] = [];
    if (stalenessFlag(packet.domain, packet.timestamp, now)) flags.push("STALE");

    if (packet.domain === "FINANCIAL") {
      this.outliers.record(packet.subSource, packet.value, now);
      if (this.outliers.isOutlier(packet.subSource, packet.value, now)) {
        flags.push("OUTLIER");
      }
    }

    this.quorum.push(packet, now);
    const q = this.quorum.evaluateFor(packet, now);
    if (q.sources >= 2 && !q.agreed && q.coefficientOfVariation > 0.05) {
      flags.push("DIVERGENCE");
    }

    let c =
      baseConfidence(packet.domain, packet.source) *
      freshnessMultiplier(packet.domain, packet.timestamp, now) *
      attestationMultiplier(packet.attestation.length === 132) *
      quorumMultiplier(q.agreed, q.sources);

    if (flags.includes("OUTLIER")) c *= 0.3;
    c = applyDomainConfidenceCap(packet.domain, Math.min(1, Math.max(0, c)));

    const quorumStatus =
      q.sources >= 2
        ? { sources: q.sources, agreed: q.agreed }
        : undefined;

    return {
      ...packet,
      confidence: c,
      qualityFlags: flags,
      quorumStatus,
    };
  }
}
