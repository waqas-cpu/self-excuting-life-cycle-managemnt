// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IComplianceHook - integration gates section 1.3
interface IComplianceHook {
    /// @notice Returns true if transfer complies with ERC-1400/3643 + jurisdiction
    function canExecute(bytes32 contractId, address from, address to, uint256 amount, bytes32 partitionId)
        external
        view
        returns (bool, string memory reason);
}
