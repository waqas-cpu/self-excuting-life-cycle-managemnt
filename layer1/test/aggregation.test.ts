import { describe, it, expect } from "vitest";
import {
  aggregate,
  verifyAggregationReproducibility,
} from "../src/core/AggregationEngine.js";
import { H64, H130, makePoint } from "./helpers.js";
import type { Hex } from "../src/interfaces/DataTypes.js";

const dataKey = `0x${"11".repeat(32)}` as Hex;

describe("AggregationEngine", () => {
  it("is order-invariant for proof hash", () => {
    const a = makePoint({ source: "a", value: 100n });
    const b = makePoint({
      source: "b",
      value: 102n,
      attestation: `0x${"cc".repeat(65)}` as typeof H130,
      metadata: {
        rawPayloadHash: `0x${"dd".repeat(32)}` as typeof H64,
        adapterType: "chainlink",
        quorumCount: 3,
      },
    });
    expect(verifyAggregationReproducibility(dataKey, [a, b], 1_700_000_000)).toBe(
      true
    );
  });

  it("throws when fewer than 2 sources", () => {
    expect(() =>
      aggregate(dataKey, [makePoint({ source: "only-one" })], 1_700_000_000)
    ).toThrow("minimum 2");
  });

  it("returns stable median for two close sources", () => {
    const r = aggregate(dataKey, [
      makePoint({ source: "x", value: 100n }),
      makePoint({
        source: "y",
        value: 104n,
        attestation: `0x${"ee".repeat(65)}` as typeof H130,
        metadata: {
          rawPayloadHash: `0x${"ef".repeat(32)}` as typeof H64,
          adapterType: "custom",
          quorumCount: 2,
        },
      }),
    ], 1_700_000_000);
    expect(r.value).toBe(102n);
    expect(r.sourceCount).toBe(2);
  });
});
