// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IComplianceHook} from "../interfaces/IComplianceHook.sol";

/// @title ComplianceHooks - Sub-layer 3.3 placeholder (ERC-1400 / ERC-3643 wiring in later tranche)
/// @dev Gate L3-GATE-403 jurisdiction hook pattern; default allows all for integration tests.
contract ComplianceHooks is IComplianceHook {
    /// @inheritdoc IComplianceHook
    function canExecute(bytes32, address, address, uint256, bytes32)
        external
        pure
        returns (bool allowed, string memory reason)
    {
        return (true, "");
    }
}
