// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IZKVerifier} from "../interfaces/IZKVerifier.sol";

/// @title MockZKVerifier - tests and local dev (Gate L3-GATE-201)
contract MockZKVerifier is IZKVerifier {
    uint256 private immutable _expected;
    bool private _valid;

    constructor(uint256 expectedPublicInputs, bool initiallyValid) {
        _expected = expectedPublicInputs;
        _valid = initiallyValid;
    }

    function setValid(bool v) external {
        _valid = v;
    }

    function expectedPublicInputCount() external view returns (uint256) {
        return _expected;
    }

    function verifyProof(bytes calldata, uint256[] calldata) external view returns (bool) {
        return _valid;
    }
}
