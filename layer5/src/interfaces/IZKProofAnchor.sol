// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IZKProofAnchor - GATE-L5-002 (RULE-L5-ZK-01)
interface IZKProofAnchor {
    event ProofAnchored(
        bytes32 indexed contractId,
        uint256 indexed evalIndex,
        bytes32 inputHash,
        bytes32 outputCommitment,
        bytes32 txHash,
        bytes32 ipfsCidHash
    );

    event StorageLinked(bytes32 indexed proofId, bytes32 ipfsCidHash, bytes32 filecoinCidHash);

    function anchorProof(
        bytes32 contractId,
        uint256 evalIndex,
        bytes calldata proof,
        bytes32 inputHash,
        bytes32 outputCommitment
    ) external returns (bytes32 proofId);

    function linkOffchainStorage(bytes32 proofId, bytes32 ipfsCidHash, bytes32 filecoinCidHash) external;

    function getProofAnchorHash(bytes32 proofId) external view returns (bytes32);

    function proofsForContract(bytes32 contractId) external view returns (bytes32[] memory);
}
