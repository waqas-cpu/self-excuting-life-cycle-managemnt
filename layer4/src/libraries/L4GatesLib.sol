// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

import {L4Types} from "@layer4/types/L4Types.sol";
import {L4Errors} from "@layer4/libraries/L4Errors.sol";
import {IZKVerifier} from "@layer4/interfaces/IZKVerifier.sol";
import {IComplianceChecker} from "@layer4/interfaces/IComplianceChecker.sol";
import {ILifecycleBridge} from "@layer4/interfaces/ILifecycleBridge.sol";

library L4GatesLib {
    uint256 internal constant EXECUTION_DEADLINE_SECONDS = 48 hours;
    uint256 internal constant CONFIRMATION_DEPTH = 12;
    uint256 internal constant MAX_GAS_PER_TX = 15_000_000;

    function validateFsmState(L3Types.ContractState current) internal pure {
        if (
            current != L3Types.ContractState.TRIGGERED
                && current != L3Types.ContractState.EXECUTING
        ) {
            revert L4Errors.ExecutionEngine__InvalidState(uint8(current));
        }
    }

    function validateCaller(
        address caller,
        mapping(address => bool) storage relayers,
        mapping(address => bool) storage parties
    ) internal view {
        if (!relayers[caller] && !parties[caller]) {
            revert L4Errors.ExecutionEngine__Unauthorized(caller);
        }
    }

    function validateZkProof(
        bytes calldata proof,
        uint256[] calldata publicInputs,
        bytes32 oracleSnapshotHash,
        bytes32 inputHash,
        bytes32 outputCommitment,
        mapping(bytes32 => bool) storage usedProofs,
        IZKVerifier verifier
    ) internal view {
        if (proof.length == 0) revert L4Errors.ExecutionEngine__MissingZKProof();

        bytes32 proofKey = keccak256(proof);
        if (usedProofs[proofKey]) revert L4Errors.ExecutionEngine__ProofReplay();

        if (!verifier.verifyProof(proof, publicInputs)) {
            revert L4Errors.ExecutionEngine__ZKVerificationFailed();
        }

        if (oracleSnapshotHash != inputHash) {
            revert L4Errors.ExecutionEngine__InputHashMismatch();
        }

        (bool met,) = decodeCommitment(outputCommitment);
        if (!met) revert L4Errors.ExecutionEngine__ConditionNotMet();
    }

    function validateDisputeWindow(
        uint256 disputeDeadline,
        bool activeChallenge,
        ILifecycleBridge lifecycle,
        bytes32 contractId
    ) internal view {
        uint256 ddl = disputeDeadline != 0 ? disputeDeadline : lifecycle.disputeDeadline(contractId);
        if (block.timestamp < ddl) revert L4Errors.ExecutionEngine__DisputeWindowOpen();

        if (activeChallenge || lifecycle.activeChallenge(contractId)) {
            revert L4Errors.ExecutionEngine__ActiveChallenge();
        }
    }

    function validateCompliance(
        L4Types.Obligation[] calldata obligations,
        IComplianceChecker compliance,
        bytes32 jurisdiction
    ) internal view {
        uint256 len = obligations.length;
        for (uint256 i = 0; i < len; ++i) {
            L4Types.Obligation calldata ob = obligations[i];
            if (!compliance.isVerified(ob.to)) revert L4Errors.ExecutionEngine__KYCExpired(ob.to);
            if (compliance.isSanctioned(ob.to)) revert L4Errors.ExecutionEngine__SanctionedAddress(ob.to);

            if (ob.token != address(0)) {
                (bool ok, uint8 code) =
                    compliance.canTransfer(ob.token, ob.partitionId, ob.to, ob.value, ob.data);
                if (!ok) revert L4Errors.ExecutionEngine__TransferRestricted(code);
            }

            if (jurisdiction != bytes32(0) && !compliance.isWhitelisted(jurisdiction, ob.to)) {
                revert L4Errors.ExecutionEngine__NotWhitelisted();
            }

            if (ob.token != address(0) && ob.value != 0) {
                revert L4Errors.ExecutionEngine__UnexpectedValue();
            }
        }
    }

    function validateIdempotency(
        bytes32 /* contractId */,
        bytes32 obligationHash,
        L4Types.ExecutionStatus status,
        L3Types.ContractState fsmState,
        bytes32 registeredHash,
        L4Types.Obligation[] calldata obligations
    ) internal pure {
        if (status == L4Types.ExecutionStatus.SETTLEMENT_PENDING) {
            revert L4Errors.ExecutionEngine__ExecutionInFlight();
        }

        if (
            fsmState == L3Types.ContractState.SETTLED || fsmState == L3Types.ContractState.SETTLEMENT_PENDING
                || fsmState == L3Types.ContractState.EXPIRED
        ) {
            revert L4Errors.ExecutionEngine__AlreadyExecuted();
        }

        bytes32 computed = keccak256(abi.encode(obligations));
        if (registeredHash != bytes32(0) && computed != registeredHash) {
            revert L4Errors.ExecutionEngine__ObligationTampered();
        }
        if (obligationHash != bytes32(0) && computed != obligationHash) {
            revert L4Errors.ExecutionEngine__ObligationTampered();
        }
    }

    function decodeCommitment(bytes32 outputCommitment)
        internal
        pure
        returns (bool met, uint256 confidenceBps)
    {
        met = uint256(outputCommitment) & 1 == 1;
        confidenceBps = (uint256(outputCommitment) >> 1) & 0xFFFF;
    }

    function executionId(bytes32 contractId, bytes32 obligationHash, uint256 nonce)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(contractId, obligationHash, nonce));
    }
}
