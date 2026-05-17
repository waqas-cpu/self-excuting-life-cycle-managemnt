// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
contract EventSourcingTest is Test {
    EventSourcing internal sourcing;
    address internal admin = address(0xA11CE);
    bytes32 internal constant CID = keccak256("contract-audit");

    function setUp() public {
        sourcing = new EventSourcing(admin);
    }

    function test_record_incrementsSequence() public {
        vm.prank(admin);
        uint256 seq = sourcing.record(CID, keccak256("digest-1"));
        assertEq(seq, 1);
        assertEq(sourcing.sequence(CID), 1);
    }

    function test_record_requiresRecorderRole() public {
        vm.expectRevert();
        vm.prank(address(0xBEEF));
        sourcing.record(CID, keccak256("d1"));
    }

    function test_record_secondDigest_seq2() public {
        vm.startPrank(admin);
        sourcing.record(CID, keccak256("d1"));
        uint256 seq = sourcing.record(CID, keccak256("d2"));
        vm.stopPrank();
        assertEq(seq, 2);
    }
}
