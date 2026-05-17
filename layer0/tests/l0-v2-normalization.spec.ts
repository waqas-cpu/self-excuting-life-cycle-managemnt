import { describe, it, expect } from "vitest";
import { NormalizationEngine } from "@layer0/v2-normalization";
import { canonicalizeSubSource } from "@layer0/v2-normalization";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

describe("l0-v2 normalization", () => {
  it("rejects invalid JSON payloads", () => {
    const eng = new NormalizationEngine();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "x",
      rawPayload: "not-json",
      protocol: "rest",
    });
    expect(eng.normalize(raw)).toBeNull();
  });

  it("canonicalizeSubSource follows domain-source-feed-detail shape", () => {
    const s = canonicalizeSubSource("FINANCIAL", "Binance", "spot", "ETHUSDT");
    expect(s).toMatch(/^FINANCIAL-/);
    expect(s.toLowerCase()).toContain("binance");
  });

  it("getSchemaVersion is semver", () => {
    expect(new NormalizationEngine().getSchemaVersion()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("batchNormalize filters nulls", () => {
    const eng = new NormalizationEngine();
    const good = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: 1,
        priceMicroUsd: "1",
      }),
      protocol: "websocket",
    });
    const bad = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: "{}",
      protocol: "websocket",
    });
    const out = eng.batchNormalize([good, bad]);
    expect(out).toHaveLength(1);
  });
});
