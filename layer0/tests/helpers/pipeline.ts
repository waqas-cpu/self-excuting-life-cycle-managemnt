import type { Hex, IOracleBus, OracleDataPoint, RawDataPacket } from "@layer0/core";
import { MockOracleBus } from "@layer0/core";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { LocalAccount } from "viem/accounts";
import { NormalizationEngine } from "@layer0/v2-normalization";
import { AttestationEngine } from "@layer0/v3-attestation";
import { QualityEngine } from "@layer0/v4-quality";
import { AnchoringEngine } from "@layer0/v5-anchoring";
import { L1HandoffGateway } from "@layer0/v6-handoff";

export type PipelineOk = {
  ok: true;
  raw: RawDataPacket;
  n: NonNullable<ReturnType<NormalizationEngine["normalize"]>>;
  att: NonNullable<Awaited<ReturnType<AttestationEngine["attest"]>>>;
  scored: ReturnType<QualityEngine["score"]>;
  anchored: Awaited<ReturnType<AnchoringEngine["append"]>>;
  point: OracleDataPoint;
  privateKey: Hex;
  account: LocalAccount;
  bus: IOracleBus;
  handoff: L1HandoffGateway;
};

export type PipelineErr = {
  ok: false;
  stage: "normalize" | "attest";
  raw: RawDataPacket;
};

export async function runPipeline(
  raw: RawDataPacket,
  opts?: {
    privateKey?: Hex;
    bus?: IOracleBus;
  }
): Promise<PipelineOk | PipelineErr> {
  const pk = opts?.privateKey ?? generatePrivateKey();
  const account = privateKeyToAccount(pk);
  const normalize = new NormalizationEngine();
  const attest = new AttestationEngine(pk);
  const quality = new QualityEngine();
  const anchor = new AnchoringEngine();
  const bus = opts?.bus ?? new MockOracleBus();
  const handoff = new L1HandoffGateway(bus, { trustedSigner: account.address });

  const n = normalize.normalize(raw);
  if (!n) return { ok: false, stage: "normalize", raw };
  const att = await attest.attest(n);
  if (!att) return { ok: false, stage: "attest", raw };
  const scored = quality.score(att);
  const anchored = await anchor.append(scored);
  const point = handoff.assemble(anchored);
  return {
    ok: true,
    raw,
    n,
    att,
    scored,
    anchored,
    point,
    privateKey: pk,
    account,
    bus,
    handoff,
  };
}

export async function runPipelineAndSubmit(
  raw: RawDataPacket,
  opts?: { privateKey?: Hex; bus?: IOracleBus }
) {
  const r = await runPipeline(raw, opts);
  if (!r.ok) return r;
  await r.handoff.submit(r.point);
  return r;
}
