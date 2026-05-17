// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IGovernanceOverride - integration gates section 1.3
interface IGovernanceOverride {
    function emergencyPause(bytes32 contractId) external;

    function resumeAfterTimelock(bytes32 contractId) external;

    function modifyRoutingThreshold(bytes32 contractId, uint256 newThresholdBps) external;
}
