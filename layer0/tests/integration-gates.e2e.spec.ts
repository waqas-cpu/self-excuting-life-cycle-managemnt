import { describe, it, expect, vi, afterEach } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { validateOracleDataPoint } from "@layer0/v6-handoff";
import { runPipeline } from "./helpers/pipeline.js";
import {
  financialPayloadJson,
  identityPayloadJson,
  iotPayloadJson,
  legalPayloadJson,
  protocolPayloadJson,
  rawPacket,
} from "./fixtures/payloads.js";

describe("Integration gates — pipeline-backed checks", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("1. Schema: assembled point passes Zod L1 schema", async () => {
    const ts = Date.now();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: ts,
        priceMicroUsd: "2000000000000",
      }),
      protocol: "websocket",
    });
    const r = await runPipeline(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { validateL1Point } = await import("@layer0/core");
    expect(() => validateL1Point(r.point)).not.toThrow();
  });

  it("2. Deduplication: V2 drops identical subSource+value+timestamp within 5m window", async () => {
    const ts = 1_720_000_000_000;
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: ts,
        priceMicroUsd: "100",
      }),
      protocol: "websocket",
      receivedAt: 1,
    });
    const { NormalizationEngine } = await import("@layer0/v2-normalization");
    const norm = new NormalizationEngine();
    const a = norm.normalize(raw);
    const b = norm.normalize({
      ...raw,
      packetId: raw.packetId,
      rawPayload: raw.rawPayload,
      receivedAt: raw.receivedAt + 1,
    });
    expect(a).not.toBeNull();
    expect(b).toBeNull();
  });

  it("3. Attestation: wrong trusted signer fails validation", async () => {
    const pk = generatePrivateKey();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: Date.now(),
        priceMicroUsd: "100",
      }),
      protocol: "websocket",
    });
    const r = await runPipeline(raw, { privateKey: pk });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const wrong = privateKeyToAccount(generatePrivateKey());
    expect(
      await validateOracleDataPoint(r.point, { trustedSigner: wrong.address })
    ).toBe(false);
    expect(
      await validateOracleDataPoint(r.point, {
        trustedSigner: privateKeyToAccount(pk).address,
      })
    ).toBe(true);
  });

  it("4. Temporal: stale primary time (>300s) fails L0-V6 validator", async () => {
    vi.useFakeTimers({ now: 1_720_000_000_000 });
    const oldMs = 1_720_000_000_000 - 400_000;
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: oldMs,
        priceMicroUsd: "100",
      }),
      protocol: "websocket",
      receivedAt: 1_720_000_000_000,
    });
    const r = await runPipeline(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const signer = privateKeyToAccount(r.privateKey).address;
    expect(await validateOracleDataPoint(r.point, { trustedSigner: signer })).toBe(
      false
    );
  });

  it("5. Future timestamp (> now + 60s wall) fails validator", async () => {
    vi.useFakeTimers({ now: 1_720_000_000_000 });
    const futureMs = 1_720_000_000_000 + 120_000;
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: futureMs,
        priceMicroUsd: "100",
      }),
      protocol: "websocket",
      receivedAt: 1_720_000_000_000,
    });
    const r = await runPipeline(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const signer = privateKeyToAccount(r.privateKey).address;
    expect(await validateOracleDataPoint(r.point, { trustedSigner: signer })).toBe(
      false
    );
  });

  it("6. IoT / financial outlier: extreme value is flagged, not dropped", async () => {
    const ts = Date.now();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: ts,
        priceMicroUsd: "100",
      }),
      protocol: "websocket",
    });
    const { NormalizationEngine } = await import("@layer0/v2-normalization");
    const { AttestationEngine } = await import("@layer0/v3-attestation");
    const { QualityEngine } = await import("@layer0/v4-quality");
    const pk = generatePrivateKey();
    const norm = new NormalizationEngine();
    const attest = new AttestationEngine(pk);
    const quality = new QualityEngine();
    const base = norm.normalize(raw)!;
    for (let i = 0; i < 5; i++) {
      const p = structuredClone(base);
      p.timestamp = ts + i;
      const a = await attest.attest(p);
      if (a) quality.score(a);
    }
    const spike = structuredClone(base);
    spike.value = 10_000n;
    spike.timestamp = ts + 100;
    const attSpike = await attest.attest(spike);
    expect(attSpike).not.toBeNull();
    const scored = quality.score(attSpike!);
    expect(
      scored.qualityFlags.includes("OUTLIER") ||
        scored.qualityFlags.includes("DIVERGENCE")
    ).toBe(true);
  });
});

describe("Integration gates — legal / identity caps (policy)", () => {
  it("LEGAL domain confidence stays ≤ 0.85 after scoring", async () => {
    const ts = Date.now();
    const raw = rawPacket({
      domain: "LEGAL",
      source: "fca",
      rawPayload: legalPayloadJson({
        publicationDateMs: ts,
        category: 2,
      }),
      protocol: "rss",
    });
    const r = await runPipeline(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.scored.confidence).toBeLessThanOrEqual(0.85);
  });

  it("IDENTITY domain confidence stays < 1.0", async () => {
    const ts = Date.now();
    const raw = rawPacket({
      domain: "IDENTITY",
      source: "sumsub",
      rawPayload: identityPayloadJson({ providerTimestampMs: ts }),
      protocol: "webhook",
    });
    const r = await runPipeline(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.scored.confidence).toBeLessThan(1);
  });
});

describe("Integration gates — all domains normalize", () => {
  it("produces non-null normalized packets for FINANCIAL, LEGAL, IOT, IDENTITY, PROTOCOL", async () => {
    const ts = Date.now();
    const cases = [
      rawPacket({
        domain: "FINANCIAL",
        source: "binance",
        rawPayload: financialPayloadJson({
          exchangeTimestamp: ts,
          priceMicroUsd: "1",
        }),
        protocol: "websocket",
      }),
      rawPacket({
        domain: "LEGAL",
        source: "fca",
        rawPayload: legalPayloadJson({
          publicationDateMs: ts,
          category: 1,
        }),
        protocol: "rss",
      }),
      rawPacket({
        domain: "IOT",
        source: "mqtt",
        rawPayload: iotPayloadJson({
          sensorTimestampMs: ts,
          valueMilli: "293150",
        }),
        protocol: "mqtt",
      }),
      rawPacket({
        domain: "IDENTITY",
        source: "sumsub",
        rawPayload: identityPayloadJson({ providerTimestampMs: ts }),
        protocol: "webhook",
      }),
      rawPacket({
        domain: "PROTOCOL",
        source: "alchemy",
        rawPayload: protocolPayloadJson({
          blockTimestampMs: ts,
          valueUint256: "1",
        }),
        protocol: "rpc",
      }),
    ];
    for (const raw of cases) {
      const r = await runPipeline(raw);
      expect(r.ok, raw.domain).toBe(true);
    }
  });
});
