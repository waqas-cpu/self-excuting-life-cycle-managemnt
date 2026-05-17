// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {IGovernanceOverride} from "../interfaces/IGovernanceOverride.sol";

/// @title GovernanceModule - Sub-layer 3.4 DAO / pause surface (IMPLEMENTATION SCOPE)
/// @dev Gate L3-GATE-502 and section 5: minimal pause registry; quorum voting is a later tranche.
contract GovernanceModule is AccessControl, IGovernanceOverride {
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");

    mapping(bytes32 contractId => bool paused) public contractPaused;

    event EmergencyPaused(bytes32 indexed contractId, address indexed by);
    event ResumedAfterTimelock(bytes32 indexed contractId, address indexed by);
    event RoutingThresholdModified(bytes32 indexed contractId, uint256 newThresholdBps);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(GUARDIAN_ROLE, admin);
    }

    /// @inheritdoc IGovernanceOverride
    function emergencyPause(bytes32 contractId) external onlyRole(GUARDIAN_ROLE) {
        contractPaused[contractId] = true;
        emit EmergencyPaused(contractId, msg.sender);
    }

    /// @inheritdoc IGovernanceOverride
    function resumeAfterTimelock(bytes32 contractId) external onlyRole(DEFAULT_ADMIN_ROLE) {
        contractPaused[contractId] = false;
        emit ResumedAfterTimelock(contractId, msg.sender);
    }

    /// @inheritdoc IGovernanceOverride
    function modifyRoutingThreshold(bytes32 contractId, uint256 newThresholdBps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        emit RoutingThresholdModified(contractId, newThresholdBps);
    }
}
