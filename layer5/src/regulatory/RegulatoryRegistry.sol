// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {IRegulatoryRegistry} from "@layer5/interfaces/IRegulatoryRegistry.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

/// @title RegulatoryRegistry - GATE-L5-003 on-chain report hash registry
contract RegulatoryRegistry is IRegulatoryRegistry, AccessControl {
    bytes32 public constant FILING_AGENT_ROLE = keccak256("FILING_AGENT_ROLE");

    struct ReportRecord {
        bytes32 contractId;
        bytes32 contentHash;
        bytes32 eventLogCidHash;
        bytes32 reportTypeHash;
        uint256 periodFrom;
        uint256 periodTo;
        bytes32 jurisdictionHash;
        bytes32 templateCidHash;
        uint64 filedAt;
    }

    mapping(bytes32 reportId => ReportRecord) public reports;
    mapping(bytes32 contractId => bytes32[]) internal _reportIds;

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FILING_AGENT_ROLE, admin);
    }

    function registerReport(
        bytes32 reportId,
        bytes32 contractId,
        bytes32 contentHash,
        bytes32 eventLogCidHash,
        bytes32[] calldata proofReferences,
        bytes32 reportTypeHash,
        uint256 periodFrom,
        uint256 periodTo,
        bytes32 jurisdictionHash,
        bytes32 templateCidHash
    ) external onlyRole(FILING_AGENT_ROLE) {
        if (reports[reportId].filedAt != 0) revert L5Errors.ReportAlreadyRegistered(reportId);

        reports[reportId] = ReportRecord({
            contractId: contractId,
            contentHash: contentHash,
            eventLogCidHash: eventLogCidHash,
            reportTypeHash: reportTypeHash,
            periodFrom: periodFrom,
            periodTo: periodTo,
            jurisdictionHash: jurisdictionHash,
            templateCidHash: templateCidHash,
            filedAt: uint64(block.timestamp)
        });
        _reportIds[contractId].push(reportId);

        bytes32 proofDigest = proofReferences.length == 0
            ? bytes32(0)
            : keccak256(abi.encodePacked(proofReferences));

        emit ReportAnchored(
            contractId,
            contentHash,
            jurisdictionHash,
            uint64(block.timestamp),
            keccak256(abi.encodePacked(templateCidHash, proofDigest))
        );
    }

    function verifyReport(bytes32 reportId, bytes32 contentHash) external view returns (bool) {
        return reports[reportId].contentHash == contentHash && reports[reportId].filedAt != 0;
    }

    function reportsForContract(bytes32 contractId) external view returns (bytes32[] memory) {
        return _reportIds[contractId];
    }
}
