// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IZKVerifierRouter} from "../interfaces/IZKVerifierRouter.sol";

/// @title ZKVerifierRouter - maps pinned modelVersion to verifier contracts (IMPLEMENTATION SCOPE)
/// @dev Rule ID L3-GATE-201: verifiers are immutable code references; updates only via admin role.
contract ZKVerifierRouter is AccessControl, IZKVerifierRouter {
    mapping(bytes32 modelVersion => address verifier) private _verifier;

    event VerifierSet(bytes32 indexed modelVersion, address indexed verifier);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    /// @notice Register or replace verifier for a model version hash
    function setVerifier(bytes32 modelVersion, address verifier) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _verifier[modelVersion] = verifier;
        emit VerifierSet(modelVersion, verifier);
    }

    /// @inheritdoc IZKVerifierRouter
    function verifierOf(bytes32 modelVersion) external view returns (address) {
        return _verifier[modelVersion];
    }
}
