import { z } from "zod";
import type { DataType, Hex, IntegrationDomain, OracleDataPoint } from "./types.js";

const hex64 = z.string().regex(/^0x[a-fA-F0-9]{64}$/);
const hex130 = z.string().regex(/^0x[a-fA-F0-9]{130}$/);

/** Integration gate — colon-delimited source */
export const OracleDataPointL1Schema = z.object({
  source: z
    .string()
    .regex(/^[a-z]+:[a-z0-9._-]+:[a-z0-9._-]+$/),
  subSource: z.string().min(1),
  dataType: z.enum(["FINANCIAL", "LEGAL", "IOT", "IDENTITY", "PROTOCOL"]),
  value: z.bigint(),
  rawPayload: z.string().min(1),
  timestamp: z.number().int().positive(),
  attestation: hex130,
  confidence: z.number().min(0).max(1).finite(),
  ipfsCid: z.string().min(1).optional(),
  metadata: z
    .object({
      domain: z.enum(["financial", "legal", "iot", "identity", "protocol"]),
      rawPayloadHash: hex64,
      l0IngressTime: z.number().int().nonnegative(),
    })
    .passthrough(),
});

export type OracleDataPointL1 = z.infer<typeof OracleDataPointL1Schema>;

export function dataTypeToIntegrationDomain(d: DataType): IntegrationDomain {
  return d.toLowerCase() as IntegrationDomain;
}

export function assertValidPoint(p: unknown): asserts p is OracleDataPoint {
  const base = z.object({
    source: z.string().min(1),
    subSource: z.string().min(1),
    dataType: z.enum(["FINANCIAL", "LEGAL", "IOT", "IDENTITY", "PROTOCOL"]),
    value: z.bigint(),
    rawPayload: z.string().min(1),
    timestamp: z.number().int().positive(),
    attestation: z.string().regex(/^0x[a-fA-F0-9]+$/) as z.ZodType<Hex>,
    confidence: z.number().min(0).max(1).finite(),
    ipfsCid: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()),
  });
  base.parse(p);
}

export function validateL1Point(p: unknown): OracleDataPointL1 {
  return OracleDataPointL1Schema.parse(p);
}
