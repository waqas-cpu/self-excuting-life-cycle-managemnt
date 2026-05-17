// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title L5Types - Layer 5 audit trail (vertical decomposition section 2.5)
library L5Types {
    uint256 internal constant MIN_CONFIRMATIONS = 12;
    uint256 internal constant MAX_ZK_PROOF_BYTES = 4096;

    enum AuditEventKind {
        EXECUTION_INITIATED,
        TRANSACTION_SUBMITTED,
        TRANSACTION_CONFIRMED,
        TRANSACTION_REVERTED,
        SETTLEMENT_COMPLETE,
        CONTRACT_SETTLED,
        PROOF_ARCHIVED,
        REGULATORY_REPORT,
        ROLLBACK,
        IDEMPOTENCY_VIOLATION
    }

    struct TimelineAnchor {
        bytes32 contractId;
        bytes32 batchId;
        bytes32 txHash;
        bytes32 proofId;
        bytes32 reportCid;
        bytes32 timelineDigest;
        bytes32 inputHash;
        bytes32 outputCommitment;
        bytes32 obligationHash;
        uint256 executionBlock;
        uint256 confirmationDepth;
        uint256 settledAt;
    }
}
