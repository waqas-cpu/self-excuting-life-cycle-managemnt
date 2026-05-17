// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {ISafe} from "../interfaces/ISafe.sol";

contract MockSafe is ISafe {
    uint256 private _threshold = 1;
    uint256 private _nonce;
    mapping(address => bool) private _owners;

    function setThreshold(uint256 t) external {
        _threshold = t;
    }

    function setOwner(address owner, bool isOwner_) external {
        _owners[owner] = isOwner_;
    }

    function execTransactionFromModule(address, uint256, bytes calldata, Operation)
        external
        returns (bool)
    {
        _nonce++;
        return true;
    }

    function getThreshold() external view returns (uint256) {
        return _threshold;
    }

    function nonce() external view returns (uint256) {
        return _nonce;
    }

    function isOwner(address owner) external view returns (bool) {
        return _owners[owner];
    }
}
