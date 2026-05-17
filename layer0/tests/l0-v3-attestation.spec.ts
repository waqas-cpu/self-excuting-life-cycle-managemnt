import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { NormalizationEngine } from "@layer0/v2-normalization";
import { AttestationEngine } from "@layer0/v3-attestation";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

describe("l0-v3 attestation", () => {
  it("recoverSigner matches engine public key address", async () => {
    const pk = generatePrivateKey();
    const eng = new AttestationEngine(pk);
    const norm = new NormalizationEngine();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: Date.now(),
        priceMicroUsd: "99",
      }),
      protocol: "websocket",
    });
    const n = norm.normalize(raw)!;
    const att = await eng.attest(n);
    expect(att).not.toBeNull();
    const recovered = await eng.recoverSigner(att!);
    const addr = (
      await import("viem/accounts")
    ).privateKeyToAccount(pk).address.toLowerCase();
    expect(recovered.toLowerCase()).toBe(addr);
  });
});
