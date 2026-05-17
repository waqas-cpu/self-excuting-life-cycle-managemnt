// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

library L5Errors {
    error AuditTrail__Unauthorized(address caller);
    error AuditTrail__SequenceGap(bytes32 contractId, uint256 expected, uint256 actual);
    error AuditTrail__TimelineIncomplete(bytes32 contractId);
    error AuditTrail__DigestMismatch(bytes32 contractId, bytes32 expected, bytes32 actual);
    error AuditTrail__AlreadyAnchored(bytes32 contractId);
    error Handoff__InsufficientConfirmations(bytes32 contractId, uint256 required, uint256 actual);
    error Handoff__ExecutionNotFinal(bytes32 contractId, uint256 executionBlock, uint256 currentBlock);
    error Handoff__AlreadyFinalized(bytes32 contractId);
    error InvalidZKProof(bytes32 inputHash, bytes32 proofHash);
    error ProofAlreadyAnchored(bytes32 proofId);
    error ProofNotFound(bytes32 proofId);
    error Proof__TooLarge(uint256 size, uint256 maxSize);
    error ReportAlreadyRegistered(bytes32 reportId);
    error DisputeNotFound(bytes32 disputeId);
    error DisputeNotResolvable(bytes32 disputeId);
    error PanelNotConvened(bytes32 disputeId);
    error DuplicateVote(bytes32 disputeId, address voter);
    error InsufficientBond(uint256 required, uint256 provided);
    error Bond__NothingToWithdraw(address account);
}
