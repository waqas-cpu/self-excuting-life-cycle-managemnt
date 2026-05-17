// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

import {L3Types} from "@layer3/types/L3Types.sol";

import {L4Types} from "@layer4/types/L4Types.sol";
import {L4Errors} from "@layer4/libraries/L4Errors.sol";
import {L4GatesLib} from "@layer4/libraries/L4GatesLib.sol";
import {ExecutionEvents} from "@layer4/events/ExecutionEvents.sol";
import {IZKVerifier} from "@layer4/interfaces/IZKVerifier.sol";
import {ILifecycleBridge} from "@layer4/interfaces/ILifecycleBridge.sol";
import {IComplianceChecker} from "@layer4/interfaces/IComplianceChecker.sol";
import {IExecutionGatewayL3} from "@layer4/interfaces/IExecutionGatewayL3.sol";
import {ZKProofArchive} from "@layer4/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "@layer4/audit/RegulatoryReporter.sol";

/// @title ExecutionEngine - Layer 4 value-transfer orchestrator (SEVERITY-0)
/// @dev Pre-execution gates 4.0 through 4.4 and settlement gates 4.7.x
contract ExecutionEngine is AccessControl, ReentrancyGuard, ExecutionEvents {
    bytes32 public constant EXECUTOR_ROLE = keccak256("EXECUTOR_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    bytes32 public constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    bytes32 public constant EXECUTE_OBLIGATION_TYPEHASH = keccak256(
        "ExecuteObligation(bytes32 contractId,uint256 obligationIndex,address to,uint256 value,bytes data,uint256 executionNonce)"
    );

    IZKVerifier public immutable zkVerifier;
    ILifecycleBridge public immutable lifecycle;
    IComplianceChecker public immutable compliance;
    IExecutionGatewayL3 public immutable executionGateway;
    ZKProofArchive public immutable zkArchive;
    RegulatoryReporter public immutable regulatoryReporter;

    bytes32 public immutable DOMAIN_SEPARATOR;

    uint256 public executionNonce;
    uint256 public requiredConfirmations = L4GatesLib.CONFIRMATION_DEPTH;

    bool public emergencyPaused;
    bytes32 public jurisdiction;

    mapping(address => bool) public relayers;
    mapping(address => bool) public parties;
    mapping(bytes32 => bool) public usedProofs;
    mapping(bytes32 => L4Types.ExecutionStatus) public executionStatus;
    mapping(bytes32 => bytes32) public executionLog;
    mapping(bytes32 => uint256) public executionAttempts;
    mapping(bytes32 => uint256) public triggeredAt;

    constructor(
        address admin,
        address zkVerifier_,
        address lifecycle_,
        address compliance_,
        address executionGateway_,
        address zkArchive_,
        address regulatoryReporter_
    ) {
        zkVerifier = IZKVerifier(zkVerifier_);
        lifecycle = ILifecycleBridge(lifecycle_);
        compliance = IComplianceChecker(compliance_);
        executionGateway = IExecutionGatewayL3(executionGateway_);
        zkArchive = ZKProofArchive(zkArchive_);
        regulatoryReporter = RegulatoryReporter(regulatoryReporter_);

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(EXECUTOR_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);

        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256(bytes("SelfExecutingContract")),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    function setRelayer(address account, bool allowed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        relayers[account] = allowed;
    }

    function setParty(address account, bool allowed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        parties[account] = allowed;
    }

    function setEmergencyPause(bool paused) external onlyRole(PAUSER_ROLE) {
        emergencyPaused = paused;
    }

    function setJurisdiction(bytes32 jurisdiction_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        jurisdiction = jurisdiction_;
    }

    modifier onlyWithValidEIP712(bytes32 structHash, bytes memory signature, address expectedSigner) {
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash));
        if (!SignatureChecker.isValidSignatureNow(expectedSigner, digest, signature)) {
            revert L4Errors.ExecutionEngine__InvalidEIP712Signature();
        }
        _;
    }

    function submitExecution(L4Types.ExecutionRequest calldata request)
        external
        nonReentrant
        onlyRole(EXECUTOR_ROLE)
        returns (bytes32 batchId, bytes32 execId)
    {
        if (emergencyPaused) {
            revert L4Errors.Layer4Error(
                L4Errors.ERR_MEG_EMERGENCY_PAUSE_ACTIVE, "Emergency pause", request.contractId
            );
        }

        L4GatesLib.validateCaller(msg.sender, relayers, parties);

        L3Types.ContractState fsm = lifecycle.fsmState(request.contractId);
        L4GatesLib.validateFsmState(fsm);

        L4GatesLib.validateDisputeWindow(
            request.disputeDeadline, request.activeChallenge, lifecycle, request.contractId
        );

        L4GatesLib.validateZkProof(
            request.zkProof,
            request.publicInputs,
            request.oracleSnapshotHash,
            request.inputHash,
            request.outputCommitment,
            usedProofs,
            zkVerifier
        );

        bytes32 registered = lifecycle.registeredObligationHash(request.contractId);
        L4GatesLib.validateIdempotency(
            request.contractId,
            request.obligationHash,
            executionStatus[request.contractId],
            fsm,
            registered,
            request.obligations
        );

        L4GatesLib.validateCompliance(request.obligations, compliance, jurisdiction);

        L3Types.ExecutionAuthorization memory auth =
            executionGateway.authorizeExecution(request.contractId);
        if (auth.obligationHash != bytes32(0) && auth.obligationHash != request.obligationHash) {
            revert L4Errors.ExecutionEngine__ObligationTampered();
        }

        uint256 nonce = executionNonce;
        execId = L4GatesLib.executionId(request.contractId, request.obligationHash, nonce);
        batchId = keccak256(abi.encode(request.contractId, execId, block.timestamp));

        usedProofs[keccak256(request.zkProof)] = true;
        executionStatus[request.contractId] = L4Types.ExecutionStatus.SETTLEMENT_PENDING;
        triggeredAt[request.contractId] = block.timestamp;
        executionNonce = nonce + 1;

        lifecycle.transitionToSettlementPending(request.contractId);

        emit ExecutionInitiated(
            request.contractId,
            batchId,
            request.obligations.length,
            msg.sender,
            block.timestamp
        );

        _emitObligationTransfers(request);

        return (batchId, execId);
    }

    function recordSubmission(
        bytes32 contractId,
        bytes32 txHash,
        uint256 nonce_,
        uint256 gasLimit,
        uint256 maxFeePerGas
    ) external onlyRole(EXECUTOR_ROLE) {
        executionLog[contractId] = txHash;
        emit TransactionSubmitted(contractId, txHash, nonce_, gasLimit, maxFeePerGas);
    }

    function confirmSettlement(
        bytes32 contractId,
        bytes32 txHash,
        uint256 executionBlock,
        uint256 confirmationDepth,
        uint256 gasUsed,
        uint256 totalValueTransferred,
        bytes calldata zkProof,
        bytes32 inputHash,
        bytes32 outputCommitment,
        bytes calldata regulatoryPayload
    ) external onlyRole(EXECUTOR_ROLE) {
        if (confirmationDepth < requiredConfirmations) {
            revert L4Errors.ExecutionEngine__ConfirmationDepthInsufficient();
        }

        if (block.number < executionBlock + requiredConfirmations) {
            revert L4Errors.ExecutionEngine__ConfirmationDepthInsufficient();
        }

        executionStatus[contractId] = L4Types.ExecutionStatus.SETTLED;
        lifecycle.transitionToSettled(contractId, txHash);

        _finalizePostExecution(contractId, txHash, zkProof, inputHash, outputCommitment, regulatoryPayload);

        bytes32 batchId = keccak256(abi.encode(contractId, txHash));

        emit TransactionConfirmed(contractId, txHash, block.number, confirmationDepth, gasUsed);
        emit SettlementComplete(contractId, batchId, gasUsed, totalValueTransferred, block.timestamp);
        emit ContractSettled(contractId, txHash);
    }

    function rollback(
        bytes32 contractId,
        bytes32 batchId,
        bytes32 txHash,
        string calldata reason
    ) external onlyRole(EXECUTOR_ROLE) {
        bytes32 attemptHash = keccak256(abi.encode(txHash, block.number, reason));
        executionStatus[contractId] = L4Types.ExecutionStatus.ROLLED_BACK;

        lifecycle.transitionToMonitoring(contractId, attemptHash, reason);

        emit RollbackExecuted(contractId, batchId, txHash, reason);
        emit ExecutionRolledBack(contractId, attemptHash, reason);
    }

    function escalateToArbitration(bytes32 contractId, bytes32 failureReason) external onlyRole(EXECUTOR_ROLE) {
        executionStatus[contractId] = L4Types.ExecutionStatus.FAILED;
        lifecycle.transitionToArbitration(contractId, failureReason);
    }

    function recordRetry(bytes32 contractId, uint8 attempt, uint256 newMaxFeePerGas) external onlyRole(EXECUTOR_ROLE) {
        uint256 attempts = executionAttempts[contractId] + 1;
        if (attempts > 3) revert L4Errors.ExecutionEngine__MaxRetriesExhausted();
        executionAttempts[contractId] = attempts;
        emit ExecutionRetry(contractId, attempt, newMaxFeePerGas);
    }

    function hashExecuteObligation(L4Types.ExecuteObligation calldata ob) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                EXECUTE_OBLIGATION_TYPEHASH,
                ob.contractId,
                ob.obligationIndex,
                ob.to,
                ob.value,
                keccak256(ob.data),
                ob.executionNonce
            )
        );
    }

    function _finalizePostExecution(
        bytes32 contractId,
        bytes32 txHash,
        bytes calldata zkProof,
        bytes32 inputHash,
        bytes32 outputCommitment,
        bytes calldata regulatoryPayload
    ) private {
        bytes32 proofId = keccak256(abi.encode(contractId, txHash, zkProof));
        zkArchive.archiveProof(proofId, contractId, zkProof, inputHash, outputCommitment);
        regulatoryReporter.generateReport(contractId, regulatoryPayload);
    }

    function _emitObligationTransfers(L4Types.ExecutionRequest calldata request) private {
        uint256 len = request.obligations.length;
        for (uint256 i = 0; i < len; ++i) {
            L4Types.Obligation calldata ob = request.obligations[i];
            emit ObligationTransferred(
                request.contractId, ob.partitionId, ob.to, ob.value, request.oracleSnapshotHash
            );
        }
    }
}
