// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title IExecutionGateway - section 1.2 boundary to Layer 4
interface IExecutionGateway {
    function authorizeExecution(bytes32 contractId)
        external
        returns (L3Types.ExecutionAuthorization memory auth);

    function reportSettlement(bytes32 contractId, bool success, bytes32 txHash, string calldata revertReason)
        external;
}
