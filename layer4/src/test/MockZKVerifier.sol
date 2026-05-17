// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IZKVerifier} from "../interfaces/IZKVerifier.sol";

contract MockZKVerifier is IZKVerifier {
    bool public shouldPass = true;

    function setShouldPass(bool pass) external {
        shouldPass = pass;
    }

    function verifyProof(bytes calldata, uint256[] calldata) external view returns (bool) {
        return shouldPass;
    }
}
