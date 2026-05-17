import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import type { AnchoredPacket } from "@layer0/core";
import { AnchoringEngine } from "@layer0/v5-anchoring";
import { AttestationEngine } from "@layer0/v3-attestation";
import { NormalizationEngine } from "@layer0/v2-normalization";
import { QualityEngine } from "@layer0/v4-quality";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

async function appendOneFinancial(anchor: AnchoringEngine): Promise<AnchoredPacket> {
  const pk = generatePrivateKey();
  const raw = rawPacket({
    domain: "FINANCIAL",
    source: "binance",
    rawPayload: financialPayloadJson({
      exchangeTimestamp: Date.now(),
      priceMicroUsd: "1",
    }),
    protocol: "websocket",
  });
  const n = new NormalizationEngine().normalize(raw)!;
  const att = await new AttestationEngine(pk).attest(n)!;
  const scored = new QualityEngine().score(att);
  return anchor.append(scored);
}

describe("l0-v5 anchoring", () => {
  it("append assigns monotonic eventLogIndex", async () => {
    const anchor = new AnchoringEngine();
    const a = await appendOneFinancial(anchor);
    const b = await appendOneFinancial(anchor);
    expect(a.eventLogIndex).toBe(0n);
    expect(b.eventLogIndex).toBe(1n);
  });

  it("getByIndex returns stored packet", async () => {
    const anchor = new AnchoringEngine();
    const a = await appendOneFinancial(anchor);
    expect(anchor.getByIndex(0n)?.eventLogIndex).toBe(a.eventLogIndex);
  });

  it("replay reconstructs inclusive range", async () => {
    const anchor = new AnchoringEngine();
    await appendOneFinancial(anchor);
    await appendOneFinancial(anchor);
    const collected: AnchoredPacket[] = [];
    for await (const p of anchor.replay(0n, 1n)) {
      collected.push(p);
    }
    expect(collected).toHaveLength(2);
  });
});
