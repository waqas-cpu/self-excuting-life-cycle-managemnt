// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {ExecutionEngine} from "@layer4/ExecutionEngine.sol";
import {ZKProofArchive} from "@layer4/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "@layer4/audit/RegulatoryReporter.sol";

/// @title ExecutionEngineDeployer - wires ARCHIVER/REPORTER roles after deployment
library ExecutionEngineDeployer {
    function deploy(
        address admin,
        address zkVerifier,
        address lifecycle,
        address compliance,
        address executionGateway
    ) external returns (ExecutionEngine engine, ZKProofArchive archive, RegulatoryReporter reporter) {
        archive = new ZKProofArchive(admin);
        reporter = new RegulatoryReporter(admin);
        engine = new ExecutionEngine(
            admin, zkVerifier, lifecycle, compliance, executionGateway, address(archive), address(reporter)
        );
        archive.grantRole(archive.ARCHIVER_ROLE(), address(engine));
        reporter.grantRole(reporter.REPORTER_ROLE(), address(engine));
    }
}
