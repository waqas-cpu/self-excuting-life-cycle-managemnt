import { describe, it, expect } from "vitest";
import { generateProvenanceReport } from "../src/utils/provenance.js";
import type { Layer1Event } from "../src/interfaces/Events.js";

describe("generateProvenanceReport", () => {
  it("filters events by dataKey", () => {
    const dk = `0x${"01".repeat(32)}`;
    const other = `0x${"02".repeat(32)}`;
    const events: Layer1Event[] = [
      {
        type: "OracleDataIngested",
        dataKey: dk as `0x${string}`,
        sourceId: dk as `0x${string}`,
        value: 1n,
        timestamp: 1,
        attestation: `0x${"ab".repeat(65)}` as `0x${string}`,
        seq: "1",
      },
      {
        type: "OracleDataIngested",
        dataKey: other as `0x${string}`,
        sourceId: other as `0x${string}`,
        value: 2n,
        timestamp: 2,
        attestation: `0x${"cd".repeat(65)}` as `0x${string}`,
        seq: "2",
      },
    ];
    const r = generateProvenanceReport(dk, 1, 10, events);
    expect((r.match(/"type":"OracleDataIngested"/g) || []).length).toBe(1);
  });
});
