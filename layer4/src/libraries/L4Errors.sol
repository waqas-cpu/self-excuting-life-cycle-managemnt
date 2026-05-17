// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

library L4Errors {
    error ExecutionEngine__InvalidState(uint8 currentState);
    error ExecutionEngine__ArbitrationDenied();
    error ExecutionEngine__Unauthorized(address caller);

    error ExecutionEngine__MissingZKProof();
    error ExecutionEngine__ZKVerificationFailed();
    error ExecutionEngine__InputHashMismatch();
    error ExecutionEngine__ConditionNotMet();
    error ExecutionEngine__ProofReplay();

    error ExecutionEngine__DisputeWindowOpen();
    error ExecutionEngine__ActiveChallenge();
    error ExecutionEngine__BondPending();

    error ExecutionEngine__KYCExpired(address addr);
    error ExecutionEngine__TransferRestricted(uint8 code);
    error ExecutionEngine__NotWhitelisted();
    error ExecutionEngine__SanctionedAddress(address addr);

    error ExecutionEngine__ExecutionInFlight();
    error ExecutionEngine__AlreadyExecuted();
    error ExecutionEngine__ObligationTampered();

    error ExecutionEngine__InvalidEIP712Signature();
    error ExecutionEngine__UnexpectedValue();

    error ExecutionEngine__InsufficientSignatures();
    error ExecutionEngine__DuplicateSigner();
    error ExecutionEngine__ExecutionExpired();

    error ExecutionEngine__ConfirmationDepthInsufficient();
    error ExecutionEngine__PartialSettlement();
    error ExecutionEngine__MaxRetriesExhausted();

    error Layer4Error(uint16 code, string message, bytes32 context);

    uint16 internal constant ERR_TB_INVALID_CALLDATA = 1000;
    uint16 internal constant ERR_TB_GAS_ESTIMATION_FAILED = 1001;
    uint16 internal constant ERR_TB_CHAIN_ID_MISMATCH = 1002;
    uint16 internal constant ERR_TB_NONCE_COLLISION = 1003;
    uint16 internal constant ERR_TB_PREFLIGHT_REVERT = 1004;

    uint16 internal constant ERR_MEG_INSUFFICIENT_SIGNATURES = 1100;
    uint16 internal constant ERR_MEG_INVALID_SIGNATURE = 1101;
    uint16 internal constant ERR_MEG_ZK_PROOF_INVALID = 1102;
    uint16 internal constant ERR_MEG_DISPUTE_WINDOW_ACTIVE = 1103;
    uint16 internal constant ERR_MEG_EMERGENCY_PAUSE_ACTIVE = 1104;

    uint16 internal constant ERR_SCR_CONFIRMATION_TIMEOUT = 1200;
    uint16 internal constant ERR_SCR_REVERT_DETECTED = 1201;
    uint16 internal constant ERR_SCR_IDEMPOTENCY_VIOLATION = 1203;

    uint16 internal constant ERR_GO_GAS_CAP_EXCEEDED = 1300;
    uint16 internal constant ERR_GO_MAX_RETRIES_EXHAUSTED = 1301;
}
