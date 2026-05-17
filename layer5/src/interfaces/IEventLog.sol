// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

/// @title IEventLog - GATE-L5-001 (vertical decomp 2.1.3)
interface IEventLog {
    function eventLogRoot(bytes32 contractId) external view returns (bytes32);
    function transitionCount(bytes32 contractId) external view returns (uint256);

    function emitTransition(
        bytes32 contractId,
        L3Types.ContractState from,
        L3Types.ContractState to,
        bytes32 triggerHash,
        bytes32 zkProofCommitment,
        address actor
    ) external returns (bytes32 eventHash);

    function verifyEventInclusion(bytes32 contractId, bytes32 eventHash) external view returns (bool);
}
