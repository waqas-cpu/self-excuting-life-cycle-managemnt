// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ZKProofArchive - post-execution gate 4.8.3
contract ZKProofArchive is AccessControl {
    bytes32 public constant ARCHIVER_ROLE = keccak256("ARCHIVER_ROLE");

    struct ArchivedProof {
        bytes32 contractId;
        bytes proofCid;
        bytes32 inputHash;
        bytes32 outputCommitment;
        uint256 archivedAt;
    }

    mapping(bytes32 proofId => ArchivedProof) public archive;
    mapping(bytes32 contractId => bytes32[]) public proofIdsByContract;

    event ProofArchived(bytes32 indexed proofId, bytes32 indexed contractId, bytes cid);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ARCHIVER_ROLE, admin);
    }

    function archiveProof(
        bytes32 proofId,
        bytes32 contractId,
        bytes calldata proof,
        bytes32 inputHash,
        bytes32 outputCommitment
    ) external onlyRole(ARCHIVER_ROLE) returns (bytes memory cid) {
        cid = proof;
        archive[proofId] = ArchivedProof({
            contractId: contractId,
            proofCid: cid,
            inputHash: inputHash,
            outputCommitment: outputCommitment,
            archivedAt: block.timestamp
        });
        proofIdsByContract[contractId].push(proofId);
        emit ProofArchived(proofId, contractId, cid);
    }

    function retrieve(bytes32 proofId) external view returns (ArchivedProof memory) {
        return archive[proofId];
    }
}
