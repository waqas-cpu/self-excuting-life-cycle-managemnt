// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "@layer3/types/L3Types.sol";

/// @title IExecutionGatewayL3 - L3 authorization boundary
interface IExecutionGatewayL3 {
    function authorizeExecution(bytes32 contractId)
        external
        view
        returns (L3Types.ExecutionAuthorization memory auth);
}
