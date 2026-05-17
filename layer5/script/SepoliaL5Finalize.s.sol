// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {ContractEngine} from "@layer3/ContractEngine.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {SettlementHub} from "@layer5/audit/SettlementHub.sol";
import {ImmutableEventLog} from "@layer5/audit/ImmutableEventLog.sol";

/// @title SepoliaL5Finalize - L4 SETTLED to L5 SettlementHub handoff (integration 4.1)
contract SepoliaL5Finalize is Script {
    using stdJson for string;

    bytes32 internal constant CONTRACT_ID = keccak256("sepolia-natural-v1");

    struct NaturalState {
        bytes32 contractId;
        bytes32 txHash;
        bytes32 inputHash;
        bytes32 outputCommitment;
        bytes32 batchId;
        bytes32 execId;
        bytes32 obligationHash;
        uint256 executionBlock;
    }

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        NaturalState memory st = _loadNaturalState();
        SettlementHub hub = _loadHub();
        ImmutableEventLog eventLog = _loadEventLog();

        require(st.contractId == CONTRACT_ID, "contractId mismatch");
        _requireL4Settled(st.contractId);
        require(eventLog.transitionCount(st.contractId) == 0, "L5 already finalized");

        (L5Types.TimelineAnchor memory anchor, bytes memory zkProof, bytes32 reportHash) =
            _buildHandoff(st);

        vm.startBroadcast(deployerKey);
        (bytes32 anchoredProof, bytes32 reportId) = hub.finalizeSettlement(
            L3Types.ContractState.SETTLEMENT_PENDING,
            anchor,
            0,
            zkProof,
            reportHash,
            keccak256("UK-FCA"),
            keccak256("MLR_2017_SAR_TEMPLATE")
        );
        vm.stopBroadcast();

        _writeResult(st.contractId, anchoredProof, reportId, anchor.proofId, anchor.timelineDigest);
        console2.log("L5 finalize OK transitions", eventLog.transitionCount(st.contractId));
    }

    function _loadNaturalState() internal returns (NaturalState memory st) {
        string memory statePath =
            string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia-natural-state.json");
        require(vm.exists(statePath), "missing sepolia-natural-state.json");
        string memory stateJson = vm.readFile(statePath);
        st.contractId = stateJson.readBytes32(".contractId");
        st.txHash = stateJson.readBytes32(".txHash");
        st.inputHash = stateJson.readBytes32(".inputHash");
        st.outputCommitment = stateJson.readBytes32(".outputCommitment");
        st.batchId = stateJson.readBytes32(".batchId");
        st.execId = stateJson.readBytes32(".execId");
        st.obligationHash = stateJson.readBytes32(".obligationHash");
        st.executionBlock = stateJson.readUint(".executionBlock");
    }

    function _loadHub() internal returns (SettlementHub hub) {
        string memory l5Path = string.concat(vm.projectRoot(), "/deployments/sepolia-l5.json");
        require(vm.exists(l5Path), "missing sepolia-l5.json");
        hub = SettlementHub(vm.readFile(l5Path).readAddress(".settlementHub"));
    }

    function _loadEventLog() internal returns (ImmutableEventLog eventLog) {
        string memory l5Path = string.concat(vm.projectRoot(), "/deployments/sepolia-l5.json");
        eventLog = ImmutableEventLog(vm.readFile(l5Path).readAddress(".immutableEventLog"));
    }

    function _requireL4Settled(bytes32 contractId) internal {
        string memory l4Path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        ContractEngine engine = ContractEngine(vm.readFile(l4Path).readAddress(".contractEngine"));
        require(engine.fsmState(contractId) == L3Types.ContractState.SETTLED, "L4 not SETTLED");
    }

    function _buildHandoff(NaturalState memory st)
        internal
        returns (L5Types.TimelineAnchor memory anchor, bytes memory zkProof, bytes32 reportHash)
    {
        zkProof = abi.encodePacked(keccak256(abi.encodePacked(CONTRACT_ID, "natural-l4-zk")));
        bytes32 proofId = keccak256(abi.encode(st.contractId, st.txHash, zkProof));
        reportHash = keccak256(abi.encode("sepolia-natural-regulatory-report"));
        anchor = L5Types.TimelineAnchor({
            contractId: st.contractId,
            batchId: st.batchId,
            txHash: st.txHash,
            proofId: proofId,
            reportCid: reportHash,
            timelineDigest: keccak256(abi.encode(st.contractId, st.txHash, st.batchId, st.execId, "l5-timeline-v1")),
            inputHash: st.inputHash,
            outputCommitment: st.outputCommitment,
            obligationHash: st.obligationHash,
            executionBlock: st.executionBlock,
            confirmationDepth: L5Types.MIN_CONFIRMATIONS,
            settledAt: block.timestamp
        });
    }

    function _writeResult(
        bytes32 contractId,
        bytes32 anchoredProof,
        bytes32 reportId,
        bytes32 proofId,
        bytes32 timelineDigest
    ) internal {
        string memory path = string.concat(vm.projectRoot(), "/deployments/sepolia-l5-natural-state.json");
        string memory key = "l5natural";
        string memory json = vm.serializeBytes32(key, "contractId", contractId);
        json = vm.serializeBytes32(key, "anchoredProof", anchoredProof);
        json = vm.serializeBytes32(key, "reportId", reportId);
        json = vm.serializeBytes32(key, "proofId", proofId);
        json = vm.serializeBytes32(key, "timelineDigest", timelineDigest);
        json = vm.serializeUint(key, "finalizedAt", block.timestamp);
        vm.writeJson(json, path);
    }
}
