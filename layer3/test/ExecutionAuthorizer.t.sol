// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "../src/types/L3Types.sol";
import {L3Errors} from "../src/libraries/L3Errors.sol";
import {ILifecycleView} from "../src/interfaces/ILifecycleView.sol";
import {ExecutionAuthorizer} from "../src/execution/ExecutionAuthorizer.sol";

contract MockLifecycleView is ILifecycleView {
    mapping(bytes32 => L3Types.ContractState) internal _fsm;
    mapping(bytes32 => uint256) internal _disputeDeadline;

    function setForTest(bytes32 contractId, L3Types.ContractState s, uint256 deadline) external {
        _fsm[contractId] = s;
        _disputeDeadline[contractId] = deadline;
    }

    function fsmState(bytes32 contractId) external view returns (L3Types.ContractState) {
        return _fsm[contractId];
    }

    function disputeDeadline(bytes32 contractId) external view returns (uint256) {
        return _disputeDeadline[contractId];
    }
}

contract ExecutionAuthorizerTest is Test {
    bytes32 internal constant CID = bytes32(uint256(42));
    bytes32 internal constant OBL = keccak256("obligation");

    address internal admin = address(0xAD01);
    address internal relayer = address(uint160(0xEe11));

    MockLifecycleView internal lifecycle;
    ExecutionAuthorizer internal authorizer;

    function setUp() public {
        lifecycle = new MockLifecycleView();
        authorizer = new ExecutionAuthorizer(admin, address(lifecycle));

        vm.startPrank(admin);
        authorizer.grantRole(authorizer.EXECUTION_RELAYER_ROLE(), relayer);
        authorizer.setObligationHash(CID, OBL);
        vm.stopPrank();
    }

    function test_revert_disputeWindowOpen_insideWindow() public {
        uint256 ddl = block.timestamp + 24 hours;
        lifecycle.setForTest(CID, L3Types.ContractState.TRIGGERED, ddl);

        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(L3Errors.L3_DisputeWindowOpen.selector, CID, ddl));
        authorizer.authorizeExecution(CID);
    }

    function test_authorizeExecution_succeeds_afterWarpPastDeadline() public {
        uint256 ddl = block.timestamp + 24 hours;
        lifecycle.setForTest(CID, L3Types.ContractState.TRIGGERED, ddl);

        vm.warp(ddl + 1);

        vm.prank(relayer);
        L3Types.ExecutionAuthorization memory auth = authorizer.authorizeExecution(CID);
        assertEq(auth.contractId, CID);
        assertEq(auth.obligationHash, OBL);
        assertEq(uint8(auth.preState), uint8(L3Types.ContractState.TRIGGERED));
        assertEq(auth.disputeDeadline, ddl);
    }

    function test_authorizeExecution_zeroDeadline_skipsDisputeGate() public {
        lifecycle.setForTest(CID, L3Types.ContractState.TRIGGERED, 0);

        vm.prank(relayer);
        L3Types.ExecutionAuthorization memory auth = authorizer.authorizeExecution(CID);
        assertEq(auth.contractId, CID);
        assertEq(auth.disputeDeadline, 0);
    }
}
