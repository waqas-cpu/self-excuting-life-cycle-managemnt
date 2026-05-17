// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L5Types} from "@layer5/types/L5Types.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

/// @title L5GatesLib - integration gates L5-GATE-501..507 (pure checks)
library L5GatesLib {
    /// @dev L5-GATE-506: append-only sequence must increase by exactly 1
    function validateSequence(bytes32 contractId, uint256 priorSeq, uint256 newSeq) internal pure {
        if (newSeq != priorSeq + 1) {
            revert L5Errors.AuditTrail__SequenceGap(contractId, priorSeq + 1, newSeq);
        }
    }

    /// @dev L5-GATE-502: settlement anchor requires non-zero txHash and digest
    function validateSettlementAnchor(L5Types.TimelineAnchor memory anchor) internal pure {
        if (anchor.txHash == bytes32(0) || anchor.timelineDigest == bytes32(0)) {
            revert L5Errors.AuditTrail__TimelineIncomplete(anchor.contractId);
        }
    }

    /// @dev Integration 4.1: L4 execution receipts must meet confirmation depth
    function validateL4Handoff(L5Types.TimelineAnchor memory anchor, uint256 minConfirmations) internal view {
        validateSettlementAnchor(anchor);
        uint256 required = anchor.confirmationDepth == 0 ? minConfirmations : anchor.confirmationDepth;
        if (required < minConfirmations) {
            revert L5Errors.Handoff__InsufficientConfirmations(anchor.contractId, minConfirmations, required);
        }
        if (anchor.executionBlock == 0) {
            revert L5Errors.Handoff__ExecutionNotFinal(anchor.contractId, 0, block.number);
        }
        if (block.number < anchor.executionBlock + required) {
            revert L5Errors.Handoff__ExecutionNotFinal(anchor.contractId, anchor.executionBlock, block.number);
        }
    }

    /// @dev L5-GATE-502: proof id must match L4 archive key when provided
    function validateProofCorrelation(
        bytes32 contractId,
        bytes32 txHash,
        bytes calldata zkProof,
        bytes32 proofId
    ) internal pure {
        if (proofId == bytes32(0)) return;
        bytes32 expected = keccak256(abi.encode(contractId, txHash, zkProof));
        if (proofId != expected) {
            revert L5Errors.AuditTrail__DigestMismatch(contractId, expected, proofId);
        }
    }

    /// @dev GATE-L5-002 P.2.2: UltraPlonk proofs must be under 4KB
    function validateProofSize(bytes memory proof) internal pure {
        if (proof.length > L5Types.MAX_ZK_PROOF_BYTES) {
            revert L5Errors.Proof__TooLarge(proof.length, L5Types.MAX_ZK_PROOF_BYTES);
        }
    }
}
