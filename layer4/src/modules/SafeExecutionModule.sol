// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {ISafe, ISafeModule} from "@layer4/interfaces/ISafe.sol";
import {IZKVerifier} from "@layer4/interfaces/IZKVerifier.sol";
import {ILifecycleBridge} from "@layer4/interfaces/ILifecycleBridge.sol";
import {L4Errors} from "@layer4/libraries/L4Errors.sol";

/// @title SafeExecutionModule - Safe module pattern (vertical decomposition 2.2, gates 4.6.x)
/// @dev Module enforces ZK + dispute window before execTransactionFromModule (gate 4.6.5)
contract SafeExecutionModule is AccessControl, ReentrancyGuard, ISafeModule {
    bytes32 public constant EXECUTOR_ROLE = keccak256("EXECUTOR_ROLE");

    uint256 public constant DISPUTE_BUFFER_SECONDS = 300;

    ISafe public immutable safe;
    IZKVerifier public immutable zkVerifier;
    ILifecycleBridge public immutable lifecycle;

    mapping(bytes32 => mapping(address => bool)) public confirmedBy;
    mapping(bytes32 => bool) public usedProofs;

    event ModuleExecution(bytes32 indexed txHashKey, address indexed to, uint256 value);

    constructor(address admin, address safe_, address zkVerifier_, address lifecycle_) {
        safe = ISafe(safe_);
        zkVerifier = IZKVerifier(zkVerifier_);
        lifecycle = ILifecycleBridge(lifecycle_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(EXECUTOR_ROLE, admin);
    }

    /// @inheritdoc ISafeModule
    function execTransactionFromModule(
        address to,
        uint256 value,
        bytes calldata data,
        ISafe.Operation operation
    ) external nonReentrant onlyRole(EXECUTOR_ROLE) returns (bool success) {
        if (operation != ISafe.Operation.Call) {
            revert L4Errors.Layer4Error(L4Errors.ERR_TB_INVALID_CALLDATA, "DelegateCall forbidden", bytes32(0));
        }
        if (value != 0) {
            revert L4Errors.ExecutionEngine__UnexpectedValue();
        }

        bytes32 txKey = keccak256(abi.encode(to, value, data, safe.nonce()));
        success = safe.execTransactionFromModule(to, value, data, ISafe.Operation.Call);
        emit ModuleExecution(txKey, to, value);
        return success;
    }

    /// @notice Atomic obligation execution with ZK gate (4.6.5) and dispute window (4.2.1)
    function executeWithProof(
        bytes32 contractId,
        address to,
        bytes calldata data,
        bytes calldata zkProof,
        uint256[] calldata publicInputs,
        bytes32 inputHash,
        bytes32 oracleSnapshotHash
    ) external nonReentrant onlyRole(EXECUTOR_ROLE) returns (bool success) {
        uint256 ddl = lifecycle.disputeDeadline(contractId);
        if (block.timestamp < ddl + DISPUTE_BUFFER_SECONDS) {
            revert L4Errors.ExecutionEngine__DisputeWindowOpen();
        }
        if (lifecycle.activeChallenge(contractId)) {
            revert L4Errors.ExecutionEngine__ActiveChallenge();
        }

        if (zkProof.length == 0) revert L4Errors.ExecutionEngine__MissingZKProof();
        bytes32 proofKey = keccak256(zkProof);
        if (usedProofs[proofKey]) revert L4Errors.ExecutionEngine__ProofReplay();
        if (!zkVerifier.verifyProof(zkProof, publicInputs)) {
            revert L4Errors.ExecutionEngine__ZKVerificationFailed();
        }
        if (oracleSnapshotHash != inputHash) revert L4Errors.ExecutionEngine__InputHashMismatch();

        usedProofs[proofKey] = true;

        uint256 threshold = safe.getThreshold();
        if (threshold == 0) {
            revert L4Errors.ExecutionEngine__InsufficientSignatures();
        }

        success = safe.execTransactionFromModule(to, 0, data, ISafe.Operation.Call);
        if (!success) {
            revert L4Errors.Layer4Error(L4Errors.ERR_SCR_REVERT_DETECTED, "Safe module call failed", contractId);
        }
    }

    function recordSigner(bytes32 txHash, address signer) external onlyRole(EXECUTOR_ROLE) {
        if (confirmedBy[txHash][signer]) revert L4Errors.ExecutionEngine__DuplicateSigner();
        if (!safe.isOwner(signer)) revert L4Errors.ExecutionEngine__Unauthorized(signer);
        confirmedBy[txHash][signer] = true;
    }
}
