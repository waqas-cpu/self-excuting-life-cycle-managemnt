import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { Layer1Router } from "../src/core/Layer1Router.js";
import { EnvPrivateKeySigner } from "../src/engine/EnvSigner.js";
import type { Hex } from "../src/interfaces/DataTypes.js";
import type { Layer1Event } from "../src/interfaces/Events.js";

describe("Layer1Router", () => {
  it("emits through anchor on valid ingress", async () => {
    const pk = generatePrivateKey();
    const signer = new EnvPrivateKeySigner(pk as Hex);
    const events: Layer1Event[] = [];
    const router = new Layer1Router({ onEvent: (e) => events.push(e) }, signer);
    const nowMs = 1_700_000_000_000;
    await router.processValidatedIngress(
      {
        sourceId: "src-1",
        rawData: new TextEncoder().encode("{}"),
        receivedAt: nowMs,
        adapterType: "CHAINLINK_DON",
        protocolMetadata: {},
      },
      {
        valid: true,
        extractedValue: 42n,
        normalizedTimestamp: nowMs,
      },
      "v1",
      nowMs
    );
    const types = events.map((e) => e.type);
    expect(types).toContain("OracleAnchored");
    expect(types).toContain("OracleAttested");
  });

  it("stops on failed validation", async () => {
    const pk = generatePrivateKey();
    const signer = new EnvPrivateKeySigner(pk as Hex);
    const events: Layer1Event[] = [];
    const router = new Layer1Router({ onEvent: (e) => events.push(e) }, signer);
    const nowMs = 1_700_000_000_000;
    await router.processValidatedIngress(
      {
        sourceId: "src-1",
        rawData: new Uint8Array([1]),
        receivedAt: nowMs,
        adapterType: "CUSTOM_WEBHOOK",
        protocolMetadata: {},
      },
      { valid: false, reason: "bad" },
      "v1",
      nowMs
    );
    expect(events.some((e) => e.type === "OraclePipelineFailed")).toBe(true);
    expect(events.some((e) => e.type === "OracleAnchored")).toBe(false);
  });
});
