// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

/// @title L5LifecycleEvents - GATE-L5-001 canonical lifecycle events
interface L5LifecycleEvents {
    event StateTransitioned(
        bytes32 indexed contractId,
        L3Types.ContractState indexed fromState,
        L3Types.ContractState indexed toState,
        uint256 timestamp,
        bytes32 triggerHash,
        bytes32 zkProofCommitment
    );

    event ConditionTriggered(
        bytes32 indexed contractId,
        uint8 indexed fromState,
        uint8 indexed toState,
        address actor,
        bytes32 proofHash,
        uint64 timestamp,
        uint256 blockNumber
    );

    event ProofAnchored(
        bytes32 indexed contractId,
        uint256 indexed evalIndex,
        bytes32 inputHash,
        bytes32 outputCommitment,
        bytes32 txHash,
        bytes32 ipfsCidHash
    );

    event ReportAnchored(
        bytes32 indexed contractId,
        bytes32 reportHash,
        bytes32 jurisdictionHash,
        uint64 filedAt,
        bytes32 templateCidHash
    );

    event CorrectionAppended(
        bytes32 indexed contractId,
        bytes32 indexed originalEventHash,
        bytes32 correctionHash,
        address indexed writer
    );

    event DisputeEscalatedToDAO(bytes32 indexed contractId, uint64 deadline, uint64 actual);

    event PanelConvened(bytes32 indexed contractId, bytes32 indexed disputeId, address arbitratorA, address arbitratorB, address arbitratorC);
}
