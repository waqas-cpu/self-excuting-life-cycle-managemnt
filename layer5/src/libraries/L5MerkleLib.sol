// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title L5MerkleLib - incremental event log root (GATE-L5-001 P.1.5 ordering)
library L5MerkleLib {
    function append(bytes32 currentRoot, bytes32 leaf, uint256 logIndex) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(currentRoot, leaf, logIndex));
    }

    function leafHash(
        bytes32 contractId,
        uint8 fromState,
        uint8 toState,
        uint256 timestamp,
        bytes32 triggerHash,
        bytes32 zkProofCommitment,
        address actor,
        uint256 logIndex
    ) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(contractId, fromState, toState, timestamp, triggerHash, zkProofCommitment, actor, logIndex)
        );
    }
}
