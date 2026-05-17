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

/// @title SepoliaE2E - prepare + confirm settlement against deployed addresses in sepolia.json
contract SepoliaE2E is Script {
    using stdJson for string;
    bytes32 internal constant CONTRACT_ID = keccak256("sepolia-e2e-v1");
    bytes32 internal constant ORACLE_HASH = keccak256("sepolia-oracle-snapshot");
    bytes32 internal constant INPUT_HASH = ORACLE_HASH;
    bytes32 internal constant OUTPUT_COMMITMENT = bytes32(uint256(1)); // met = true (gate 4.1.4)

    address internal beneficiary = address(0x0000000000000000000000000000000000000B0b);

    function prepare() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        (
            ContractEngine engine,
            ExecutionAuthorizer authorizer,
            ExecutionEngine l4,
            ISepoliaIdentityRegistry identity
        ) = _loadContracts();

        L4Types.Obligation[] memory obligations = _obligations();
        bytes32 oblHash = keccak256(abi.encode(obligations));

        vm.startBroadcast(deployerKey);

        bytes32 relayerRole = authorizer.EXECUTION_RELAYER_ROLE();
        if (!authorizer.hasRole(relayerRole, address(l4))) {
            authorizer.grantRole(relayerRole, address(l4));
            console2.log("Granted EXECUTION_RELAYER_ROLE to ExecutionEngine");
        }

        identity.setVerified(beneficiary, true);
        authorizer.setObligationHash(CONTRACT_ID, oblHash);
        engine.governanceSetState(CONTRACT_ID, L3Types.ContractState.TRIGGERED);

        L4Types.ExecutionRequest memory req = L4Types.ExecutionRequest({
            contractId: CONTRACT_ID,
            currentState: L3Types.ContractState.TRIGGERED,
            obligationHash: oblHash,
            oracleSnapshotHash: ORACLE_HASH,
            zkProof: hex"0102",
            publicInputs: new uint256[](0),
            inputHash: INPUT_HASH,
            outputCommitment: OUTPUT_COMMITMENT,
            disputeDeadline: block.timestamp - 1,
            activeChallenge: false,
            obligations: obligations
        });

        (bytes32 batchId, bytes32 execId) = l4.submitExecution(req);
        bytes32 txHash = keccak256(abi.encodePacked("sepolia-e2e-safe-tx", block.timestamp));
        l4.recordSubmission(CONTRACT_ID, txHash, 0, 500_000, 30 gwei);

        uint256 executionBlock = block.number;

        vm.stopBroadcast();

        string memory statePath = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia-e2e-state.json");
        _writeState(statePath, txHash, executionBlock, batchId, execId, oblHash);

        console2.log("prepare OK contractId", vm.toString(CONTRACT_ID));
        console2.log("batchId", vm.toString(batchId));
        console2.log("executionBlock", executionBlock);
        console2.log("fsmState", uint8(engine.fsmState(CONTRACT_ID)));
        console2.log("state file", statePath);
    }

    function confirm() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        (ContractEngine engine, , ExecutionEngine l4, ) = _loadContracts();

        string memory statePath = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia-e2e-state.json");
        string memory json = vm.readFile(statePath);

        bytes32 txHash = json.readBytes32(".txHash");
        uint256 executionBlock = json.readUint(".executionBlock");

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
            hex"0102",
            INPUT_HASH,
            OUTPUT_COMMITMENT,
            abi.encode("sepolia-e2e-regulatory-report")
        );

        vm.stopBroadcast();

        console2.log("confirm OK fsmState", uint8(engine.fsmState(CONTRACT_ID)));
        require(engine.fsmState(CONTRACT_ID) == L3Types.ContractState.SETTLED, "not SETTLED");
    }

    function _loadContracts()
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

    function _writeState(
        string memory path,
        bytes32 txHash,
        uint256 executionBlock,
        bytes32 batchId,
        bytes32 execId,
        bytes32 oblHash
    ) private {
        string memory json = string.concat(
            "{\n",
            '  "contractId": "',
            vm.toString(CONTRACT_ID),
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
        vm.writeFile(path, json);
    }
}
