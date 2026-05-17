// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {IEventLog} from "@layer5/interfaces/IEventLog.sol";
import {L5LifecycleEvents} from "@layer5/events/L5LifecycleEvents.sol";
import {L5MerkleLib} from "@layer5/libraries/L5MerkleLib.sol";

/// @title ImmutableEventLog - GATE-L5-001 append-only lifecycle event log
contract ImmutableEventLog is IEventLog, L5LifecycleEvents, AccessControl, ReentrancyGuard {
    bytes32 public constant LIFECYCLE_ROLE = keccak256("LIFECYCLE_ROLE");

    mapping(bytes32 contractId => bytes32 root) public eventLogRoot;
    mapping(bytes32 contractId => uint256 count) internal _transitionCount;
    mapping(bytes32 contractId => mapping(bytes32 eventHash => bool included)) public eventIncluded;

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function emitTransition(
        bytes32 contractId,
        L3Types.ContractState from,
        L3Types.ContractState to,
        bytes32 triggerHash,
        bytes32 zkProofCommitment,
        address actor
    ) external onlyRole(LIFECYCLE_ROLE) returns (bytes32 eventHash) {
        uint256 idx = _transitionCount[contractId];
        eventHash = L5MerkleLib.leafHash(
            contractId,
            uint8(from),
            uint8(to),
            block.timestamp,
            triggerHash,
            zkProofCommitment,
            actor,
            idx
        );

        eventLogRoot[contractId] = L5MerkleLib.append(eventLogRoot[contractId], eventHash, idx);
        eventIncluded[contractId][eventHash] = true;
        _transitionCount[contractId] = idx + 1;

        emit StateTransitioned(contractId, from, to, block.timestamp, triggerHash, zkProofCommitment);
        emit ConditionTriggered(
            contractId,
            uint8(from),
            uint8(to),
            actor,
            zkProofCommitment,
            uint64(block.timestamp),
            block.number
        );
    }

    function transitionCount(bytes32 contractId) external view returns (uint256) {
        return _transitionCount[contractId];
    }

    function verifyEventInclusion(bytes32 contractId, bytes32 eventHash) external view returns (bool) {
        return eventIncluded[contractId][eventHash];
    }

    function appendCorrection(bytes32 contractId, bytes32 originalEventHash, bytes32 correctionHash)
        external
        onlyRole(LIFECYCLE_ROLE)
    {
        emit CorrectionAppended(contractId, originalEventHash, correctionHash, msg.sender);
        bytes32 leaf = keccak256(abi.encodePacked("correction", originalEventHash, correctionHash));
        uint256 idx = _transitionCount[contractId];
        eventLogRoot[contractId] = L5MerkleLib.append(eventLogRoot[contractId], leaf, idx);
        _transitionCount[contractId] = idx + 1;
    }
}
