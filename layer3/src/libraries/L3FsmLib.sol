// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title L3FsmLib - pure transition matrix (Integration Gates section 3.1)
library L3FsmLib {
    /// @dev Agentic rule: no runtime mutation; matrix matches integration gates document.
    function isValidTransition(L3Types.ContractState from, L3Types.ContractState to)
        internal
        pure
        returns (bool)
    {
        if (from == L3Types.ContractState.DRAFT) return to == L3Types.ContractState.PENDING_SIGNATURES;
        if (from == L3Types.ContractState.PENDING_SIGNATURES) return to == L3Types.ContractState.ACTIVE;
        if (from == L3Types.ContractState.ACTIVE) {
            return to == L3Types.ContractState.MONITORING || to == L3Types.ContractState.PAUSED;
        }
        if (from == L3Types.ContractState.MONITORING) {
            return to == L3Types.ContractState.TRIGGERED || to == L3Types.ContractState.EXPIRED
                || to == L3Types.ContractState.PAUSED;
        }
        if (from == L3Types.ContractState.TRIGGERED) {
            return to == L3Types.ContractState.EXECUTING || to == L3Types.ContractState.DISPUTING;
        }
        if (from == L3Types.ContractState.DISPUTING) return to == L3Types.ContractState.ARBITRATION;
        if (from == L3Types.ContractState.ARBITRATION) {
            return to == L3Types.ContractState.EXECUTING || to == L3Types.ContractState.MONITORING;
        }
        if (from == L3Types.ContractState.EXECUTING) {
            return to == L3Types.ContractState.SETTLEMENT_PENDING;
        }
        if (from == L3Types.ContractState.SETTLEMENT_PENDING) return to == L3Types.ContractState.SETTLED;
        if (from == L3Types.ContractState.PAUSED) {
            return to == L3Types.ContractState.ACTIVE || to == L3Types.ContractState.MONITORING;
        }
        return false;
    }

    /// @dev Layer 4 execution rollback and failure paths (integration gates 4.7.3, 4.7.7)
    function isExecutionSpecialTransition(L3Types.ContractState from, L3Types.ContractState to)
        internal
        pure
        returns (bool)
    {
        if (to == L3Types.ContractState.MONITORING) {
            return from == L3Types.ContractState.EXECUTING || from == L3Types.ContractState.SETTLEMENT_PENDING;
        }
        if (to == L3Types.ContractState.ARBITRATION) {
            return from == L3Types.ContractState.EXECUTING || from == L3Types.ContractState.SETTLEMENT_PENDING;
        }
        return false;
    }

    function isAllowedTransition(L3Types.ContractState from, L3Types.ContractState to) internal pure returns (bool) {
        return isValidTransition(from, to) || isExecutionSpecialTransition(from, to);
    }
}
