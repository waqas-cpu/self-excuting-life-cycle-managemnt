// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

contract L5HandoffHarness {
    function checkHandoff(L5Types.TimelineAnchor memory anchor) external view {
        L5GatesLib.validateL4Handoff(anchor, L5Types.MIN_CONFIRMATIONS);
    }

    function checkProofSize(bytes memory proof) external pure {
        L5GatesLib.validateProofSize(proof);
    }
}

contract L5HandoffTest is Test {
    L5HandoffHarness internal harness = new L5HandoffHarness();

    function test_validateL4Handoff_requiresConfirmations() public {
        L5Types.TimelineAnchor memory anchor = L5Types.TimelineAnchor({
            contractId: keccak256("c"),
            batchId: bytes32(uint256(1)),
            txHash: keccak256("tx"),
            proofId: bytes32(0),
            reportCid: bytes32(0),
            timelineDigest: keccak256("digest"),
            inputHash: bytes32(0),
            outputCommitment: bytes32(0),
            obligationHash: bytes32(0),
            executionBlock: block.number,
            confirmationDepth: 12,
            settledAt: block.timestamp
        });

        vm.expectRevert(
            abi.encodeWithSelector(
                L5Errors.Handoff__ExecutionNotFinal.selector, anchor.contractId, anchor.executionBlock, block.number
            )
        );
        harness.checkHandoff(anchor);
    }

    function test_validateProofSize_rejectsOversized() public {
        bytes memory big = new bytes(4097);
        vm.expectRevert(abi.encodeWithSelector(L5Errors.Proof__TooLarge.selector, 4097, 4096));
        harness.checkProofSize(big);
    }
}
