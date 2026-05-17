import { describe, it, expect } from "vitest";
import {
  verifyDONResponse,
  verifyDONResponseOrThrow,
  MIN_DON_NODES,
} from "../src/utils/donVerification.js";

describe("donVerification", () => {
  it("rejects vector B (insufficient nodes)", () => {
    expect(
      verifyDONResponse({
        nodeCount: 20,
        agreementRatio: 0.9,
        maxDeviationBasisPoints: 10,
      })
    ).toBe(false);
  });

  it("accepts vector A (healthy quorum)", () => {
    expect(
      verifyDONResponse({
        nodeCount: MIN_DON_NODES,
        agreementRatio: 0.68,
        maxDeviationBasisPoints: 50,
      })
    ).toBe(true);
  });

  it("throws on bad response", () => {
    expect(() =>
      verifyDONResponseOrThrow({
        nodeCount: 10,
        agreementRatio: 0.9,
        maxDeviationBasisPoints: 0,
      })
    ).toThrow("DON_QUORUM_INSUFFICIENT");
  });
});
