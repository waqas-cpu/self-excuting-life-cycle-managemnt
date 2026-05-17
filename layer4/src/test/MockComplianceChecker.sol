// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IComplianceChecker} from "../interfaces/IComplianceChecker.sol";

contract MockComplianceChecker is IComplianceChecker {
    function isVerified(address) external pure returns (bool) {
        return true;
    }

    function isSanctioned(address) external pure returns (bool) {
        return false;
    }

    function canTransfer(address, bytes32, address, uint256, bytes calldata)
        external
        pure
        returns (bool ok, uint8 restrictionCode)
    {
        return (true, 0);
    }

    function isWhitelisted(bytes32, address) external pure returns (bool) {
        return true;
    }
}
