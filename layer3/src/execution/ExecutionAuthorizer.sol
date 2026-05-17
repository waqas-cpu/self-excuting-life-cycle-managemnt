// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L3Types} from "../types/L3Types.sol";
import {L3Errors} from "../libraries/L3Errors.sol";
import {ILifecycleView} from "../interfaces/ILifecycleView.sol";
import {IExecutionGateway} from "../interfaces/IExecutionGateway.sol";

/// @title ExecutionAuthorizer - L3 to L4 boundary (IMPLEMENTATION SCOPE)
/// @dev Gate L3-GATE-601 partial - TRIGGERED state and 24h dispute window elapsed before authorization struct is returned.
contract ExecutionAuthorizer is AccessControl, IExecutionGateway {
    bytes32 public constant EXECUTION_RELAYER_ROLE = keccak256("EXECUTION_RELAYER_ROLE");

    ILifecycleView public immutable lifecycle;

    mapping(bytes32 contractId => bytes32 obligationHash) public obligationHashOf;

    event SettlementReported(bytes32 indexed contractId, bool success, bytes32 txHash);

    constructor(address admin, address lifecycleView) {
        lifecycle = ILifecycleView(lifecycleView);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(EXECUTION_RELAYER_ROLE, admin);
    }

    /// @notice Admin binds obligation content-hash for a contract (until full ObligationRegistry exists)
    function setObligationHash(bytes32 contractId, bytes32 obligationHash) external onlyRole(DEFAULT_ADMIN_ROLE) {
        obligationHashOf[contractId] = obligationHash;
    }

    /// @inheritdoc IExecutionGateway
    /// @dev Rule ID L3-GATE-601 (pre-state + dispute window)
    function authorizeExecution(bytes32 contractId)
        external
        view
        onlyRole(EXECUTION_RELAYER_ROLE)
        returns (L3Types.ExecutionAuthorization memory auth)
    {
        L3Types.ContractState s = lifecycle.fsmState(contractId);
        if (s != L3Types.ContractState.TRIGGERED) {
            revert L3Errors.L3_InvalidStateForExecution(contractId, uint8(s));
        }
        uint256 ddl = lifecycle.disputeDeadline(contractId);
        if (ddl != 0 && block.timestamp <= ddl) {
            revert L3Errors.L3_DisputeWindowOpen(contractId, ddl);
        }
        auth.contractId = contractId;
        auth.obligationHash = obligationHashOf[contractId];
        auth.preState = L3Types.ContractState.TRIGGERED;
        auth.disputeDeadline = ddl;
    }

    /// @inheritdoc IExecutionGateway
    function reportSettlement(bytes32 contractId, bool success, bytes32 txHash, string calldata)
        external
        onlyRole(EXECUTION_RELAYER_ROLE)
    {
        emit SettlementReported(contractId, success, txHash);
    }
}
