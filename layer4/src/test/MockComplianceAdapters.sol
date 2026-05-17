// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {ComplianceCheckerAdapter} from "../compliance/ComplianceCheckerAdapter.sol";

contract MockIdentityRegistry {
    mapping(address => bool) public verified;

    function setVerified(address account, bool v) external {
        verified[account] = v;
    }

    function isVerified(address account) external view returns (bool) {
        return verified[account];
    }
}

contract MockSanctionsOracle {
    function isSanctioned(address) external pure returns (bool) {
        return false;
    }
}

contract MockWhitelistRegistry {
    function isWhitelisted(bytes32, address) external pure returns (bool) {
        return true;
    }
}

contract MockComplianceDeployer {
    function deploy() external returns (ComplianceCheckerAdapter checker, MockIdentityRegistry identity) {
        identity = new MockIdentityRegistry();
        checker = new ComplianceCheckerAdapter(
            address(identity), address(new MockSanctionsOracle()), address(new MockWhitelistRegistry())
        );
    }
}
