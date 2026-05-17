// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title OracleAnchor - minimal CID + attestation reference (horizontal RULE-SOL-01)
contract OracleAnchor {
    struct AnchorRecord {
        bytes32 cidHash;
        bytes32 attestationHash;
        uint256 blockNumber;
    }

    mapping(bytes32 => AnchorRecord) public anchors;

    event DataAnchored(
        bytes32 indexed attestationHash,
        bytes32 indexed cidHash,
        uint256 blockNumber
    );

    function anchor(bytes32 attestationHash, bytes32 cidHash) external {
        anchors[attestationHash] = AnchorRecord({
            cidHash: cidHash,
            attestationHash: attestationHash,
            blockNumber: block.number
        });
        emit DataAnchored(attestationHash, cidHash, block.number);
    }
}
