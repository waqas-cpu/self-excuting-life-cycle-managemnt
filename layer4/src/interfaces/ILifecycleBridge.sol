// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

/// @title ILifecycleBridge - read/write FSM surface for L4 (Gates 4.0, 4.7.3)
interface ILifecycleBridge {
    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState);

    function disputeDeadline(bytes32 contractId) external view returns (uint256);

    function activeChallenge(bytes32 contractId) external view returns (bool);

    function registeredObligationHash(bytes32 contractId) external view returns (bytes32);

    function transitionToSettlementPending(bytes32 contractId) external;

    function transitionToSettled(bytes32 contractId, bytes32 txHash) external;

    function transitionToMonitoring(bytes32 contractId, bytes32 attemptHash, string calldata reason) external;

    function transitionToArbitration(bytes32 contractId, bytes32 failureReason) external;
}
