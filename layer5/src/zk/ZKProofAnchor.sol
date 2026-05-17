// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {IZKVerifier} from "@layer4/interfaces/IZKVerifier.sol";
import {IZKProofAnchor} from "@layer5/interfaces/IZKProofAnchor.sol";
import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

/// @title ZKProofAnchor - GATE-L5-002 dual-hash anchoring (calldata + off-chain CID)
contract ZKProofAnchor is IZKProofAnchor, AccessControl {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");
    bytes32 public constant ORACLE_ADAPTER_ROLE = keccak256("ORACLE_ADAPTER_ROLE");

    IZKVerifier public immutable verifier;

    struct AnchoredProof {
        bytes32 contractId;
        uint256 evalIndex;
        bytes32 inputHash;
        bytes32 outputCommitment;
        bytes32 settlementTxHash;
        bytes32 anchorHash;
        bytes32 ipfsCidHash;
        bytes32 filecoinCidHash;
        uint256 anchoredAt;
    }

    mapping(bytes32 proofId => AnchoredProof) public proofs;
    mapping(bytes32 contractId => bytes32[]) internal _proofIds;

    constructor(address admin, address verifier_) {
        verifier = IZKVerifier(verifier_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, admin);
    }

    /// @inheritdoc IZKProofAnchor
    function anchorProof(
        bytes32 contractId,
        uint256 evalIndex,
        bytes calldata proof,
        bytes32 inputHash,
        bytes32 outputCommitment
    ) external onlyRole(ANCHOR_ROLE) returns (bytes32 proofId) {
        L5GatesLib.validateProofSize(proof);
        proofId = keccak256(proof);
        if (proofs[proofId].anchoredAt != 0) revert L5Errors.ProofAlreadyAnchored(proofId);

        uint256[] memory publicInputs = new uint256[](0);
        if (!verifier.verifyProof(proof, publicInputs)) {
            revert L5Errors.InvalidZKProof(inputHash, proofId);
        }

        proofs[proofId] = AnchoredProof({
            contractId: contractId,
            evalIndex: evalIndex,
            inputHash: inputHash,
            outputCommitment: outputCommitment,
            settlementTxHash: bytes32(0),
            anchorHash: bytes32(0),
            ipfsCidHash: bytes32(0),
            filecoinCidHash: bytes32(0),
            anchoredAt: block.timestamp
        });
        _proofIds[contractId].push(proofId);

        emit ProofAnchored(contractId, evalIndex, inputHash, outputCommitment, bytes32(0), bytes32(0));
    }

    /// @dev RULE-L5-ZK-04: bind L4 settlement txHash before off-chain CID is linked
    function bindSettlementTx(bytes32 proofId, bytes32 settlementTxHash) external onlyRole(ANCHOR_ROLE) {
        AnchoredProof storage p = proofs[proofId];
        if (p.anchoredAt == 0) revert L5Errors.ProofNotFound(proofId);
        if (settlementTxHash == bytes32(0)) revert L5Errors.AuditTrail__TimelineIncomplete(p.contractId);

        p.settlementTxHash = settlementTxHash;
        p.anchorHash = keccak256(abi.encode(settlementTxHash, p.ipfsCidHash));

        emit ProofAnchored(
            p.contractId, p.evalIndex, p.inputHash, p.outputCommitment, settlementTxHash, p.ipfsCidHash
        );
    }

    function linkOffchainStorage(bytes32 proofId, bytes32 ipfsCidHash, bytes32 filecoinCidHash)
        external
        onlyRole(ORACLE_ADAPTER_ROLE)
    {
        AnchoredProof storage p = proofs[proofId];
        if (p.anchoredAt == 0) revert L5Errors.ProofNotFound(proofId);
        if (p.settlementTxHash == bytes32(0)) revert L5Errors.AuditTrail__TimelineIncomplete(p.contractId);

        p.ipfsCidHash = ipfsCidHash;
        p.filecoinCidHash = filecoinCidHash;
        p.anchorHash = keccak256(abi.encode(p.settlementTxHash, ipfsCidHash));
        emit StorageLinked(proofId, ipfsCidHash, filecoinCidHash);
        emit ProofAnchored(
            p.contractId, p.evalIndex, p.inputHash, p.outputCommitment, p.settlementTxHash, ipfsCidHash
        );
    }

    function getProofAnchorHash(bytes32 proofId) external view returns (bytes32) {
        return proofs[proofId].anchorHash;
    }

    function proofsForContract(bytes32 contractId) external view returns (bytes32[] memory) {
        return _proofIds[contractId];
    }
}
