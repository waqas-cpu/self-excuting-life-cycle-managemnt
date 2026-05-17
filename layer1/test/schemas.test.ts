import { describe, it, expect } from "vitest";
import { assertOracleDataPoint } from "../src/models/schemas.js";
import { H64, H130, makePoint } from "./helpers.js";

describe("schemas", () => {
  it("rejects bad attestation length", () => {
    expect(() =>
      assertOracleDataPoint(
        makePoint({ attestation: `0x${"cc".repeat(10)}` as typeof H130 })
      )
    ).toThrow();
  });

  it("accepts valid OracleDataPoint", () => {
    const p = assertOracleDataPoint(makePoint());
    expect(p.value).toBe(100n);
  });

  it("rejects confidence out of range", () => {
    expect(() => assertOracleDataPoint(makePoint({ confidence: 1.5 }))).toThrow();
  });

  it("rejects invalid rawPayloadHash", () => {
    expect(() =>
      assertOracleDataPoint(
        makePoint({
          metadata: {
            rawPayloadHash: `0x${"ff".repeat(31)}` as typeof H64,
            adapterType: "custom",
            quorumCount: 1,
          },
        })
      )
    ).toThrow();
  });
});
