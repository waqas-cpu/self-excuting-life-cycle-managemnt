import { describe, it, expect } from "vitest";
import { aggregate } from "../src/core/AggregationEngine.js";
import { toZKReadyInput } from "../src/core/ZKReadyEncoder.js";
import { H64, H130, makePoint } from "./helpers.js";
import type { Hex } from "../src/interfaces/DataTypes.js";

const dataKey = `0x${"22".repeat(32)}` as Hex;

describe("ZKReadyEncoder", () => {
  it("emits exactly 8 bigint public inputs", () => {
    const pts = [
      makePoint({ source: "p1", value: 50n }),
      makePoint({
        source: "p2",
        value: 52n,
        attestation: `0x${"33".repeat(65)}` as typeof H130,
        metadata: {
          rawPayloadHash: `0x${"44".repeat(32)}` as typeof H64,
          adapterType: "custom",
          quorumCount: 2,
        },
      }),
    ];
    const agg = aggregate(dataKey, pts, 1_700_000_001);
    const z = toZKReadyInput(agg, pts);
    expect(z.publicInputs).toHaveLength(8);
    expect(z.publicInputs.every((x) => typeof x === "bigint")).toBe(true);
  });
});
