export { L2_CONFIG } from "./config/l2.config.js";
export type { L2IngestionPayload, OracleDataPoint } from "./types/l2-input.js";
export type {
  L2EvaluationPayload,
  Groth16ProofSerialized,
  RoutingDecision,
} from "./types/l2-output.js";
export type { AmbiguityType } from "./types/ambiguity.js";
export {
  parseCondition,
  structuredConditionFingerprint,
  type StructuredCondition,
} from "./lib/condition-parser.js";
export {
  validateIngestionPayload,
  oracleAttestationMessageHash,
  L2GateError,
} from "./lib/ingestion-gate.js";
export { routeConfidence } from "./lib/confidence-router.js";
export { runLlmEvaluation, type EvalResult, type OracleRef } from "./lib/evaluator.js";
export { appendEvaluationLog } from "./lib/evaluation-log.js";
export { assertSnarkArtifactsPresent } from "./lib/snark-prover.js";
