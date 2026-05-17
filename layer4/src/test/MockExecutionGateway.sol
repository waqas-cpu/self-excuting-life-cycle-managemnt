// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";
import {IExecutionGatewayL3} from "../interfaces/IExecutionGatewayL3.sol";

contract MockExecutionGateway is IExecutionGatewayL3 {
    mapping(bytes32 => L3Types.ExecutionAuthorization) public auths;

    function setAuth(bytes32 contractId, L3Types.ExecutionAuthorization calldata auth) external {
        auths[contractId] = auth;
    }

    function authorizeExecution(bytes32 contractId)
        external
        view
        returns (L3Types.ExecutionAuthorization memory)
    {
        return auths[contractId];
    }
}
