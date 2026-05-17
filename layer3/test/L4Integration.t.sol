// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "../src/types/L3Types.sol";
import {ContractEngine} from "../src/ContractEngine.sol";
import {ConditionRegistry} from "../src/registry/ConditionRegistry.sol";
import {ZKVerifierRouter} from "../src/zk/ZKVerifierRouter.sol";
import {MockZKVerifier} from "../src/test/MockZKVerifier.sol";
import {ExecutionAuthorizer} from "../src/execution/ExecutionAuthorizer.sol";
import {LifecycleBridge} from "../src/execution/LifecycleBridge.sol";

import {ExecutionEngine} from "@layer4/ExecutionEngine.sol";
import {L4Types} from "@layer4/types/L4Types.sol";
import {L4ZKVerifierAdapter} from "@layer4/zk/L4ZKVerifierAdapter.sol";
import {ZKProofArchive} from "@layer4/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "@layer4/audit/RegulatoryReporter.sol";
import {MockComplianceChecker} from "@layer4/test/MockComplianceChecker.sol";
import {MockExecutionGateway} from "@layer4/test/MockExecutionGateway.sol";

/// @dev L3+L4 Anvil-style integration (gates 4.0-4.4 submit, 4.7 confirm, 4.8 archive)
contract L4IntegrationTest is Test {
    ContractEngine internal engine;
    LifecycleBridge internal lifecycle;
    ExecutionAuthorizer internal authorizer;
    ExecutionEngine internal l4;

    bytes32 internal constant CID = keccak256("l4-integration");
    bytes32 internal constant MODEL = keccak256("model-v1");
    bytes32 internal OBL_HASH;
    bytes32 internal constant ORACLE = keccak256("oracle");
    bytes32 internal constant INPUT = ORACLE;
    bytes32 internal constant OUTPUT = bytes32(uint256(1));

    address internal admin = address(0xA11CE);
    address internal executor = address(0xE1);

    function setUp() public {
        vm.startPrank(admin);
        ConditionRegistry registry = new ConditionRegistry(admin);
        ZKVerifierRouter router = new ZKVerifierRouter(admin);
        MockZKVerifier verifier = new MockZKVerifier(0, true);
        router.setVerifier(MODEL, address(verifier));

        engine = new ContractEngine(admin, address(registry), admin, address(router));
        authorizer = new ExecutionAuthorizer(admin, address(engine));
        lifecycle = new LifecycleBridge(admin, address(engine), address(authorizer));

        L4ZKVerifierAdapter zk = new L4ZKVerifierAdapter(address(router), MODEL);
        MockComplianceChecker compliance = new MockComplianceChecker();
        MockExecutionGateway gateway = new MockExecutionGateway();
        ZKProofArchive archive = new ZKProofArchive(admin);
        RegulatoryReporter reporter = new RegulatoryReporter(admin);

        l4 = new ExecutionEngine(
            admin,
            address(zk),
            address(lifecycle),
            address(compliance),
            address(gateway),
            address(archive),
            address(reporter)
        );
        archive.grantRole(archive.ARCHIVER_ROLE(), address(l4));
        reporter.grantRole(reporter.REPORTER_ROLE(), address(l4));

        lifecycle.grantL4Caller(address(l4));
        engine.grantRole(engine.L4_EXECUTOR_ROLE(), address(lifecycle));
        l4.grantRole(l4.EXECUTOR_ROLE(), executor);
        l4.setRelayer(executor, true);

        OBL_HASH = keccak256(abi.encode(_obligations()));
        authorizer.setObligationHash(CID, OBL_HASH);
        engine.governanceSetState(CID, L3Types.ContractState.TRIGGERED);
        vm.warp(block.timestamp + 25 hours);

        L3Types.ExecutionAuthorization memory auth;
        auth.contractId = CID;
        auth.obligationHash = OBL_HASH;
        gateway.setAuth(CID, auth);
        vm.stopPrank();
    }

    function test_fullExecutionAndSettlement() public {
        vm.prank(executor);
        (bytes32 batchId,) = l4.submitExecution(_request());
        assertTrue(batchId != bytes32(0));
        assertEq(uint8(engine.fsmState(CID)), uint8(L3Types.ContractState.SETTLEMENT_PENDING));

        bytes32 txHash = keccak256("safe-tx");
        vm.prank(executor);
        l4.recordSubmission(CID, txHash, 0, 500_000, 30 gwei);

        vm.roll(block.number + 12);
        vm.prank(executor);
        l4.confirmSettlement(
            CID,
            txHash,
            block.number - 12,
            12,
            100_000,
            0,
            hex"0102",
            INPUT,
            OUTPUT,
            abi.encode("regulatory-report")
        );

        assertEq(uint8(engine.fsmState(CID)), uint8(L3Types.ContractState.SETTLED));
    }

    function _obligations() internal pure returns (L4Types.Obligation[] memory obs) {
        obs = new L4Types.Obligation[](1);
        obs[0] = L4Types.Obligation({
            token: address(0xA1),
            partitionId: bytes32(uint256(1)),
            to: address(0xB0B),
            value: 0,
            data: "",
            obligationType: 1
        });
    }

    function _request() internal view returns (L4Types.ExecutionRequest memory req) {
        req = L4Types.ExecutionRequest({
            contractId: CID,
            currentState: L3Types.ContractState.TRIGGERED,
            obligationHash: OBL_HASH,
            oracleSnapshotHash: ORACLE,
            zkProof: hex"0102",
            publicInputs: new uint256[](0),
            inputHash: INPUT,
            outputCommitment: OUTPUT,
            disputeDeadline: block.timestamp - 1,
            activeChallenge: false,
            obligations: _obligations()
        });
    }
}
