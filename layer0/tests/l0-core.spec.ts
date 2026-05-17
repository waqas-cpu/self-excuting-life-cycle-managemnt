import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  OracleDataPointL1Schema,
  validateL1Point,
  SourceTimestampDedupe,
  buildPacketId,
  hashNormalizedForAttestation,
  signAttestationHash,
  recoverSignerFromAttestation,
  InMemoryVerticalBus,
  WindowedDedupe,
} from "@layer0/core";
import type { Hex, NormalizedPacket, RawDataPacket } from "@layer0/core";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

describe("l0-core — integration gate schema", () => {
  it("rejects invalid L1 OracleDataPoint (missing required metadata)", () => {
    const bad = {
      source: "financial:binance:eth",
      subSource: "FINANCIAL-binance-spot-eth",
      dataType: "FINANCIAL",
      value: 1n,
      rawPayload: "{}",
      timestamp: Math.floor(Date.now() / 1000),
      attestation: `0x${"ab".repeat(65)}` as Hex,
      confidence: 0.9,
      metadata: {},
    };
    expect(() => validateL1Point(bad)).toThrow(z.ZodError);
  });

  it("rejects NaN / Infinity confidence", () => {
    const base = validL1Shape();
    expect(() =>
      validateL1Point({ ...base, confidence: Number.NaN })
    ).toThrow(z.ZodError);
    expect(() =>
      validateL1Point({ ...base, confidence: Number.POSITIVE_INFINITY })
    ).toThrow(z.ZodError);
  });

  it("rejects malformed source namespace", () => {
    const base = validL1Shape();
    expect(() =>
      validateL1Point({ ...base, source: "FINANCIAL_binance_eth" })
    ).toThrow(z.ZodError);
  });

  it("accepts a well-formed L1 point", () => {
    const p = validL1Shape();
    expect(() => validateL1Point(p)).not.toThrow();
    const parsed = OracleDataPointL1Schema.parse(p);
    expect(typeof parsed.value).toBe("bigint");
  });

  it("runtime type gate: number in value field must fail Zod", () => {
    const base = validL1Shape() as Record<string, unknown>;
    expect(() =>
      OracleDataPointL1Schema.parse({ ...base, value: 123 })
    ).toThrow(z.ZodError);
  });
});

describe("l0-core — deduplication (integration gate window)", () => {
  it("treats same source + timestamp within 1000ms as duplicate", () => {
    const d = new SourceTimestampDedupe();
    const now = 1_700_000_000_000;
    const src = "financial:binance:eth";
    expect(d.isDuplicate(src, now, now)).toBe(false);
    expect(d.isDuplicate(src, now + 500, now)).toBe(true);
    expect(d.isDuplicate(src, now + 1001, now)).toBe(false);
  });
});

describe("l0-core — packet id + vertical bus", () => {
  it("buildPacketId is stable for same inputs", () => {
    const a = buildPacketId("FINANCIAL", "x", 1, "{}");
    const b = buildPacketId("FINANCIAL", "x", 1, "{}");
    expect(a).toBe(b);
    expect(a.startsWith("0x")).toBe(true);
  });

  it("InMemoryVerticalBus delivers published raw packets", () => {
    const bus = new InMemoryVerticalBus();
    const seen: RawDataPacket[] = [];
    bus.subscribeRaw((p) => seen.push(p));
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({ exchangeTimestamp: Date.now(), priceMicroUsd: "1" }),
      protocol: "websocket",
    });
    bus.publishRaw(raw);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.packetId).toBe(raw.packetId);
  });
});

describe("l0-core — attestation determinism", () => {
  it("same normalized preimage yields same hash and recoverable signature", async () => {
    const pk = generatePrivateKey();
    const account = privateKeyToAccount(pk);
    const n: NormalizedPacket = {
      packetId: `0x${"11".repeat(32)}` as Hex,
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: 1_700_000_000_000,
        priceMicroUsd: "100",
      }),
      receivedAt: 1,
      transportMeta: { protocol: "websocket", latencyMs: 1, connectorId: "c" },
      subSource: "FINANCIAL-binance-spot-eth",
      value: 100n,
      unit: "micro-usd",
      timestamp: 1_700_000_000_000,
      schemaVersion: "1.0.0",
    };
    const h1 = hashNormalizedForAttestation(n);
    const h2 = hashNormalizedForAttestation(n);
    expect(h1).toBe(h2);
    const sig1 = await signAttestationHash(h1, pk);
    const sig2 = await signAttestationHash(h2, pk);
    expect(sig1).toBe(sig2);
    const recovered = await recoverSignerFromAttestation(h1, sig1);
    expect(recovered.toLowerCase()).toBe(account.address.toLowerCase());
  });
});

describe("l0-core — WindowedDedupe (normalization window)", () => {
  it("counts duplicates within window", () => {
    const d = new WindowedDedupe(60_000);
    const k = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd" as Hex;
    const now = 1_000_000;
    expect(d.isDuplicate(k, now)).toBe(false);
    expect(d.isDuplicate(k, now + 1)).toBe(true);
    expect(d.dedupeCount).toBe(1);
  });
});

describe("l0-core — vertical bus dead letter", () => {
  it("notifies dead letter subscribers", () => {
    const bus = new InMemoryVerticalBus();
    const reasons: string[] = [];
    bus.subscribeDeadLetter((e) => reasons.push(e.reason));
    bus.publishDeadLetter({ x: 1 }, "normalize_fail", "L0-V2");
    expect(reasons).toEqual(["normalize_fail"]);
  });
});

function validL1Shape(): z.infer<typeof OracleDataPointL1Schema> {
  const ts = Math.floor(Date.now() / 1000);
  return {
    source: "financial:binance:eth-spot",
    subSource: "FINANCIAL-binance-spot-eth",
    dataType: "FINANCIAL",
    value: 1n,
    rawPayload: "{}",
    timestamp: ts,
    attestation: `0x${"ab".repeat(65)}` as Hex,
    confidence: 0.95,
    metadata: {
      domain: "financial",
      rawPayloadHash: `0x${"cd".repeat(32)}` as Hex,
      l0IngressTime: ts,
    },
  };
}
