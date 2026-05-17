// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title RegulatoryReporter - post-execution gate 4.8.4
contract RegulatoryReporter is AccessControl {
    bytes32 public constant REPORTER_ROLE = keccak256("REPORTER_ROLE");

    mapping(bytes32 contractId => bytes32 reportCid) public reports;
    mapping(bytes32 contractId => bool) public reportPending;

    event RegulatoryReportGenerated(bytes32 indexed contractId, bytes32 reportCid);
    event RegulatoryReportPending(bytes32 indexed contractId);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REPORTER_ROLE, admin);
    }

    function generateReport(bytes32 contractId, bytes calldata reportPayload)
        external
        onlyRole(REPORTER_ROLE)
        returns (bytes32 reportCid)
    {
        reportCid = keccak256(reportPayload);
        reports[contractId] = reportCid;
        reportPending[contractId] = false;
        emit RegulatoryReportGenerated(contractId, reportCid);
    }

    function markReportPending(bytes32 contractId) external onlyRole(REPORTER_ROLE) {
        reportPending[contractId] = true;
        emit RegulatoryReportPending(contractId);
    }
}
