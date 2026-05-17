// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title Layer 3 custom errors - gate doc section 8.4 subset (extend as gates are implemented)
library L3Errors {
    error L3_BatchLengthMismatch();
    error L3_EvaluationTimestampZero(bytes32 contractId);

    error L3_ZKProofEmpty(bytes32 contractId);
    error L3_UnknownModelVersion(bytes32 contractId, bytes32 modelVersion);
    error L3_PublicInputCountMismatch(bytes32 contractId, uint256 got, uint256 expected);
    error L3_InputHashMismatch(bytes32 contractId, bytes32 provided, bytes32 recomputed);
    error L3_ZKVerificationFailed(bytes32 contractId, bytes32 outputCommitment);
    error L3_OutputCommitmentMismatch(bytes32 contractId, uint256 publicInput0, bytes32 commitment);
    error L3_ConfidenceOutOfRange(bytes32 contractId, uint256 confidenceBps);
    error L3_ConsensusRequired(bytes32 contractId, uint256 confidenceBps);
    error L3_ArbitrationRequired(bytes32 contractId, uint256 confidenceBps);
    error L3_ConfidenceTooLowForNegative(bytes32 contractId, uint256 confidenceBps);
    error L3_InvalidStateForAIInput(bytes32 contractId, uint8 currentState);
    error L3_UnregisteredOracleSource(bytes32 contractId, bytes32 source);
    error L3_InvalidAttestation(bytes32 contractId, bytes32 source, uint256 timestamp);
    error L3_StaleOracleData(bytes32 contractId, bytes32 source, uint256 dataTs, uint256 nowTs);
    error L3_LowOracleConfidence(bytes32 contractId, bytes32 source, uint256 confidence);
    error L3_InsufficientEvidence(bytes32 contractId, uint256 count);
    error L3_ConditionMismatch(bytes32 contractId, bytes32 provided, bytes32 registered);
    error L3_DuplicateEvaluation(bytes32 contractId, uint256 evaluatedAt);
    error L3_ModelVersionIncompatible(bytes32 contractId, bytes32 required, bytes32 provided);
    error L3_FutureTimestamp(bytes32 contractId, uint256 evaluatedAt);
    error L3_EvaluationTooOld(bytes32 contractId, uint256 evaluatedAt);
    error L3_OutOfOrderEvaluation(bytes32 contractId, uint256 evaluatedAt, uint256 lastCycle);
    error L3_InvalidTransition(bytes32 contractId, uint8 fromState, uint8 toState);
    error L3_UnauthorizedTrigger(bytes32 contractId, address caller, bytes32 roleHint);
    error L3_InvalidStateForExecution(bytes32 contractId, uint8 currentState);
    error L3_DisputeWindowOpen(bytes32 contractId, uint256 disputeDeadline);
}
