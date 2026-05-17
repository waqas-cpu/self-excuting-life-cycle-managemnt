// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IRegulatoryRegistry - GATE-L5-003 (vertical decomp 2.3.3)
interface IRegulatoryRegistry {
    event ReportAnchored(
        bytes32 indexed contractId,
        bytes32 reportHash,
        bytes32 jurisdictionHash,
        uint64 filedAt,
        bytes32 templateCidHash
    );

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
    ) external;

    function verifyReport(bytes32 reportId, bytes32 contentHash) external view returns (bool);

    function reportsForContract(bytes32 contractId) external view returns (bytes32[] memory);
}
