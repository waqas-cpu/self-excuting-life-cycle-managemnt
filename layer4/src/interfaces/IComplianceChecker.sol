// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IComplianceChecker - Gate 4.3 ERC-3643 / sanctions surface
interface IComplianceChecker {
    function isVerified(address account) external view returns (bool);

    function isSanctioned(address account) external view returns (bool);

    function canTransfer(address token, bytes32 partitionId, address to, uint256 value, bytes calldata data)
        external
        view
        returns (bool ok, uint8 restrictionCode);

    function isWhitelisted(bytes32 jurisdiction, address account) external view returns (bool);
}
