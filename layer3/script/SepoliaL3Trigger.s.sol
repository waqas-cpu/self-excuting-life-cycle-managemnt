// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {ContractEngine} from "@layer3/ContractEngine.sol";
import {ConditionRegistry} from "@layer3/registry/ConditionRegistry.sol";

/// @notice Moves a contract MONITORING -> TRIGGERED via real L3 submitEvaluation.
contract SepoliaL3Trigger is Script {
    using stdJson for string;
    bytes32 internal constant CONTRACT_ID = keccak256("sepolia-l3-path-v1");
    bytes32 internal constant CONDITION = keccak256("sepolia-condition-v1");

    bytes32 internal s1 = keccak256("sepolia-oracle-1");
    bytes32 internal s2 = keccak256("sepolia-oracle-2");
    bytes32 internal s3 = keccak256("sepolia-oracle-3");
    bytes32 internal outputCommitment = bytes32(uint256(777));

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        string memory path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        string memory json = vm.readFile(path);

        ContractEngine engine = ContractEngine(json.readAddress(".contractEngine"));
        ConditionRegistry registry = ConditionRegistry(json.readAddress(".conditionRegistry"));
        bytes32 modelVersion = json.readBytes32(".modelVersion");

        vm.startBroadcast(deployerKey);

        if (!engine.registeredOracles(s1)) {
            engine.registerOracleSource(s1, deployer, 7 days);
            engine.registerOracleSource(s2, deployer, 7 days);
            engine.registerOracleSource(s3, deployer, 7 days);
        }

        if (registry.getConditionHash(CONTRACT_ID) == bytes32(0)) {
            registry.registerCondition(CONTRACT_ID, CONDITION, modelVersion);
        }

        if (engine.fsmState(CONTRACT_ID) != L3Types.ContractState.MONITORING) {
            engine.governanceSetState(CONTRACT_ID, L3Types.ContractState.MONITORING);
        }

        uint256 ts = block.timestamp;
        L3Types.OracleDataPoint[] memory ev = _buildEvidence(deployerKey, ts);
        bytes32 inHash = keccak256(abi.encode(ev, modelVersion));
        uint256[] memory pub = new uint256[](1);
        pub[0] = uint256(outputCommitment);

        L3Types.AIEvaluationPacket memory packet = L3Types.AIEvaluationPacket({
            conditionId: CONDITION,
            inputHash: inHash,
            met: true,
            confidenceBps: 9600,
            outputCommitment: outputCommitment,
            zkProof: hex"01",
            publicInputs: pub,
            modelVersion: modelVersion,
            evaluatedAt: ts,
            evidence: ev,
            reasoningURI: "sepolia-l3-trigger",
            hasMultiModelConsensus: false
        });

        (bool ok, L3Types.ContractState next) = engine.submitEvaluation(CONTRACT_ID, packet);
        require(ok && next == L3Types.ContractState.TRIGGERED, "L3 trigger failed");

        vm.stopBroadcast();

        console2.log("contractId", vm.toString(CONTRACT_ID));
        console2.log("fsmState", uint8(engine.fsmState(CONTRACT_ID)));
        console2.log("disputeDeadline", engine.disputeDeadline(CONTRACT_ID));
        console2.log("disputeWindowSeconds", engine.disputeWindowSeconds());
    }

    function _buildEvidence(uint256 signerKey, uint256 ts)
        internal
        returns (L3Types.OracleDataPoint[] memory ev)
    {
        ev = new L3Types.OracleDataPoint[](3);
        bytes32 h1 = keccak256("sepolia-dp1");
        bytes32 h2 = keccak256("sepolia-dp2");
        bytes32 h3 = keccak256("sepolia-dp3");
        ev[0] = L3Types.OracleDataPoint(s1, h1, _sign(signerKey, h1), ts, 8500);
        ev[1] = L3Types.OracleDataPoint(s2, h2, _sign(signerKey, h2), ts, 8800);
        ev[2] = L3Types.OracleDataPoint(s3, h3, _sign(signerKey, h3), ts, 9000);
    }

    function _sign(uint256 pk, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }
}
