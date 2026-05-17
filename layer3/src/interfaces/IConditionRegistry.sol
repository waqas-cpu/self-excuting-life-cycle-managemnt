// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title IConditionRegistry - Gate L3-GATE-204 condition binding
interface IConditionRegistry {
    function getConditionHash(bytes32 contractId) external view returns (bytes32);

    function getRequiredModel(bytes32 contractId) external view returns (bytes32);
}
