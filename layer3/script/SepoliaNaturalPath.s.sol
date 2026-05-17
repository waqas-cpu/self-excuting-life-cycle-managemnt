// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {ContractEngine} from "@layer3/ContractEngine.sol";
import {ConditionRegistry} from "@layer3/registry/ConditionRegistry.sol";
import {ExecutionAuthorizer} from "@layer3/execution/ExecutionAuthorizer.sol";

import {ExecutionEngine} from "@layer4/ExecutionEngine.sol";
import {L4Types} from "@layer4/types/L4Types.sol";

interface ISepoliaIdentityRegistry {
    function setVerified(address account, bool v) external;
}

/// @title SepoliaNaturalPath - L3 submitEvaluation -> dispute elapse -> L4 submitExecution -> SETTLED
/// @dev No governanceSetState(TRIGGERED). Set SEPOLIA_DISPUTE_WINDOW_SECONDS (e.g. 120) at deploy for testnet pacing.
contract SepoliaNaturalPath is Script {
    using stdJson for string;

    bytes32 internal constant CONTRACT_ID = keccak256("sepolia-natural-v1");
    bytes32 internal constant CONDITION = keccak256("sepolia-natural-condition");

    bytes32 internal s1 = keccak256("sepolia-oracle-1");
    bytes32 internal s2 = keccak256("sepolia-oracle-2");
    bytes32 internal s3 = keccak256("sepolia-oracle-3");

    bytes32 internal outputCommitment = bytes32(uint256(777));
    address internal beneficiary = address(0x0000000000000000000000000000000000000B0b);

    function l3() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        (
            ContractEngine engine,
            ConditionRegistry registry,
            bytes32 modelVersion
        ) = _loadL3();

        vm.startBroadcast(deployerKey);

        if (!engine.registeredOracles(s1)) {
            engine.registerOracleSource(s1, deployer, 7 days);
            engine.registerOracleSource(s2, deployer, 7 days);
            engine.registerOracleSource(s3, deployer, 7 days);
            console2.log("Registered 3 oracle sources");
        }

        if (registry.getConditionHash(CONTRACT_ID) == bytes32(0)) {
            registry.registerCondition(CONTRACT_ID, CONDITION, modelVersion);
        }

        L3Types.ContractState st = engine.fsmState(CONTRACT_ID);
        if (st != L3Types.ContractState.MONITORING) {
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
            reasoningURI: "sepolia-natural-l3",
            hasMultiModelConsensus: false
        });

        (bool ok, L3Types.ContractState next) = engine.submitEvaluation(CONTRACT_ID, packet);
        require(ok && next == L3Types.ContractState.TRIGGERED, "submitEvaluation failed");

        uint256 ddl = engine.disputeDeadline(CONTRACT_ID);

        vm.stopBroadcast();

        _writeNaturalState(inHash, ddl, modelVersion);

        console2.log("L3 natural TRIGGERED contractId", vm.toString(CONTRACT_ID));
        console2.log("inputHash", vm.toString(inHash));
        console2.log("disputeDeadline", ddl);
        console2.log("disputeWindowSeconds", engine.disputeWindowSeconds());
    }

    function l4Prepare() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        (
            ContractEngine engine,
            ExecutionAuthorizer authorizer,
            ExecutionEngine l4,
            ISepoliaIdentityRegistry identity
        ) = _loadL4();

        string memory statePath = _statePath();
        string memory json = vm.readFile(statePath);
        bytes32 inHash = json.readBytes32(".inputHash");
        uint256 ddl = engine.disputeDeadline(CONTRACT_ID);

        require(engine.fsmState(CONTRACT_ID) == L3Types.ContractState.TRIGGERED, "L3 not TRIGGERED");
        require(block.timestamp > ddl, "dispute window still open");

        L4Types.Obligation[] memory obligations = _obligations();
        bytes32 oblHash = keccak256(abi.encode(obligations));
        bytes memory zkProof = abi.encodePacked(keccak256(abi.encodePacked(CONTRACT_ID, "natural-l4-zk")));

        vm.startBroadcast(deployerKey);

        bytes32 relayerRole = authorizer.EXECUTION_RELAYER_ROLE();
        if (!authorizer.hasRole(relayerRole, address(l4))) {
            authorizer.grantRole(relayerRole, address(l4));
        }

        identity.setVerified(beneficiary, true);
        authorizer.setObligationHash(CONTRACT_ID, oblHash);

        L4Types.ExecutionRequest memory req = L4Types.ExecutionRequest({
            contractId: CONTRACT_ID,
            currentState: L3Types.ContractState.TRIGGERED,
            obligationHash: oblHash,
            oracleSnapshotHash: inHash,
            zkProof: zkProof,
            publicInputs: new uint256[](0),
            inputHash: inHash,
            outputCommitment: outputCommitment,
            disputeDeadline: ddl,
            activeChallenge: false,
            obligations: obligations
        });

        (bytes32 batchId, bytes32 execId) = l4.submitExecution(req);
        bytes32 txHash = keccak256(abi.encodePacked("sepolia-natural-safe-tx", block.timestamp));
        l4.recordSubmission(CONTRACT_ID, txHash, 0, 500_000, 30 gwei);

        uint256 executionBlock = block.number;

        vm.stopBroadcast();

        _appendL4State(statePath, txHash, executionBlock, batchId, execId, oblHash);

        console2.log("L4 prepare OK batchId", vm.toString(batchId));
        console2.log("executionBlock", executionBlock);
    }

    function l4Confirm() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        (ContractEngine engine,, ExecutionEngine l4,) = _loadL4();

        string memory statePath = _statePath();
        string memory json = vm.readFile(statePath);

        bytes32 txHash = json.readBytes32(".txHash");
        uint256 executionBlock = json.readUint(".executionBlock");
        bytes32 inHash = json.readBytes32(".inputHash");
        bytes memory zkProof = abi.encodePacked(keccak256(abi.encodePacked(CONTRACT_ID, "natural-l4-zk")));

        if (block.number < executionBlock + 12) {
            revert(string(abi.encodePacked("Need 12 blocks: current=", vm.toString(block.number))));
        }

        vm.startBroadcast(deployerKey);

        l4.confirmSettlement(
            CONTRACT_ID,
            txHash,
            executionBlock,
            12,
            100_000,
            0,
            zkProof,
            inHash,
            outputCommitment,
            abi.encode("sepolia-natural-regulatory-report")
        );

        vm.stopBroadcast();

        console2.log("L4 confirm OK fsmState", uint8(engine.fsmState(CONTRACT_ID)));
        require(engine.fsmState(CONTRACT_ID) == L3Types.ContractState.SETTLED, "not SETTLED");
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

    function _loadL3()
        internal
        view
        returns (ContractEngine engine, ConditionRegistry registry, bytes32 modelVersion)
    {
        string memory path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        string memory json = vm.readFile(path);
        engine = ContractEngine(json.readAddress(".contractEngine"));
        registry = ConditionRegistry(json.readAddress(".conditionRegistry"));
        modelVersion = json.readBytes32(".modelVersion");
    }

    function _loadL4()
        internal
        view
        returns (
            ContractEngine engine,
            ExecutionAuthorizer authorizer,
            ExecutionEngine l4,
            ISepoliaIdentityRegistry identity
        )
    {
        string memory path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        string memory json = vm.readFile(path);
        engine = ContractEngine(json.readAddress(".contractEngine"));
        authorizer = ExecutionAuthorizer(json.readAddress(".executionAuthorizer"));
        l4 = ExecutionEngine(json.readAddress(".executionEngine"));
        identity = ISepoliaIdentityRegistry(json.readAddress(".identityRegistry"));
    }

    function _obligations() internal view returns (L4Types.Obligation[] memory obs) {
        obs = new L4Types.Obligation[](1);
        obs[0] = L4Types.Obligation({
            token: address(0),
            partitionId: bytes32(uint256(1)),
            to: beneficiary,
            value: 0,
            data: "",
            obligationType: 1
        });
    }

    function _statePath() internal view returns (string memory) {
        return string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia-natural-state.json");
    }

    function _writeNaturalState(bytes32 inHash, uint256 ddl, bytes32 modelVersion) private {
        string memory path = _statePath();
        string memory json = string.concat(
            "{\n",
            '  "contractId": "',
            vm.toString(CONTRACT_ID),
            '",\n',
            '  "inputHash": "',
            vm.toString(inHash),
            '",\n',
            '  "outputCommitment": "',
            vm.toString(outputCommitment),
            '",\n',
            '  "disputeDeadline": ',
            vm.toString(ddl),
            ",\n",
            '  "modelVersion": "',
            vm.toString(modelVersion),
            '"\n',
            "}\n"
        );
        vm.writeFile(path, json);
    }

    function _appendL4State(
        string memory path,
        bytes32 txHash,
        uint256 executionBlock,
        bytes32 batchId,
        bytes32 execId,
        bytes32 oblHash
    ) private {
        string memory json = vm.readFile(path);
        bytes32 inHash = json.readBytes32(".inputHash");
        uint256 ddl = json.readUint(".disputeDeadline");
        bytes32 modelVersion = json.readBytes32(".modelVersion");

        string memory out = string.concat(
            "{\n",
            '  "contractId": "',
            vm.toString(CONTRACT_ID),
            '",\n',
            '  "inputHash": "',
            vm.toString(inHash),
            '",\n',
            '  "outputCommitment": "',
            vm.toString(outputCommitment),
            '",\n',
            '  "disputeDeadline": ',
            vm.toString(ddl),
            ",\n",
            '  "modelVersion": "',
            vm.toString(modelVersion),
            '",\n',
            '  "txHash": "',
            vm.toString(txHash),
            '",\n',
            '  "executionBlock": ',
            vm.toString(executionBlock),
            ",\n",
            '  "batchId": "',
            vm.toString(batchId),
            '",\n',
            '  "execId": "',
            vm.toString(execId),
            '",\n',
            '  "obligationHash": "',
            vm.toString(oblHash),
            '"\n',
            "}\n"
        );
        vm.writeFile(path, out);
    }
}
