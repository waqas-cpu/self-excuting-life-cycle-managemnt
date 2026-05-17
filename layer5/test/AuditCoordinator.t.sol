// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {AuditCoordinator} from "@layer5/audit/AuditCoordinator.sol";

contract AuditCoordinatorTest is Test {
    EventSourcing internal sourcing;
    AuditTrailRegistry internal registry;
    AuditCoordinator internal coordinator;

    address internal admin = address(0xA11CE);
    bytes32 internal constant CID = keccak256("l5-settlement");
    bytes32 internal constant TX = keccak256("safe-tx");
    bytes internal constant ZK = hex"010203";

    function setUp() public {
        sourcing = new EventSourcing(admin);
        registry = new AuditTrailRegistry(admin);
        coordinator = new AuditCoordinator(admin, address(sourcing), address(registry));
        vm.startPrank(admin);
        sourcing.grantRole(sourcing.RECORDER_ROLE(), address(coordinator));
        registry.grantRole(registry.ANCHOR_ROLE(), address(coordinator));
        vm.stopPrank();
    }

    function test_recordSettlement_anchorsAndAppends() public {
        bytes32 proofId = keccak256(abi.encode(CID, TX, ZK));
        bytes32 digest = keccak256("timeline-json");

        L5Types.TimelineAnchor memory anchor = L5Types.TimelineAnchor({
            contractId: CID,
            batchId: keccak256("batch"),
            txHash: TX,
            proofId: proofId,
            reportCid: keccak256("report"),
            timelineDigest: digest,
            inputHash: keccak256("inputs"),
            outputCommitment: bytes32(uint256(1)),
            obligationHash: bytes32(0),
            executionBlock: 1,
            confirmationDepth: 12,
            settledAt: block.timestamp
        });

        vm.prank(admin);
        uint256 seq = coordinator.recordSettlement(anchor, ZK);

        assertEq(seq, 1);
        assertEq(registry.getAnchor(CID).timelineDigest, digest);
    }
}
