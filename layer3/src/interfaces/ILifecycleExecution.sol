// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title ILifecycleExecution - L4 to L3 FSM bridge (mirrors layer4 ILifecycleBridge)
interface ILifecycleExecution {
    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState);

    function disputeDeadline(bytes32 contractId) external view returns (uint256);

    function activeChallenge(bytes32 contractId) external view returns (bool);

    function registeredObligationHash(bytes32 contractId) external view returns (bytes32);

    function transitionToSettlementPending(bytes32 contractId) external;

    function transitionToSettled(bytes32 contractId, bytes32 txHash) external;

    function transitionToMonitoring(bytes32 contractId, bytes32 attemptHash, string calldata reason) external;

    function transitionToArbitration(bytes32 contractId, bytes32 failureReason) external;
}
