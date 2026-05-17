// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title LifecycleFSM - Sub-layer 3.1 state storage and transition events (IMPLEMENTATION SCOPE)
/// @dev Vertical decomposition section 2; AI path transition validity enforced in ContractEngine via L3FsmLib.
abstract contract LifecycleFSM {
    mapping(bytes32 contractId => L3Types.ContractState state) public fsmState;
    mapping(bytes32 contractId => uint256 lastEvaluatedAt) public lastEvaluatedCycle;
    mapping(bytes32 contractId => uint256 transitionNonce) public transitionCount;
    /// @notice Dispute window end (unix seconds) after AI TRIGGERED; 24h window per vertical decomposition
    mapping(bytes32 contractId => uint256 deadline) public disputeDeadline;

    event ContractStateTransitioned(
        bytes32 indexed contractId,
        uint8 fromState,
        uint8 toState,
        address indexed triggerAgent,
        bytes32 proofHash,
        uint256 ts,
        uint256 blockNumber
    );

    function _emitTransition(
        bytes32 contractId,
        L3Types.ContractState prev,
        L3Types.ContractState to,
        address agent,
        bytes32 proofHash
    ) internal {
        emit ContractStateTransitioned(
            contractId, uint8(prev), uint8(to), agent, proofHash, block.timestamp, block.number
        );
        transitionCount[contractId]++;
    }

    function _bootstrapState(bytes32 contractId, L3Types.ContractState newState, address agent) internal {
        L3Types.ContractState prev = fsmState[contractId];
        fsmState[contractId] = newState;
        _emitTransition(contractId, prev, newState, agent, bytes32(0));
    }
}
