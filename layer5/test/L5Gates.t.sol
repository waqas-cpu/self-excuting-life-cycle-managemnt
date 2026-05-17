// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {MockZKVerifier} from "@layer4/test/MockZKVerifier.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {ImmutableEventLog} from "@layer5/audit/ImmutableEventLog.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {ZKProofAnchor} from "@layer5/zk/ZKProofAnchor.sol";
import {RegulatoryRegistry} from "@layer5/regulatory/RegulatoryRegistry.sol";
import {DisputeResolution} from "@layer5/dispute/DisputeResolution.sol";
import {IDisputeResolution} from "@layer5/interfaces/IDisputeResolution.sol";
import {SettlementHub} from "@layer5/audit/SettlementHub.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

contract L5GatesTest is Test {
    receive() external payable {}
    address internal admin = address(0xA11CE);
    address internal lifecycle = address(0xF50);
    address internal panel1 = address(0xA1);
    address internal panel2 = address(0xA2);
    address internal panel3 = address(0xA3);

    bytes32 internal constant CID = keccak256("l5-gates-contract");
    bytes32 internal constant TX = keccak256("settlement-tx");
    bytes internal constant ZK = hex"010203";

    ImmutableEventLog internal eventLog;
    ZKProofAnchor internal zkAnchor;
    RegulatoryRegistry internal regulatory;
    DisputeResolution internal disputes;
    SettlementHub internal hub;

    function setUp() public {
        MockZKVerifier mock = new MockZKVerifier();
        eventLog = new ImmutableEventLog(admin);
        EventSourcing sourcing = new EventSourcing(admin);
        AuditTrailRegistry trail = new AuditTrailRegistry(admin);
        zkAnchor = new ZKProofAnchor(admin, address(mock));
        regulatory = new RegulatoryRegistry(admin);
        disputes = new DisputeResolution(admin);

        hub = new SettlementHub(
            admin, eventLog, sourcing, trail, zkAnchor, regulatory, disputes
        );

        vm.startPrank(admin);
        eventLog.grantRole(eventLog.LIFECYCLE_ROLE(), address(hub));
        zkAnchor.grantRole(zkAnchor.ANCHOR_ROLE(), address(hub));
        sourcing.grantRole(sourcing.RECORDER_ROLE(), address(hub));
        trail.grantRole(trail.ANCHOR_ROLE(), address(hub));
        regulatory.grantRole(regulatory.FILING_AGENT_ROLE(), address(hub));
        regulatory.grantRole(regulatory.FILING_AGENT_ROLE(), admin);
        hub.grantRole(hub.COORDINATOR_ROLE(), admin);
        vm.stopPrank();
    }

    function test_gate001_eventLog_emitAndVerify() public {
        vm.expectRevert();
        vm.prank(lifecycle);
        eventLog.emitTransition(
            CID,
            L3Types.ContractState.EXECUTING,
            L3Types.ContractState.SETTLED,
            keccak256("trigger"),
            bytes32(uint256(1)),
            lifecycle
        );

        vm.startPrank(admin);
        eventLog.grantRole(eventLog.LIFECYCLE_ROLE(), lifecycle);
        vm.stopPrank();

        vm.prank(lifecycle);
        bytes32 eventHash = eventLog.emitTransition(
            CID,
            L3Types.ContractState.EXECUTING,
            L3Types.ContractState.SETTLED,
            keccak256("trigger"),
            bytes32(uint256(1)),
            lifecycle
        );

        assertTrue(eventLog.verifyEventInclusion(CID, eventHash));
        assertEq(eventLog.transitionCount(CID), 1);
        assertTrue(eventLog.eventLogRoot(CID) != bytes32(0));
    }

    function test_gate002_zkProofAnchor() public {
        vm.startPrank(admin);
        bytes32 proofId = zkAnchor.anchorProof(CID, 0, ZK, keccak256("in"), bytes32(uint256(777)));
        zkAnchor.bindSettlementTx(proofId, TX);
        assertEq(zkAnchor.getProofAnchorHash(proofId), keccak256(abi.encode(TX, bytes32(0))));

        vm.expectRevert(abi.encodeWithSelector(L5Errors.ProofAlreadyAnchored.selector, proofId));
        zkAnchor.anchorProof(CID, 1, ZK, keccak256("in2"), bytes32(uint256(778)));
        vm.stopPrank();
    }

    function test_gate003_regulatoryReport() public {
        bytes32 reportId = keccak256("report-1");
        bytes32 content = keccak256("report-body");

        vm.prank(admin);
        regulatory.registerReport(
            reportId,
            CID,
            content,
            keccak256("event-cid"),
            new bytes32[](0),
            keccak256("MLR_2017_SAR"),
            block.timestamp - 1,
            block.timestamp,
            keccak256("UK-FCA"),
            keccak256("template")
        );

        assertTrue(regulatory.verifyReport(reportId, content));
    }

    function test_gate004_dispute2of3_withdraw() public {
        bytes32 reason = keccak256("reason");
        bytes32 evidence = keccak256("evidence-bundle");

        vm.deal(address(this), 1 ether);
        bytes32 disputeId = disputes.raiseDispute{value: 0.01 ether}(CID, reason, evidence);

        address[3] memory panel = [panel1, panel2, panel3];
        vm.prank(admin);
        disputes.convenePanel(disputeId, panel);

        vm.prank(panel1);
        disputes.castVote(disputeId, true, keccak256("vote1"));
        vm.prank(panel2);
        disputes.castVote(disputeId, true, keccak256("vote2"));

        disputes.resolveDispute(disputeId);

        IDisputeResolution.Dispute memory d = disputes.getDispute(disputeId);
        assertEq(uint8(d.status), uint8(IDisputeResolution.DisputeStatus.RESOLVED));
        assertTrue(d.outcome);
        assertEq(d.bondAmount, 0);
        assertEq(disputes.pendingWithdrawals(address(this)), 0.01 ether);

        uint256 before = address(this).balance;
        disputes.withdrawBond();
        assertEq(address(this).balance, before + 0.01 ether);
    }

    function test_settlementHub_finalize() public {
        vm.warp(2 days);
        vm.roll(20);
        bytes32 proofId = keccak256(abi.encode(CID, TX, ZK));
        L5Types.TimelineAnchor memory anchor = L5Types.TimelineAnchor({
            contractId: CID,
            batchId: keccak256("batch"),
            txHash: TX,
            proofId: proofId,
            reportCid: keccak256("report"),
            timelineDigest: keccak256("timeline"),
            inputHash: keccak256("inputs"),
            outputCommitment: bytes32(uint256(777)),
            obligationHash: keccak256("obligation"),
            executionBlock: 1,
            confirmationDepth: 12,
            settledAt: block.timestamp
        });

        vm.prank(admin);
        (bytes32 anchoredProof, bytes32 reportId) = hub.finalizeSettlement(
            L3Types.ContractState.SETTLEMENT_PENDING,
            anchor,
            0,
            ZK,
            keccak256("reg-report"),
            keccak256("UK-FCA"),
            keccak256("template")
        );

        assertEq(anchoredProof, keccak256(ZK));
        assertTrue(regulatory.verifyReport(reportId, keccak256("reg-report")));
        assertEq(eventLog.transitionCount(CID), 1);
        assertEq(zkAnchor.getProofAnchorHash(anchoredProof), keccak256(abi.encode(TX, bytes32(0))));
    }

    function test_settlementHub_rejectsDoubleFinalize() public {
        test_settlementHub_finalize();
        L5Types.TimelineAnchor memory anchor = L5Types.TimelineAnchor({
            contractId: CID,
            batchId: keccak256("batch2"),
            txHash: TX,
            proofId: keccak256(abi.encode(CID, TX, ZK)),
            reportCid: keccak256("report2"),
            timelineDigest: keccak256("timeline2"),
            inputHash: keccak256("inputs"),
            outputCommitment: bytes32(uint256(777)),
            obligationHash: bytes32(0),
            executionBlock: 1,
            confirmationDepth: 12,
            settledAt: block.timestamp
        });

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(L5Errors.Handoff__AlreadyFinalized.selector, CID));
        hub.finalizeSettlement(
            L3Types.ContractState.SETTLEMENT_PENDING,
            anchor,
            0,
            ZK,
            keccak256("reg-report2"),
            keccak256("UK-FCA"),
            keccak256("template")
        );
    }
}
