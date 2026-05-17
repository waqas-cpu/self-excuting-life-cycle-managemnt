// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {ExecutionEvents} from "@layer5/events/ExecutionEvents.sol";

/// @title AuditCoordinator - wires L4 settlement artifacts into L5 stores (L5-V4)
contract AuditCoordinator is AccessControl, ExecutionEvents {
    bytes32 public constant COORDINATOR_ROLE = keccak256("COORDINATOR_ROLE");

    EventSourcing public immutable eventSourcing;
    AuditTrailRegistry public immutable registry;

    constructor(address admin, address eventSourcing_, address registry_) {
        eventSourcing = EventSourcing(eventSourcing_);
        registry = AuditTrailRegistry(registry_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COORDINATOR_ROLE, admin);
    }

    /// @notice Record post-settlement audit trail after L4 confirmSettlement
    function recordSettlement(
        L5Types.TimelineAnchor calldata anchor,
        bytes calldata zkProof
    ) external onlyRole(COORDINATOR_ROLE) returns (uint256 auditSeq) {
        L5GatesLib.validateProofCorrelation(anchor.contractId, anchor.txHash, zkProof, anchor.proofId);
        registry.anchorSettlement(anchor);
        auditSeq = eventSourcing.record(anchor.contractId, anchor.timelineDigest);
    }

    /// @notice Off-chain indexer may surface idempotency conflicts (L5-GATE-503)
    function recordIdempotencyViolation(
        bytes32 contractId,
        bytes32 idempotencyKey,
        bytes32 originalTxHash,
        bytes32 attemptedTxHash
    ) external onlyRole(COORDINATOR_ROLE) {
        emit IdempotencyViolation(contractId, idempotencyKey, originalTxHash, attemptedTxHash);
        eventSourcing.record(contractId, keccak256(abi.encode(idempotencyKey, originalTxHash, attemptedTxHash)));
    }

    /// @notice Mirror L4 rollback into audit chain
    function recordRollback(
        bytes32 contractId,
        bytes32 batchId,
        bytes32 rollbackTxHash,
        string calldata reason
    ) external onlyRole(COORDINATOR_ROLE) {
        emit RollbackExecuted(contractId, batchId, rollbackTxHash, reason);
        eventSourcing.record(contractId, keccak256(abi.encode("rollback", batchId, rollbackTxHash, reason)));
    }
}
