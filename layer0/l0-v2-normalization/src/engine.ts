import {
  type NormalizedPacket,
  type RawDataPacket,
  WindowedDedupe,
  normalizationDedupeKey,
} from "@layer0/core";
import { buildSubSource, extractFields } from "./mappers.js";

const SCHEMA_VERSION = "1.0.0";
const DEDUPE_WINDOW_MS = 300_000;

export interface INormalizationEngine {
  normalize(packet: RawDataPacket): NormalizedPacket | null;
  batchNormalize(packets: RawDataPacket[]): NormalizedPacket[];
  getSchemaVersion(): string;
}

export class NormalizationEngine implements INormalizationEngine {
  private readonly dedupe = new WindowedDedupe(DEDUPE_WINDOW_MS);

  getSchemaVersion(): string {
    return SCHEMA_VERSION;
  }

  normalize(packet: RawDataPacket): NormalizedPacket | null {
    const ex = extractFields(packet);
    if (!ex) return null;
    const subSource = buildSubSource(packet.domain, packet.source, ex);
    const key = normalizationDedupeKey(subSource, ex.value, ex.timestamp);
    if (this.dedupe.isDuplicate(key, Date.now())) return null;
    const n: NormalizedPacket = {
      ...packet,
      subSource,
      value: ex.value,
      unit: ex.unit,
      timestamp: ex.timestamp,
      schemaVersion: SCHEMA_VERSION,
    };
    return n;
  }

  batchNormalize(packets: RawDataPacket[]): NormalizedPacket[] {
    const out: NormalizedPacket[] = [];
    for (const p of packets) {
      const n = this.normalize(p);
      if (n) out.push(n);
    }
    return out;
  }
}
