// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "@layer3/types/L3Types.sol";

import {SafeExecutionModule} from "../src/modules/SafeExecutionModule.sol";
import {MockSafe} from "../src/test/MockSafe.sol";
import {MockZKVerifier} from "../src/test/MockZKVerifier.sol";
import {MockLifecycleBridge} from "../src/test/MockLifecycleBridge.sol";
import {L4Errors} from "../src/libraries/L4Errors.sol";

contract SafeExecutionModuleTest is Test {
    SafeExecutionModule internal module;
    MockSafe internal safe;
    MockLifecycleBridge internal lifecycle;

    bytes32 internal constant CID = keccak256("safe-module");
    bytes32 internal constant ORACLE = keccak256("oracle");
    bytes32 internal constant INPUT = ORACLE;

    address internal admin = address(0xA11CE);
    address internal executor = address(0xE1);

    function setUp() public {
        vm.warp(10_000);
        safe = new MockSafe();
        lifecycle = new MockLifecycleBridge();
        module = new SafeExecutionModule(admin, address(safe), address(new MockZKVerifier()), address(lifecycle));

        lifecycle.setContract(CID, L3Types.ContractState.TRIGGERED, 100, false, bytes32(0));

        vm.startPrank(admin);
        module.grantRole(module.EXECUTOR_ROLE(), executor);
        vm.stopPrank();
    }

    function test_executeWithProof_succeeds() public {
        vm.prank(executor);
        bool ok = module.executeWithProof(
            CID, address(0xB0B), "", hex"0102", new uint256[](0), INPUT, ORACLE
        );
        assertTrue(ok);
    }

    function test_reverts_disputeWindowOpen() public {
        lifecycle.setContract(CID, L3Types.ContractState.TRIGGERED, block.timestamp + 1 days, false, bytes32(0));
        vm.prank(executor);
        vm.expectRevert(L4Errors.ExecutionEngine__DisputeWindowOpen.selector);
        module.executeWithProof(CID, address(0xB0B), "", hex"01", new uint256[](0), INPUT, ORACLE);
    }
}
