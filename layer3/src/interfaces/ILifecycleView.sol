// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title ILifecycleView - minimal read surface for ExecutionAuthorizer (gates 6.x)
interface ILifecycleView {
    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState);

    function disputeDeadline(bytes32 contractId) external view returns (uint256);
}
