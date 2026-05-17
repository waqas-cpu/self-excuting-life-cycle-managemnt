// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {ImmutableEventLog} from "@layer5/audit/ImmutableEventLog.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {ZKProofAnchor} from "@layer5/zk/ZKProofAnchor.sol";
import {RegulatoryRegistry} from "@layer5/regulatory/RegulatoryRegistry.sol";
import {SettlementHub} from "@layer5/audit/SettlementHub.sol";
import {AuditCoordinator} from "@layer5/audit/AuditCoordinator.sol";

/// @title GrantSepoliaL5Roles - complete role wiring after partial deploy broadcast
contract GrantSepoliaL5Roles is Script {
    using stdJson for string;

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        string memory l5Path = string.concat(vm.projectRoot(), "/deployments/sepolia-l5.json");
        string memory json = vm.readFile(l5Path);

        ImmutableEventLog eventLog = ImmutableEventLog(json.readAddress(".immutableEventLog"));
        EventSourcing sourcing = EventSourcing(json.readAddress(".eventSourcing"));
        AuditTrailRegistry trail = AuditTrailRegistry(json.readAddress(".auditTrailRegistry"));
        ZKProofAnchor zkAnchor = ZKProofAnchor(json.readAddress(".zkProofAnchor"));
        RegulatoryRegistry regulatory = RegulatoryRegistry(json.readAddress(".regulatoryRegistry"));
        SettlementHub hub = SettlementHub(json.readAddress(".settlementHub"));
        AuditCoordinator coordinator = AuditCoordinator(json.readAddress(".auditCoordinator"));

        vm.startBroadcast(deployerKey);

        if (!eventLog.hasRole(eventLog.LIFECYCLE_ROLE(), address(hub))) {
            eventLog.grantRole(eventLog.LIFECYCLE_ROLE(), address(hub));
        }
        if (!zkAnchor.hasRole(zkAnchor.ANCHOR_ROLE(), address(hub))) {
            zkAnchor.grantRole(zkAnchor.ANCHOR_ROLE(), address(hub));
        }
        if (!zkAnchor.hasRole(zkAnchor.ORACLE_ADAPTER_ROLE(), deployer)) {
            zkAnchor.grantRole(zkAnchor.ORACLE_ADAPTER_ROLE(), deployer);
        }
        if (!sourcing.hasRole(sourcing.RECORDER_ROLE(), address(coordinator))) {
            sourcing.grantRole(sourcing.RECORDER_ROLE(), address(coordinator));
        }
        if (!sourcing.hasRole(sourcing.RECORDER_ROLE(), address(hub))) {
            sourcing.grantRole(sourcing.RECORDER_ROLE(), address(hub));
        }
        if (!trail.hasRole(trail.ANCHOR_ROLE(), address(coordinator))) {
            trail.grantRole(trail.ANCHOR_ROLE(), address(coordinator));
        }
        if (!trail.hasRole(trail.ANCHOR_ROLE(), address(hub))) {
            trail.grantRole(trail.ANCHOR_ROLE(), address(hub));
        }
        if (!regulatory.hasRole(regulatory.FILING_AGENT_ROLE(), address(hub))) {
            regulatory.grantRole(regulatory.FILING_AGENT_ROLE(), address(hub));
        }
        if (!hub.hasRole(hub.COORDINATOR_ROLE(), deployer)) {
            hub.grantRole(hub.COORDINATOR_ROLE(), deployer);
        }
        if (!coordinator.hasRole(coordinator.COORDINATOR_ROLE(), deployer)) {
            coordinator.grantRole(coordinator.COORDINATOR_ROLE(), deployer);
        }

        vm.stopBroadcast();
        console2.log("L5 roles granted for hub", address(hub));
    }
}
