// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IZKVerifier - L2 verifier surface (Gate 4.1.2)
interface IZKVerifier {
    function verifyProof(bytes calldata proof, uint256[] calldata publicInputs)
        external
        view
        returns (bool);
}
