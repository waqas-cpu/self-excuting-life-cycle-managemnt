// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {MockZKVerifier} from "@layer4/test/MockZKVerifier.sol";

import {ImmutableEventLog} from "@layer5/audit/ImmutableEventLog.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {ZKProofAnchor} from "@layer5/zk/ZKProofAnchor.sol";
import {RegulatoryRegistry} from "@layer5/regulatory/RegulatoryRegistry.sol";
import {DisputeResolution} from "@layer5/dispute/DisputeResolution.sol";
import {SettlementHub} from "@layer5/audit/SettlementHub.sol";
import {AuditCoordinator} from "@layer5/audit/AuditCoordinator.sol";

/// @title DeploySepoliaL5 - deploy full L5 stack per agentic workflow section 8
contract DeploySepoliaL5 is Script {
    using stdJson for string;

    uint256 internal constant SEPOLIA_CHAIN_ID = 11_155_111;

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        vm.chainId(SEPOLIA_CHAIN_ID);
        require(block.chainid == SEPOLIA_CHAIN_ID, "wrong chain");

        string memory l4Path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        address l4Verifier = address(0);
        if (vm.exists(l4Path)) {
            string memory json = vm.readFile(l4Path);
            l4Verifier = json.readAddress(".l4ZkVerifierAdapter");
        }

        vm.startBroadcast(deployerKey);

        if (l4Verifier == address(0)) {
            require(
                keccak256(bytes(vm.envOr("ALLOW_MOCK_ZK_VERIFIER", string("0")))) == keccak256(bytes("1")),
                "set l4ZkVerifierAdapter or ALLOW_MOCK_ZK_VERIFIER=1"
            );
            MockZKVerifier mock = new MockZKVerifier();
            l4Verifier = address(mock);
        }

        ImmutableEventLog eventLog = new ImmutableEventLog(deployer);
        EventSourcing sourcing = new EventSourcing(deployer);
        AuditTrailRegistry trail = new AuditTrailRegistry(deployer);
        ZKProofAnchor zkAnchor = new ZKProofAnchor(deployer, l4Verifier);
        RegulatoryRegistry regulatory = new RegulatoryRegistry(deployer);
        DisputeResolution disputes = new DisputeResolution(deployer);
        SettlementHub hub = new SettlementHub(
            deployer, eventLog, sourcing, trail, zkAnchor, regulatory, disputes
        );
        AuditCoordinator coordinator =
            new AuditCoordinator(deployer, address(sourcing), address(trail));

        eventLog.grantRole(eventLog.LIFECYCLE_ROLE(), address(hub));
        zkAnchor.grantRole(zkAnchor.ANCHOR_ROLE(), address(hub));
        zkAnchor.grantRole(zkAnchor.ORACLE_ADAPTER_ROLE(), deployer);
        sourcing.grantRole(sourcing.RECORDER_ROLE(), address(coordinator));
        sourcing.grantRole(sourcing.RECORDER_ROLE(), address(hub));
        trail.grantRole(trail.ANCHOR_ROLE(), address(coordinator));
        trail.grantRole(trail.ANCHOR_ROLE(), address(hub));
        regulatory.grantRole(regulatory.FILING_AGENT_ROLE(), address(hub));
        hub.grantRole(hub.COORDINATOR_ROLE(), deployer);
        coordinator.grantRole(coordinator.COORDINATOR_ROLE(), deployer);

        vm.stopBroadcast();

        _writeDeploymentJson(deployer, eventLog, sourcing, trail, zkAnchor, regulatory, disputes, hub, coordinator);
    }

    function _writeDeploymentJson(
        address deployer,
        ImmutableEventLog eventLog,
        EventSourcing sourcing,
        AuditTrailRegistry trail,
        ZKProofAnchor zkAnchor,
        RegulatoryRegistry regulatory,
        DisputeResolution disputes,
        SettlementHub hub,
        AuditCoordinator coordinator
    ) internal {
        string memory path = string.concat(vm.projectRoot(), "/deployments/sepolia-l5.json");
        string memory key = "l5deploy";
        string memory json = vm.serializeUint(key, "chainId", SEPOLIA_CHAIN_ID);
        json = vm.serializeAddress(key, "immutableEventLog", address(eventLog));
        json = vm.serializeAddress(key, "eventSourcing", address(sourcing));
        json = vm.serializeAddress(key, "auditTrailRegistry", address(trail));
        json = vm.serializeAddress(key, "zkProofAnchor", address(zkAnchor));
        json = vm.serializeAddress(key, "regulatoryRegistry", address(regulatory));
        json = vm.serializeAddress(key, "disputeResolution", address(disputes));
        json = vm.serializeAddress(key, "settlementHub", address(hub));
        json = vm.serializeAddress(key, "auditCoordinator", address(coordinator));
        json = vm.serializeAddress(key, "deployer", deployer);
        vm.writeJson(json, path);
        console2.log("L5 stack written to", path);
    }
}
