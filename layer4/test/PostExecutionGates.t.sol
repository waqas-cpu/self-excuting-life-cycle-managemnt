// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {ZKProofArchive} from "../src/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "../src/audit/RegulatoryReporter.sol";

contract PostExecutionGatesTest is Test {
    ZKProofArchive internal archive;
    RegulatoryReporter internal reporter;

    bytes32 internal constant CID = keccak256("post-exec");
    bytes32 internal constant PROOF_ID = keccak256("proof-1");

    address internal admin = address(0xA11CE);

    function setUp() public {
        archive = new ZKProofArchive(admin);
        reporter = new RegulatoryReporter(admin);
    }

    function test_archiveAndRetrieve() public {
        vm.prank(admin);
        archive.archiveProof(PROOF_ID, CID, hex"abcd", keccak256("in"), bytes32(uint256(1)));

        ZKProofArchive.ArchivedProof memory p = archive.retrieve(PROOF_ID);
        assertEq(p.contractId, CID);
        assertEq(p.inputHash, keccak256("in"));
    }

    function test_regulatoryReport() public {
        vm.prank(admin);
        bytes32 cid = reporter.generateReport(CID, abi.encode("report-body"));
        assertEq(reporter.reports(CID), cid);
        assertFalse(reporter.reportPending(CID));
    }
}
