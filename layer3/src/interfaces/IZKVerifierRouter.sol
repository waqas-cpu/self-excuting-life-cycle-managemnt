// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IZKVerifierRouter - model-version to on-chain verifier (IMPLEMENTATION SCOPE)
interface IZKVerifierRouter {
    function verifierOf(bytes32 modelVersion) external view returns (address);
}
