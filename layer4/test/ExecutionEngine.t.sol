// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "@layer3/types/L3Types.sol";

import {ExecutionEngine} from "../src/ExecutionEngine.sol";
import {L4Types} from "../src/types/L4Types.sol";
import {L4Errors} from "../src/libraries/L4Errors.sol";
import {MockLifecycleBridge} from "../src/test/MockLifecycleBridge.sol";
import {MockZKVerifier} from "../src/test/MockZKVerifier.sol";
import {MockComplianceChecker} from "../src/test/MockComplianceChecker.sol";
import {MockExecutionGateway} from "../src/test/MockExecutionGateway.sol";
import {ZKProofArchive} from "../src/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "../src/audit/RegulatoryReporter.sol";

contract ExecutionEngineTest is Test {
    ExecutionEngine internal engine;
    MockLifecycleBridge internal lifecycle;
    MockZKVerifier internal zk;
    MockComplianceChecker internal compliance;
    MockExecutionGateway internal gateway;

    bytes32 internal constant CID = keccak256("contract-1");
    bytes32 internal OBL_HASH;
    bytes32 internal constant ORACLE_HASH = keccak256("oracle-snapshot");
    bytes32 internal constant INPUT_HASH = ORACLE_HASH;
    bytes32 internal constant OUTPUT_COMMITMENT = bytes32(uint256(1)); // met = true

    address internal admin = address(0xA11CE);
    address internal executor = address(0xE1);

    function setUp() public {
        lifecycle = new MockLifecycleBridge();
        zk = new MockZKVerifier();
        compliance = new MockComplianceChecker();
        gateway = new MockExecutionGateway();

        ZKProofArchive archive = new ZKProofArchive(admin);
        RegulatoryReporter reporter = new RegulatoryReporter(admin);
        engine = new ExecutionEngine(
            admin,
            address(zk),
            address(lifecycle),
            address(compliance),
            address(gateway),
            address(archive),
            address(reporter)
        );
        vm.startPrank(admin);
        archive.grantRole(archive.ARCHIVER_ROLE(), address(engine));
        reporter.grantRole(reporter.REPORTER_ROLE(), address(engine));

        engine.grantRole(engine.EXECUTOR_ROLE(), executor);
        engine.setRelayer(executor, true);
        vm.stopPrank();

        OBL_HASH = keccak256(abi.encode(_obligations()));

        lifecycle.setContract(
            CID, L3Types.ContractState.TRIGGERED, block.timestamp - 1, false, OBL_HASH
        );

        L3Types.ExecutionAuthorization memory auth;
        auth.contractId = CID;
        auth.obligationHash = OBL_HASH;
        auth.preState = L3Types.ContractState.TRIGGERED;
        gateway.setAuth(CID, auth);
    }

    function _obligations() internal pure returns (L4Types.Obligation[] memory obs) {
        obs = new L4Types.Obligation[](1);
        obs[0] = L4Types.Obligation({
            token: address(0x00000000000000000000000000000000000000A1),
            partitionId: bytes32(uint256(1)),
            to: address(0x00000000000000000000000000000000000000B0),
            value: 0,
            data: "",
            obligationType: 1
        });
    }

    function _baseRequest() internal view returns (L4Types.ExecutionRequest memory req) {
        L4Types.Obligation[] memory obs = _obligations();

        req = L4Types.ExecutionRequest({
            contractId: CID,
            currentState: L3Types.ContractState.TRIGGERED,
            obligationHash: OBL_HASH,
            oracleSnapshotHash: ORACLE_HASH,
            zkProof: hex"0102",
            publicInputs: new uint256[](0),
            inputHash: INPUT_HASH,
            outputCommitment: OUTPUT_COMMITMENT,
            disputeDeadline: block.timestamp - 1,
            activeChallenge: false,
            obligations: obs
        });
    }

    function testSubmitExecutionPassesGates() public {
        vm.prank(executor);
        (bytes32 batchId,) = engine.submitExecution(_baseRequest());
        assertTrue(batchId != bytes32(0));
        assertEq(uint8(engine.executionStatus(CID)), uint8(L4Types.ExecutionStatus.SETTLEMENT_PENDING));
    }

    function testRevertsOnDisputeWindowOpen() public {
        lifecycle.setContract(CID, L3Types.ContractState.TRIGGERED, block.timestamp + 1 days, false, OBL_HASH);
        L4Types.ExecutionRequest memory req = _baseRequest();
        req.disputeDeadline = block.timestamp + 1 days;

        vm.prank(executor);
        vm.expectRevert(L4Errors.ExecutionEngine__DisputeWindowOpen.selector);
        engine.submitExecution(req);
    }

    function testRevertsOnMissingZKProof() public {
        L4Types.ExecutionRequest memory req = _baseRequest();
        req.zkProof = "";

        vm.prank(executor);
        vm.expectRevert(L4Errors.ExecutionEngine__MissingZKProof.selector);
        engine.submitExecution(req);
    }

    function testRevertsOnProofReplay() public {
        vm.startPrank(executor);
        engine.submitExecution(_baseRequest());
        vm.expectRevert(L4Errors.ExecutionEngine__ProofReplay.selector);
        engine.submitExecution(_baseRequest());
        vm.stopPrank();
    }

    function testRevertsOnInvalidFsmState() public {
        lifecycle.setContract(CID, L3Types.ContractState.MONITORING, block.timestamp - 1, false, OBL_HASH);

        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(L4Errors.ExecutionEngine__InvalidState.selector, uint8(3)));
        engine.submitExecution(_baseRequest());
    }

    function testConfirmSettlementRequiresDepth() public {
        vm.prank(executor);
        engine.submitExecution(_baseRequest());

        vm.prank(executor);
        vm.expectRevert(L4Errors.ExecutionEngine__ConfirmationDepthInsufficient.selector);
        engine.confirmSettlement(
            CID, keccak256("tx"), block.number, 5, 100_000, 0, hex"01", INPUT_HASH, OUTPUT_COMMITMENT, ""
        );
    }
}
