import { describe, it, expect } from "vitest";
import { aggregate } from "../src/core/AggregationEngine.js";
import { H64, H130, makePoint } from "./helpers.js";
import type { Hex } from "../src/interfaces/DataTypes.js";

const dataKey = `0x${"99".repeat(32)}` as Hex;

describe("aggregation determinism", () => {
  it("keeps proofHash stable over many identical runs", () => {
    const pts = [
      makePoint({ source: "a", value: 10n }),
      makePoint({
        source: "b",
        value: 12n,
        attestation: `0x${"12".repeat(65)}` as typeof H130,
        metadata: {
          rawPayloadHash: `0x${"34".repeat(32)}` as typeof H64,
          adapterType: "custom",
          quorumCount: 2,
        },
      }),
    ];
    const ts = 1_700_000_100;
    const h0 = aggregate(dataKey, pts, ts).proofHash;
    for (let i = 0; i < 500; i++) {
      expect(aggregate(dataKey, pts, ts).proofHash).toBe(h0);
    }
  });
});
