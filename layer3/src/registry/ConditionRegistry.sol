// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IConditionRegistry} from "../interfaces/IConditionRegistry.sol";

/// @title ConditionRegistry - Sub-layer 3.2 (immutable condition hash post-activation)
contract ConditionRegistry is AccessControl, IConditionRegistry {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    error AlreadyActivated();
    error MissingCondition();

    mapping(bytes32 contractId => bytes32 conditionHash) private _condition;
    mapping(bytes32 contractId => bytes32 requiredModel) private _requiredModel;
    mapping(bytes32 contractId => bool activated) private _activated;

    event ConditionRegistered(bytes32 indexed contractId, bytes32 conditionHash, bytes32 requiredModel);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REGISTRAR_ROLE, admin);
    }

    /// @notice Register or update condition before activation
    function registerCondition(bytes32 contractId, bytes32 conditionHash, bytes32 requiredModel)
        external
        onlyRole(REGISTRAR_ROLE)
    {
        if (_activated[contractId]) revert AlreadyActivated();
        _condition[contractId] = conditionHash;
        _requiredModel[contractId] = requiredModel;
        emit ConditionRegistered(contractId, conditionHash, requiredModel);
    }

    /// @notice Freeze condition for a contract instance
    function activate(bytes32 contractId) external onlyRole(REGISTRAR_ROLE) {
        if (_condition[contractId] == bytes32(0)) revert MissingCondition();
        _activated[contractId] = true;
    }

    function getConditionHash(bytes32 contractId) external view returns (bytes32) {
        return _condition[contractId];
    }

    function getRequiredModel(bytes32 contractId) external view returns (bytes32) {
        return _requiredModel[contractId];
    }

    function isActivated(bytes32 contractId) external view returns (bool) {
        return _activated[contractId];
    }
}
