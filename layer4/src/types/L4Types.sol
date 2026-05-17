// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

library L4Types {
    enum ExecutionStatus {
        NONE,
        SETTLEMENT_PENDING,
        CONFIRMING,
        SETTLED,
        ROLLED_BACK,
        FAILED
    }

    enum Lane {
        CTL,
        TXB,
        AUTH,
        NET,
        FIN,
        SFT
    }

    enum LaneState {
        IDLE,
        RUNNING,
        COMPLETED,
        FAILED
    }

    struct ExecutionRequest {
        bytes32 contractId;
        L3Types.ContractState currentState;
        bytes32 obligationHash;
        bytes32 oracleSnapshotHash;
        bytes zkProof;
        uint256[] publicInputs;
        bytes32 inputHash;
        bytes32 outputCommitment;
        uint256 disputeDeadline;
        bool activeChallenge;
        Obligation[] obligations;
    }

    struct Obligation {
        address token;
        bytes32 partitionId;
        address to;
        uint256 value;
        bytes data;
        uint8 obligationType;
    }

    struct ZKProofCommitment {
        bytes32 inputHash;
        bytes32 outputCommitment;
        bool met;
    }

    struct ExecutionResult {
        bytes32 contractId;
        bytes32 txHash;
        uint256 executionBlock;
        uint256 confirmationBlock;
        bool settled;
        bytes32 rollbackReason;
        bytes32[] proofIds;
        bytes32 regulatoryReportCID;
    }

    struct ExecuteObligation {
        bytes32 contractId;
        uint256 obligationIndex;
        address to;
        uint256 value;
        bytes data;
        uint256 executionNonce;
    }
}
