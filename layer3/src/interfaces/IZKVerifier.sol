// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IZKVerifier - Gate L3-GATE-201 verifier surface
interface IZKVerifier {
    function expectedPublicInputCount() external view returns (uint256);

    function verifyProof(bytes calldata proof, uint256[] calldata publicInputs)
        external
        view
        returns (bool);
}
