// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title Layer 3 shared types - Contract Engine (see layer 3 integration gates)
library L3Types {
    /// @dev Vertical decomposition section 2.2 - 12-state lifecycle FSM
    enum ContractState {
        DRAFT,
        PENDING_SIGNATURES,
        ACTIVE,
        MONITORING,
        TRIGGERED,
        DISPUTING,
        ARBITRATION,
        EXECUTING,
        SETTLEMENT_PENDING,
        SETTLED,
        EXPIRED,
        PAUSED
    }

    /// @dev Oracle evidence row (Gate L3-GATE-203)
    struct OracleDataPoint {
        bytes32 source;
        bytes32 hash;
        bytes attestation;
        uint256 timestamp;
        uint256 confidence;
    }

    /// @dev L2 to L3 packet (section 1.1); includes hasMultiModelConsensus per Gate L3-GATE-202
    struct AIEvaluationPacket {
        bytes32 conditionId;
        bytes32 inputHash;
        bool met;
        uint256 confidenceBps;
        bytes32 outputCommitment;
        bytes zkProof;
        uint256[] publicInputs;
        bytes32 modelVersion;
        uint256 evaluatedAt;
        OracleDataPoint[] evidence;
        string reasoningURI;
        bool hasMultiModelConsensus;
    }

    /// @dev L3 to L4 authorization (section 1.2)
    struct ExecutionAuthorization {
        bytes32 contractId;
        bytes32 obligationHash;
        address[] beneficiaries;
        uint256[] amounts;
        bytes32 partitionId;
        bytes32 executionProof;
        uint256 disputeDeadline;
        uint256 minSignatures;
        bytes32 calldataHash;
        ContractState preState;
        bytes32[] zkProofIds;
    }
}
