export type { Hex, AdapterType, ValueType, OutlierStatus } from "./interfaces/DataTypes.js";
export type {
  AdapterConfig,
  RawOracleEvent,
  ValidationResult,
  HealthStatus,
  OracleSourceMetadata,
  NormalizedDataPoint,
  DeduplicatedDataPoint,
  AttestedDataPoint,
  AnchoredDataPoint,
} from "./interfaces/DataTypes.js";
export type { Layer1Event, PipelineStage, Layer1EventListener } from "./interfaces/Events.js";
export type { IOracleAdapter } from "./interfaces/IOracleAdapter.js";
export type { IOracleIngress } from "./interfaces/IOracleIngress.js";
export type {
  IAttestationEngine,
  AttestationReceipt,
  BatchSigner,
} from "./interfaces/IAttestationEngine.js";
export type { IPipelineOrchestrator } from "./interfaces/IPipelineOrchestrator.js";

export {
  OracleDataPointSchema,
  NormalizedDataBatchSchema,
  OracleSourceMetadataSchema,
  AggregatedValueSchema,
  ZKReadyOracleInputSchema,
  assertOracleDataPoint,
  assertNormalizedDataBatch,
} from "./models/schemas.js";
export type {
  OracleDataPoint,
  NormalizedDataBatch,
  OracleSourceMetadataValidated,
  AggregatedValue,
  ZKReadyOracleInput,
} from "./models/schemas.js";

export * from "./config/layer1.config.js";

export { canonicalJson } from "./utils/canonicalJson.js";
export { keccakUtf8, keccakCanonicalJson } from "./utils/hash.js";
export {
  meanBigInt,
  varianceBigInt,
  stdDevBigInt,
  isWithinThreeSigma,
} from "./utils/fixedPointMath.js";
export {
  medianBigInt,
  computeAgreementScore,
} from "./utils/aggregationMath.js";
export {
  verifyDONResponse,
  verifyDONResponseOrThrow,
  MIN_DON_NODES,
  MIN_QUORUM_RATIO,
  MAX_DEVIATION_BPS,
} from "./utils/donVerification.js";
export type { DONResponse } from "./utils/donVerification.js";
export { AdapterCircuitBreaker } from "./utils/circuitBreaker.js";
export type { CircuitState } from "./utils/circuitBreaker.js";
export { nextEventSeq } from "./utils/emitSeq.js";
export { generateProvenanceReport } from "./utils/provenance.js";

export { normalizeOracleEvent, normalizedPointHash } from "./core/Normalizer.js";
export type { NormalizeInput } from "./core/Normalizer.js";
export { Deduplicator } from "./core/Deduplicator.js";
export type { DedupeState } from "./core/Deduplicator.js";
export { Attestor } from "./core/Attestor.js";
export { Anchor, mockIpfsClient } from "./core/Anchor.js";
export type { IpfsClient } from "./core/Anchor.js";
export {
  sortPointsDeterministic,
  rejectOutliers,
  aggregate,
  verifyAggregationReproducibility,
} from "./core/AggregationEngine.js";
export { toZKReadyInput } from "./core/ZKReadyEncoder.js";
export { Layer1Router } from "./core/Layer1Router.js";
export type { RouterHooks } from "./core/Layer1Router.js";

export { NormalizationEngine } from "./engine/NormalizationEngine.js";
export { AttestationEngine } from "./engine/AttestationEngine.js";
export { EnvPrivateKeySigner } from "./engine/EnvSigner.js";
export { PipelineOrchestrator } from "./engine/PipelineOrchestrator.js";

export { ChainlinkDONAdapter, defaultChainlinkMetadata } from "./adapters/ChainlinkDONAdapter.js";
export { CustomWebhookAdapter } from "./adapters/CustomWebhookAdapter.js";

export type { L0OracleLike } from "./bridge/l0Bridge.js";
export { mapL0OracleLikeToL1Point } from "./bridge/l0Bridge.js";
