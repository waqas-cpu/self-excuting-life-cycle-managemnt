// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title ISafe - Safe{Core} v1.4 subset (gates 4.6.x)
interface ISafe {
    enum Operation {
        Call,
        DelegateCall
    }

    function execTransactionFromModule(
        address to,
        uint256 value,
        bytes calldata data,
        Operation operation
    ) external returns (bool success);

    function getThreshold() external view returns (uint256);

    function nonce() external view returns (uint256);

    function isOwner(address owner) external view returns (bool);
}

/// @title ISafeModule - module hook surface
interface ISafeModule {
    function execTransactionFromModule(
        address to,
        uint256 value,
        bytes calldata data,
        ISafe.Operation operation
    ) external returns (bool success);
}
