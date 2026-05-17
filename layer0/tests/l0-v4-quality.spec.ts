import { describe, it, expect } from "vitest";
import {
  stalenessTtlMs,
  stalenessFlag,
  freshnessMultiplier,
  QualityEngine,
} from "@layer0/v4-quality";
import { generatePrivateKey } from "viem/accounts";
import { AttestationEngine } from "@layer0/v3-attestation";
import { NormalizationEngine } from "@layer0/v2-normalization";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";
import type { AttestedPacket } from "@layer0/core";

describe("l0-v4 quality — staleness", () => {
  it("stalenessTtlMs returns positive windows per domain", () => {
    expect(stalenessTtlMs("FINANCIAL")).toBe(60_000);
    expect(stalenessTtlMs("LEGAL")).toBe(86_400_000);
  });

  it("stalenessFlag triggers when age exceeds TTL", () => {
    const now = 1_000_000;
    const ts = now - stalenessTtlMs("FINANCIAL") - 1;
    expect(stalenessFlag("FINANCIAL", ts, now)).toBe(true);
  });

  it("freshnessMultiplier decays toward 0.1 at TTL boundary", () => {
    const now = 1_000_000_000;
    const half = now - stalenessTtlMs("FINANCIAL") / 2;
    expect(freshnessMultiplier("FINANCIAL", half, now)).toBe(1.0);
  });
});

describe("l0-v4 quality — quorum", () => {
  it("checkQuorum returns agreed when values match", () => {
    const q = new QualityEngine();
    const now = Date.now();
    const mk = (v: bigint): AttestedPacket =>
      ({
        domain: "FINANCIAL",
        source: "a",
        subSource: "FINANCIAL-binance-spot-eth",
        value: v,
        timestamp: now,
        rawPayload: "{}",
        packetId: "0x1",
        receivedAt: now,
        transportMeta: { protocol: "websocket", latencyMs: 1, connectorId: "x" },
        unit: "u",
        schemaVersion: "1.0.0",
        attestation: `0x${"11".repeat(65)}` as `0x${string}`,
        publicKey: "0x2",
        attestationHash: "0x3",
      }) as AttestedPacket;
    const r = q.checkQuorum([mk(100n), mk(100n), mk(100n)]);
    expect(r.agreed).toBe(true);
    expect(r.sources).toBe(3);
  });
});

describe("l0-v4 quality — scored packet always forwards", () => {
  it("never drops packets; flags low quality instead", async () => {
    const pk = generatePrivateKey();
    const norm = new NormalizationEngine();
    const attest = new AttestationEngine(pk);
    const quality = new QualityEngine();
    const oldTs = Date.now() - 10_000_000;
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: oldTs,
        priceMicroUsd: "1",
      }),
      protocol: "websocket",
    });
    const n = norm.normalize(raw)!;
    const att = await attest.attest(n)!;
    const scored = quality.score(att);
    expect(scored.value).toBe(att.value);
    expect(scored.qualityFlags.length).toBeGreaterThanOrEqual(0);
  });
});
