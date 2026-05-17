// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IComplianceChecker} from "@layer4/interfaces/IComplianceChecker.sol";

interface IERC3643IdentityRegistry {
    function isVerified(address account) external view returns (bool);
}

interface IERC1400 {
    function canTransfer(bytes32 partition, address to, uint256 value, bytes calldata data)
        external
        view
        returns (bool, bytes32, uint256);
}

interface ISanctionsOracle {
    function isSanctioned(address account) external view returns (bool);
}

interface IWhitelistRegistry {
    function isWhitelisted(bytes32 jurisdiction, address account) external view returns (bool);
}

/// @title ComplianceCheckerAdapter - gates 4.3.1 through 4.3.4
contract ComplianceCheckerAdapter is IComplianceChecker {
    IERC3643IdentityRegistry public immutable identityRegistry;
    ISanctionsOracle public immutable sanctionsOracle;
    IWhitelistRegistry public immutable whitelistRegistry;

    constructor(address identityRegistry_, address sanctionsOracle_, address whitelistRegistry_) {
        identityRegistry = IERC3643IdentityRegistry(identityRegistry_);
        sanctionsOracle = ISanctionsOracle(sanctionsOracle_);
        whitelistRegistry = IWhitelistRegistry(whitelistRegistry_);
    }

    function isVerified(address account) external view returns (bool) {
        return identityRegistry.isVerified(account);
    }

    function isSanctioned(address account) external view returns (bool) {
        return sanctionsOracle.isSanctioned(account);
    }

    function canTransfer(address token, bytes32 partitionId, address to, uint256 value, bytes calldata data)
        external
        view
        returns (bool ok, uint8 restrictionCode)
    {
        if (token == address(0)) return (true, 0);
        (bool allowed,, uint256 code) = IERC1400(token).canTransfer(partitionId, to, value, data);
        return (allowed, uint8(code));
    }

    function isWhitelisted(bytes32 jurisdiction, address account) external view returns (bool) {
        return whitelistRegistry.isWhitelisted(jurisdiction, account);
    }
}
