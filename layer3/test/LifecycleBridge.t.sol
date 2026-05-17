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

contract LifecycleBridgeTest is Test {
    ContractEngine internal engine;
    ExecutionAuthorizer internal authorizer;
    LifecycleBridge internal bridge;

    bytes32 internal constant CID = keccak256("lifecycle-bridge-contract");

    address internal admin = address(0xA11CE);

    function setUp() public {
        vm.startPrank(admin);
        ConditionRegistry registry = new ConditionRegistry(admin);
        ZKVerifierRouter router = new ZKVerifierRouter(admin);
        MockZKVerifier verifier = new MockZKVerifier(1, true);
        router.setVerifier(keccak256("model"), address(verifier));
        engine = new ContractEngine(admin, address(registry), admin, address(router));
        authorizer = new ExecutionAuthorizer(admin, address(engine));
        bridge = new LifecycleBridge(admin, address(engine), address(authorizer));
        bridge.grantL4Caller(admin);
        engine.grantRole(engine.L4_EXECUTOR_ROLE(), address(bridge));
        engine.governanceSetState(CID, L3Types.ContractState.TRIGGERED);
        vm.stopPrank();
    }

    function test_transitionToSettlementPending() public {
        vm.prank(admin);
        bridge.transitionToSettlementPending(CID);
        assertEq(uint8(engine.fsmState(CID)), uint8(L3Types.ContractState.SETTLEMENT_PENDING));
    }

    function test_rollbackToMonitoring() public {
        vm.startPrank(admin);
        bridge.transitionToSettlementPending(CID);
        bridge.transitionToMonitoring(CID, keccak256("attempt"), "revert");
        vm.stopPrank();
        assertEq(uint8(engine.fsmState(CID)), uint8(L3Types.ContractState.MONITORING));
    }
}
