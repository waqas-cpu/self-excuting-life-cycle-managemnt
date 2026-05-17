// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {L3Types} from "../types/L3Types.sol";

/// @title IAIInterpretationIngestion - section 1.1 boundary from Layer 2
interface IAIInterpretationIngestion {
    function submitEvaluation(bytes32 contractId, L3Types.AIEvaluationPacket calldata packet)
        external
        returns (bool transitionApproved, L3Types.ContractState nextState);

    function verifyBatch(bytes32[] calldata contractIds, L3Types.AIEvaluationPacket[] calldata packets)
        external
        view
        returns (bool[] memory verified);
}
