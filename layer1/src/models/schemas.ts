import { z } from "zod";

const hex64 = z.string().regex(/^0x[a-fA-F0-9]{64}$/);
const hex130 = z.string().regex(/^0x[a-fA-F0-9]{130}$/);

/** Vertical canonical point - schema-first (vertical R6) */
export const OracleDataPointSchema = z.object({
  source: z.string().min(1).max(128),
  value: z.bigint(),
  timestamp: z.number().int().positive(),
  attestation: hex130,
  confidence: z.number().min(0).max(1).finite(),
  metadata: z.object({
    rawPayloadHash: hex64,
    adapterType: z.enum(["chainlink", "custom"]),
    quorumCount: z.number().int().min(1),
    ipfsCID: z.string().optional(),
    donId: z.string().optional(),
    subscriptionId: z.string().optional(),
  }),
});

export type OracleDataPoint = z.infer<typeof OracleDataPointSchema>;

export const NormalizedDataBatchSchema = z.object({
  points: z.array(OracleDataPointSchema).min(1).max(1000),
  batchHash: hex64,
  attestedAt: z.number().int().positive(),
  attestation: hex130,
  ipfsCID: z.string(),
  blockHeight: z.bigint().optional(),
});

export type NormalizedDataBatch = z.infer<typeof NormalizedDataBatchSchema>;

export const OracleSourceMetadataSchema = z.object({
  sourceId: z.string().min(1),
  adapterType: z.enum(["chainlink", "custom"]),
  endpoint: z.string().url(),
  heartbeatIntervalMs: z.number().int().positive(),
  expectedQuorum: z.number().int().min(1),
  schemaHash: hex64.optional(),
  entityName: z.string().optional(),
  licenseNumber: z.string().optional(),
  lastAuditDateIso: z.string().optional(),
});

export type OracleSourceMetadataValidated = z.infer<
  typeof OracleSourceMetadataSchema
>;

export const AggregatedValueSchema = z.object({
  dataKey: hex64,
  value: z.bigint(),
  timestamp: z.number().int().nonnegative(),
  sourceCount: z.number().int().min(2).max(10),
  confidence: z.number().int().min(0).max(100),
  proofHash: hex64,
});

export type AggregatedValue = z.infer<typeof AggregatedValueSchema>;

const u256_8 = z.tuple([
  z.bigint(),
  z.bigint(),
  z.bigint(),
  z.bigint(),
  z.bigint(),
  z.bigint(),
  z.bigint(),
  z.bigint(),
]);

export const ZKReadyOracleInputSchema = z.object({
  inputHash: hex64,
  publicInputs: u256_8,
  sourceCount: z.number().int().min(0).max(255),
  confidence: z.number().int().min(0).max(100),
  timestamp: z.number().int().nonnegative(),
  proofHash: hex64,
});

export type ZKReadyOracleInput = z.infer<typeof ZKReadyOracleInputSchema>;

export function assertOracleDataPoint(p: unknown): OracleDataPoint {
  return OracleDataPointSchema.parse(p);
}

export function assertNormalizedDataBatch(p: unknown): NormalizedDataBatch {
  return NormalizedDataBatchSchema.parse(p);
}
