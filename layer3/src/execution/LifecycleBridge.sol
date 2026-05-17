// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L3Types} from "../types/L3Types.sol";
import {L3Errors} from "../libraries/L3Errors.sol";
import {ILifecycleExecution} from "../interfaces/ILifecycleExecution.sol";
import {ContractEngine} from "../ContractEngine.sol";
import {ExecutionAuthorizer} from "./ExecutionAuthorizer.sol";

/// @title LifecycleBridge - L3 FSM adapter for Layer 4 ExecutionEngine
contract LifecycleBridge is AccessControl, ILifecycleExecution {
    bytes32 public constant L4_CALLER_ROLE = keccak256("L4_CALLER_ROLE");

    ContractEngine public immutable engine;
    ExecutionAuthorizer public immutable authorizer;

    mapping(bytes32 => bool) public challengeActive;
    mapping(bytes32 => bytes32) public lastExecutionAttemptHash;

    event ExecutionAttemptLogged(bytes32 indexed contractId, bytes32 attemptHash, string reason);

    constructor(address admin, address engine_, address authorizer_) {
        engine = ContractEngine(engine_);
        authorizer = ExecutionAuthorizer(authorizer_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function setActiveChallenge(bytes32 contractId, bool active) external onlyRole(DEFAULT_ADMIN_ROLE) {
        challengeActive[contractId] = active;
    }

  /// @notice Grants L4_CALLER_ROLE on this bridge. Engine admin must also grant L4_EXECUTOR_ROLE to this contract.
    function grantL4Caller(address caller) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(L4_CALLER_ROLE, caller);
    }

    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState) {
        return engine.fsmState(contractId);
    }

    function disputeDeadline(bytes32 contractId) external view returns (uint256) {
        return engine.disputeDeadline(contractId);
    }

    function activeChallenge(bytes32 contractId) external view returns (bool) {
        return challengeActive[contractId];
    }

    function registeredObligationHash(bytes32 contractId) external view returns (bytes32) {
        return authorizer.obligationHashOf(contractId);
    }

    function transitionToSettlementPending(bytes32 contractId) external onlyRole(L4_CALLER_ROLE) {
        L3Types.ContractState s = engine.fsmState(contractId);
        if (s == L3Types.ContractState.TRIGGERED) {
            engine.l4Transition(contractId, L3Types.ContractState.EXECUTING);
        }
        engine.l4Transition(contractId, L3Types.ContractState.SETTLEMENT_PENDING);
    }

    function transitionToSettled(bytes32 contractId, bytes32 txHash) external onlyRole(L4_CALLER_ROLE) {
        engine.l4Transition(contractId, L3Types.ContractState.SETTLED);
        lastExecutionAttemptHash[contractId] = txHash;
    }

    function transitionToMonitoring(bytes32 contractId, bytes32 attemptHash, string calldata reason)
        external
        onlyRole(L4_CALLER_ROLE)
    {
        engine.l4Transition(contractId, L3Types.ContractState.MONITORING);
        lastExecutionAttemptHash[contractId] = attemptHash;
        emit ExecutionAttemptLogged(contractId, attemptHash, reason);
    }

    function transitionToArbitration(bytes32 contractId, bytes32 failureReason)
        external
        onlyRole(L4_CALLER_ROLE)
    {
        engine.l4Transition(contractId, L3Types.ContractState.ARBITRATION);
        lastExecutionAttemptHash[contractId] = failureReason;
    }
}
