// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {ContractEngine} from "@layer3/ContractEngine.sol";
import {ExecutionAuthorizer} from "@layer3/execution/ExecutionAuthorizer.sol";

import {ExecutionEngine} from "@layer4/ExecutionEngine.sol";
import {L4Types} from "@layer4/types/L4Types.sol";

interface ISepoliaIdentityRegistry {
    function setVerified(address account, bool v) external;
}

interface IExecutionEngineGroqView {
    function executionStatus(bytes32 contractId) external view returns (uint8);
    function usedProofs(bytes32 proofKey) external view returns (bool);
    function executionLog(bytes32 contractId) external view returns (bytes32);
}

/// @title SepoliaGroqL4Path - L4 prepare/confirm for sepolia-l2-groq-v1 (after L2+Groq L3 TRIGGERED)
contract SepoliaGroqL4Path is Script {
    using stdJson for string;

    bytes32 internal constant CONTRACT_ID = keccak256("sepolia-l2-groq-v1");
    address internal beneficiary = address(0x0000000000000000000000000000000000000B0b);

    function l4Prepare() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        (ContractEngine engine, ExecutionAuthorizer authorizer, ExecutionEngine l4, ISepoliaIdentityRegistry identity) =
            _loadL4();
        IExecutionEngineGroqView l4View = IExecutionEngineGroqView(address(l4));

        string memory statePath = _statePath();
        string memory json = vm.readFile(statePath);
        bytes32 contractId = json.readBytes32(".contractId");
        require(contractId == CONTRACT_ID, "contractId mismatch");

        bytes32 inHash = json.readBytes32(".inputHash");
        bytes32 outputCommitment = json.readBytes32(".outputCommitment");
        uint256 ddl = engine.disputeDeadline(CONTRACT_ID);

        L4Types.Obligation[] memory obligations = _obligations();
        bytes32 oblHash = keccak256(abi.encode(obligations));

        L4Types.ExecutionStatus execStatus = L4Types.ExecutionStatus(l4View.executionStatus(CONTRACT_ID));
        if (execStatus == L4Types.ExecutionStatus.SETTLEMENT_PENDING) {
            console2.log("L4 submitExecution already done (SETTLEMENT_PENDING)  syncing state, skipping submit");
            _syncPrepareFromPending(statePath, json, l4View, oblHash);
            return;
        }

        require(engine.fsmState(CONTRACT_ID) == L3Types.ContractState.TRIGGERED, "L3 not TRIGGERED");
        require(block.timestamp > ddl, "dispute window still open");

        (bytes memory zkProof, bytes32 zkSalt) = _resolveZkProof(l4View);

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
        bytes32 txHash = keccak256(abi.encodePacked("sepolia-groq-safe-tx", block.timestamp));
        l4.recordSubmission(CONTRACT_ID, txHash, 0, 500_000, 30 gwei);

        uint256 executionBlock = block.number;

        vm.stopBroadcast();

        _appendL4Fields(statePath, txHash, executionBlock, batchId, execId, oblHash, zkSalt);

        console2.log("L4 prepare OK batchId", vm.toString(batchId));
        console2.log("executionBlock", executionBlock);
    }

    function l4Confirm() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        (ContractEngine engine,, ExecutionEngine l4,) = _loadL4();

        string memory statePath = _statePath();
        string memory json = vm.readFile(statePath);

        bytes32 contractId = json.readBytes32(".contractId");
        require(contractId == CONTRACT_ID, "contractId mismatch");

        bytes32 txHash = json.readBytes32(".txHash");
        uint256 executionBlock = json.readUint(".executionBlock");
        bytes32 inHash = json.readBytes32(".inputHash");
        bytes32 outputCommitment = json.readBytes32(".outputCommitment");
        bytes memory zkProof = _zkProofFromState(json);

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
            abi.encode("sepolia-groq-regulatory-report")
        );

        vm.stopBroadcast();

        console2.log("L4 confirm OK fsmState", uint8(engine.fsmState(CONTRACT_ID)));
        require(engine.fsmState(CONTRACT_ID) == L3Types.ContractState.SETTLED, "not SETTLED");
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

    function _statePath() internal returns (string memory) {
        string memory rel = vm.envOr("SEPOLIA_GROQ_STATE_FILE", string("sepolia-l2-groq-state.json"));
        return string.concat(vm.projectRoot(), "/../layer4/deployments/", rel);
    }

    function _staticGroqZkProof() internal pure returns (bytes memory) {
        return abi.encodePacked(keccak256(abi.encodePacked(CONTRACT_ID, "sepolia-groq-l4-zk")));
    }

    function _saltedGroqZkProof(bytes32 salt) internal pure returns (bytes memory) {
        return abi.encodePacked(keccak256(abi.encodePacked(CONTRACT_ID, "sepolia-groq-l4-zk", salt)));
    }

    function _resolveZkProof(IExecutionEngineGroqView l4)
        internal
        returns (bytes memory zkProof, bytes32 zkSalt)
    {
        zkProof = _staticGroqZkProof();
        zkSalt = bytes32(0);
        if (!l4.usedProofs(keccak256(zkProof))) {
            return (zkProof, zkSalt);
        }

        console2.log("Static groq zk proof already used on L4 engine  using run-scoped proof");
        zkSalt = bytes32(block.timestamp);
        try vm.envBytes32("SEPOLIA_GROQ_ZK_SALT") returns (bytes32 envSalt) {
            if (envSalt != bytes32(0)) zkSalt = envSalt;
        } catch {}
        zkProof = _saltedGroqZkProof(zkSalt);
    }

    function _zkProofFromState(string memory json) internal view returns (bytes memory) {
        uint256 raw = _tryReadUint(json, ".zkProofSalt");
        if (raw != 0) return _saltedGroqZkProof(bytes32(raw));
        return _staticGroqZkProof();
    }

    function _tryReadUint(string memory json, string memory key) private view returns (uint256) {
        try this._readJsonUint(json, key) returns (uint256 v) {
            return v;
        } catch {
            return 0;
        }
    }

    function _readJsonUint(string memory json, string memory key) external view returns (uint256) {
        return json.readUint(key);
    }

    function _syncPrepareFromPending(
        string memory statePath,
        string memory json,
        IExecutionEngineGroqView l4,
        bytes32 oblHash
    ) private {
        bytes32 txHash = l4.executionLog(CONTRACT_ID);
        if (txHash == bytes32(0)) {
            txHash = keccak256(abi.encodePacked("sepolia-groq-safe-tx", CONTRACT_ID));
        }

        uint256 executionBlock = _tryReadUint(json, ".executionBlock");
        if (executionBlock == 0) {
            try vm.envUint("SEPOLIA_GROQ_EXECUTION_BLOCK") returns (uint256 envBlock) {
                executionBlock = envBlock;
            } catch {
                executionBlock = block.number > 13 ? block.number - 13 : block.number;
            }
            console2.log("executionBlock inferred", executionBlock);
        }

        bytes32 zkSalt = bytes32(_tryReadUint(json, ".zkProofSalt"));

        _appendL4Fields(statePath, txHash, executionBlock, bytes32(0), bytes32(0), oblHash, zkSalt);
    }

    function _appendL4Fields(
        string memory path,
        bytes32 txHash,
        uint256 executionBlock,
        bytes32 batchId,
        bytes32 execId,
        bytes32 oblHash,
        bytes32 zkSalt
    ) private {
        string memory json = vm.readFile(path);
        string memory key = "groqstate";
        string memory out = vm.serializeBytes32(key, "contractId", json.readBytes32(".contractId"));
        out = vm.serializeBytes32(key, "conditionId", json.readBytes32(".conditionId"));
        out = vm.serializeBytes32(key, "inputHash", json.readBytes32(".inputHash"));
        out = vm.serializeBytes32(key, "outputCommitment", json.readBytes32(".outputCommitment"));
        out = vm.serializeUint(key, "confidenceBps", json.readUint(".confidenceBps"));
        out = vm.serializeBool(key, "met", true);
        out = vm.serializeBytes32(key, "modelVersion", json.readBytes32(".modelVersion"));
        out = vm.serializeUint(key, "disputeDeadline", json.readUint(".disputeDeadline"));
        out = vm.serializeUint(key, "fsmState", json.readUint(".fsmState"));
        out = vm.serializeBytes32(key, "submitTxHash", json.readBytes32(".submitTxHash"));
        out = vm.serializeBytes32(key, "txHash", txHash);
        out = vm.serializeUint(key, "executionBlock", executionBlock);
        out = vm.serializeBytes32(key, "batchId", batchId);
        out = vm.serializeBytes32(key, "execId", execId);
        out = vm.serializeBytes32(key, "obligationHash", oblHash);
        out = vm.serializeUint(key, "zkProofSalt", uint256(zkSalt));
        vm.writeJson(out, path);
    }
}
