import { describe, it, expect } from "vitest";
import { mapL0OracleLikeToL1Point } from "../src/bridge/l0Bridge.js";
import { H130 } from "./helpers.js";
import type { Hex } from "../src/interfaces/DataTypes.js";

describe("l0Bridge", () => {
  it("maps L0-style confidence 0-100 to 0-1", () => {
    const p = mapL0OracleLikeToL1Point({
      source: "l0-feed",
      subSource: "x",
      dataType: "price",
      value: 99n,
      timestamp: 1_700_000_000,
      attestation: H130,
      confidence: 87,
      metadata: { rawPayloadHash: `0x${"ff".repeat(32)}` as Hex },
    });
    expect(p.confidence).toBeCloseTo(0.87, 5);
  });

  it("treats large timestamp as milliseconds", () => {
    const ms = 1_700_000_000_000;
    const p = mapL0OracleLikeToL1Point({
      source: "l0-feed",
      subSource: "x",
      dataType: "price",
      value: 1n,
      timestamp: ms,
      attestation: H130,
      confidence: 0.5,
      metadata: {},
    });
    expect(p.timestamp).toBe(ms);
  });
});
