// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";
import {ILifecycleBridge} from "../interfaces/ILifecycleBridge.sol";

contract MockLifecycleBridge is ILifecycleBridge {
    mapping(bytes32 => L3Types.ContractState) public states;
    mapping(bytes32 => uint256) public deadlines;
    mapping(bytes32 => bool) public challenges;
    mapping(bytes32 => bytes32) public obligationHashes;

    function setContract(
        bytes32 contractId,
        L3Types.ContractState state,
        uint256 deadline,
        bool challenge,
        bytes32 obligationHash
    ) external {
        states[contractId] = state;
        deadlines[contractId] = deadline;
        challenges[contractId] = challenge;
        obligationHashes[contractId] = obligationHash;
    }

    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState) {
        return states[contractId];
    }

    function disputeDeadline(bytes32 contractId) external view returns (uint256) {
        return deadlines[contractId];
    }

    function activeChallenge(bytes32 contractId) external view returns (bool) {
        return challenges[contractId];
    }

    function registeredObligationHash(bytes32 contractId) external view returns (bytes32) {
        return obligationHashes[contractId];
    }

    function transitionToSettlementPending(bytes32) external {}

    function transitionToSettled(bytes32, bytes32) external {}

    function transitionToMonitoring(bytes32, bytes32, string calldata) external {}

    function transitionToArbitration(bytes32, bytes32) external {}
}
