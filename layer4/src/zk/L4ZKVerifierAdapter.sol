// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IZKVerifier} from "@layer4/interfaces/IZKVerifier.sol";

/// @title IZKVerifierRouterL3 - minimal L3 router surface
interface IZKVerifierRouterL3 {
    function verifierOf(bytes32 modelVersion) external view returns (address);
}

/// @title L4ZKVerifierAdapter - routes to L2/L3 verifier by model version (gate 4.1.2)
contract L4ZKVerifierAdapter is IZKVerifier {
    IZKVerifierRouterL3 public immutable router;
    bytes32 public immutable modelVersion;

    constructor(address router_, bytes32 modelVersion_) {
        router = IZKVerifierRouterL3(router_);
        modelVersion = modelVersion_;
    }

    function verifyProof(bytes calldata proof, uint256[] calldata publicInputs)
        external
        view
        returns (bool)
    {
        address verifierAddr = router.verifierOf(modelVersion);
        if (verifierAddr == address(0)) return false;
        return IZKVerifier(verifierAddr).verifyProof(proof, publicInputs);
    }
}
