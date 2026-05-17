// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

import {L3Types} from "./types/L3Types.sol";
import {L3Errors} from "./libraries/L3Errors.sol";
import {L3FsmLib} from "./libraries/L3FsmLib.sol";
import {IZKVerifier} from "./interfaces/IZKVerifier.sol";
import {IZKVerifierRouter} from "./interfaces/IZKVerifierRouter.sol";
import {IAIInterpretationIngestion} from "./interfaces/IAIInterpretationIngestion.sol";
import {IConditionRegistry} from "./interfaces/IConditionRegistry.sol";
import {LifecycleFSM} from "./fsm/LifecycleFSM.sol";

/// @title ContractEngine - Layer 3 Contract Engine (integration gates sections 1-3)
/// @dev Composes `LifecycleFSM` + OpenZeppelin AccessControl + ReentrancyGuard per gate doc 8.1.
/// @dev ZK routing delegated to `ZKVerifierRouter` per IMPLEMENTATION SCOPE.
contract ContractEngine is LifecycleFSM, AccessControl, ReentrancyGuard, IAIInterpretationIngestion {
    bytes32 public constant AI_EXECUTOR_ROLE = keccak256("AI_EXECUTOR_ROLE");
    bytes32 public constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");
    bytes32 public constant L4_EXECUTOR_ROLE = keccak256("L4_EXECUTOR_ROLE");

    IConditionRegistry public immutable conditionRegistry;
    IZKVerifierRouter public immutable zkRouter;

    mapping(bytes32 oracleSource => bool registered) public registeredOracles;
    mapping(bytes32 oracleSource => address signer) public oracleSigners;
    mapping(bytes32 oracleSource => uint256 maxAgeSeconds) public oracleMaxAge;

    /// @notice Dispute window after AI TRIGGERED (default 24h; governance may shorten on testnets).
    uint256 public disputeWindowSeconds = 24 hours;

    event EvaluationReceived(
        bytes32 indexed contractId, bytes32 inputHash, bool met, uint256 confidenceBps, bytes32 modelVersion
    );

    constructor(address admin, address conditionRegistry_, address aiExecutor, address zkRouter_) {
        conditionRegistry = IConditionRegistry(conditionRegistry_);
        zkRouter = IZKVerifierRouter(zkRouter_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(GOVERNANCE_ROLE, admin);
        _grantRole(AI_EXECUTOR_ROLE, aiExecutor);
    }

    /// @notice Admin: allow oracle evidence source (Gate L3-GATE-203)
    function registerOracleSource(bytes32 source, address signer, uint256 maxAgeSeconds)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        registeredOracles[source] = true;
        oracleSigners[source] = signer;
        oracleMaxAge[source] = maxAgeSeconds;
    }

    /// @notice Governance: bootstrap FSM state for deployment / test sequencing
    function governanceSetState(bytes32 contractId, L3Types.ContractState newState)
        external
        onlyRole(GOVERNANCE_ROLE)
    {
        _bootstrapState(contractId, newState, msg.sender);
    }

    /// @notice Governance: configure dispute window duration for future TRIGGERED transitions.
    function setDisputeWindowSeconds(uint256 seconds_) external onlyRole(GOVERNANCE_ROLE) {
        disputeWindowSeconds = seconds_;
    }

    /// @notice Testnet-only: elapse dispute window after natural submitEvaluation (not for production shortcuts on L3).
    function governanceSetDisputeDeadline(bytes32 contractId, uint256 deadline)
        external
        onlyRole(GOVERNANCE_ROLE)
    {
        disputeDeadline[contractId] = deadline;
    }

    /// @notice Layer 4 controlled FSM transitions (via LifecycleBridge)
    function l4Transition(bytes32 contractId, L3Types.ContractState to) external onlyRole(L4_EXECUTOR_ROLE) {
        L3Types.ContractState from = fsmState[contractId];
        if (!L3FsmLib.isAllowedTransition(from, to)) {
            revert L3Errors.L3_InvalidTransition(contractId, uint8(from), uint8(to));
        }
        fsmState[contractId] = to;
        _emitTransition(contractId, from, to, msg.sender, bytes32(0));
    }

    /// @inheritdoc IAIInterpretationIngestion
    function submitEvaluation(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        external
        nonReentrant
        onlyRole(AI_EXECUTOR_ROLE)
        returns (bool transitionApproved, L3Types.ContractState nextState)
    {
        _gateZKProofValid(contractId, packet);
        _gateConfidenceRouting(contractId, packet);
        _gateOracleDataIntegrity(contractId, packet);
        _gateConditionRegistry(contractId, packet);
        _gateTemporalOrdering(contractId, packet);

        emit EvaluationReceived(
            contractId, packet.inputHash, packet.met, packet.confidenceBps, packet.modelVersion
        );

        L3Types.ContractState fromState = fsmState[contractId];
        nextState = fromState;

        if (packet.met) {
            if (!L3FsmLib.isValidTransition(fromState, L3Types.ContractState.TRIGGERED)) {
                revert L3Errors.L3_InvalidTransition(
                    contractId, uint8(fromState), uint8(L3Types.ContractState.TRIGGERED)
                );
            }
            fsmState[contractId] = L3Types.ContractState.TRIGGERED;
            lastEvaluatedCycle[contractId] = packet.evaluatedAt;
            disputeDeadline[contractId] = block.timestamp + disputeWindowSeconds;
            bytes32 proofHash = keccak256(packet.zkProof);
            _emitTransition(contractId, fromState, L3Types.ContractState.TRIGGERED, msg.sender, proofHash);
            transitionApproved = true;
            nextState = L3Types.ContractState.TRIGGERED;
        } else {
            lastEvaluatedCycle[contractId] = packet.evaluatedAt;
            transitionApproved = false;
        }
    }

    /// @inheritdoc IAIInterpretationIngestion
    function verifyBatch(bytes32[] calldata contractIds, L3Types.AIEvaluationPacket[] calldata packets)
        external
        view
        returns (bool[] memory verified)
    {
        if (contractIds.length != packets.length) revert L3Errors.L3_BatchLengthMismatch();
        verified = new bool[](contractIds.length);
        for (uint256 i = 0; i < contractIds.length; ++i) {
            verified[i] = _zkProofPacketValid(packets[i]);
        }
    }

    /// @dev Rule ID: L3-GATE-201 (boolean variant for `verifyBatch`)
    function _zkProofPacketValid(L3Types.AIEvaluationPacket calldata packet) internal view returns (bool) {
        if (packet.zkProof.length == 0) return false;
        address vaddr = zkRouter.verifierOf(packet.modelVersion);
        if (vaddr == address(0)) return false;
        IZKVerifier verifier = IZKVerifier(vaddr);
        uint256 exp = verifier.expectedPublicInputCount();
        if (packet.publicInputs.length != exp) return false;
        bytes32 recomputed = keccak256(abi.encode(packet.evidence, packet.modelVersion));
        if (recomputed != packet.inputHash) return false;
        if (!verifier.verifyProof(packet.zkProof, packet.publicInputs)) return false;
        if (exp == 0) return true;
        return bytes32(packet.publicInputs[0]) == packet.outputCommitment;
    }

    /// @dev Rule ID: L3-GATE-201
    function _gateZKProofValid(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet) internal view {
        if (!_zkProofPacketValid(packet)) {
            if (packet.zkProof.length == 0) revert L3Errors.L3_ZKProofEmpty(contractId);
            address vaddr = zkRouter.verifierOf(packet.modelVersion);
            if (vaddr == address(0)) revert L3Errors.L3_UnknownModelVersion(contractId, packet.modelVersion);
            IZKVerifier verifier = IZKVerifier(vaddr);
            uint256 exp = verifier.expectedPublicInputCount();
            if (packet.publicInputs.length != exp) {
                revert L3Errors.L3_PublicInputCountMismatch(contractId, packet.publicInputs.length, exp);
            }
            bytes32 recomputed = keccak256(abi.encode(packet.evidence, packet.modelVersion));
            if (recomputed != packet.inputHash) {
                revert L3Errors.L3_InputHashMismatch(contractId, packet.inputHash, recomputed);
            }
            if (!verifier.verifyProof(packet.zkProof, packet.publicInputs)) {
                revert L3Errors.L3_ZKVerificationFailed(contractId, packet.outputCommitment);
            }
            revert L3Errors.L3_OutputCommitmentMismatch(
                contractId, packet.publicInputs[0], packet.outputCommitment
            );
        }
    }

    /// @dev Rule ID: L3-GATE-202
    function _gateConfidenceRouting(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        internal
        view
    {
        L3Types.ContractState current = fsmState[contractId];
        if (current != L3Types.ContractState.MONITORING && current != L3Types.ContractState.ARBITRATION) {
            revert L3Errors.L3_InvalidStateForAIInput(contractId, uint8(current));
        }
        if (packet.confidenceBps > 10_000) {
            revert L3Errors.L3_ConfidenceOutOfRange(contractId, packet.confidenceBps);
        }
        if (packet.met && packet.confidenceBps >= 9500) {
            return;
        } else if (packet.met && packet.confidenceBps >= 7500) {
            if (!packet.hasMultiModelConsensus) {
                revert L3Errors.L3_ConsensusRequired(contractId, packet.confidenceBps);
            }
        } else if (packet.met && packet.confidenceBps < 7500) {
            revert L3Errors.L3_ArbitrationRequired(contractId, packet.confidenceBps);
        } else if (!packet.met && packet.confidenceBps < 5000) {
            revert L3Errors.L3_ConfidenceTooLowForNegative(contractId, packet.confidenceBps);
        }
    }

    /// @dev Rule ID: L3-GATE-203
    function _gateOracleDataIntegrity(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        internal
        view
    {
        if (packet.evidence.length < 3) {
            revert L3Errors.L3_InsufficientEvidence(contractId, packet.evidence.length);
        }
        uint256 n = packet.evidence.length;
        for (uint256 i = 0; i < n; i++) {
            L3Types.OracleDataPoint calldata dp = packet.evidence[i];
            if (!registeredOracles[dp.source]) {
                revert L3Errors.L3_UnregisteredOracleSource(contractId, dp.source);
            }
            address expected = oracleSigners[dp.source];
            (address recovered, ECDSA.RecoverError err,) = ECDSA.tryRecover(dp.hash, dp.attestation);
            if (err != ECDSA.RecoverError.NoError || recovered != expected) {
                revert L3Errors.L3_InvalidAttestation(contractId, dp.source, dp.timestamp);
            }
            uint256 maxAge = oracleMaxAge[dp.source];
            if (block.timestamp - dp.timestamp > maxAge) {
                revert L3Errors.L3_StaleOracleData(contractId, dp.source, dp.timestamp, block.timestamp);
            }
            if (dp.confidence < 8000) {
                revert L3Errors.L3_LowOracleConfidence(contractId, dp.source, dp.confidence);
            }
        }
    }

    /// @dev Rule ID: L3-GATE-204
    function _gateConditionRegistry(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        internal
        view
    {
        bytes32 registered = conditionRegistry.getConditionHash(contractId);
        if (packet.conditionId != registered) {
            revert L3Errors.L3_ConditionMismatch(contractId, packet.conditionId, registered);
        }
        uint256 last = lastEvaluatedCycle[contractId];
        if (last != 0 && last == packet.evaluatedAt) {
            revert L3Errors.L3_DuplicateEvaluation(contractId, packet.evaluatedAt);
        }
        bytes32 requiredModel = conditionRegistry.getRequiredModel(contractId);
        if (requiredModel != bytes32(0) && packet.modelVersion != requiredModel) {
            revert L3Errors.L3_ModelVersionIncompatible(contractId, requiredModel, packet.modelVersion);
        }
    }

    /// @dev Rule ID: L3-GATE-205
    function _gateTemporalOrdering(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        internal
        view
    {
        if (packet.evaluatedAt == 0) revert L3Errors.L3_EvaluationTimestampZero(contractId);
        if (packet.evaluatedAt > block.timestamp) {
            revert L3Errors.L3_FutureTimestamp(contractId, packet.evaluatedAt);
        }
        if (block.timestamp - packet.evaluatedAt > 1 hours) {
            revert L3Errors.L3_EvaluationTooOld(contractId, packet.evaluatedAt);
        }
        uint256 last = lastEvaluatedCycle[contractId];
        if (last != 0 && packet.evaluatedAt <= last) {
            revert L3Errors.L3_OutOfOrderEvaluation(contractId, packet.evaluatedAt, last);
        }
    }
}
