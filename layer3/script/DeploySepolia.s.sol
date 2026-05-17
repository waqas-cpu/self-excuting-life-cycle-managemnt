// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Script, console2} from "forge-std/Script.sol";

import {ContractEngine} from "@layer3/ContractEngine.sol";
import {ConditionRegistry} from "@layer3/registry/ConditionRegistry.sol";
import {ZKVerifierRouter} from "@layer3/zk/ZKVerifierRouter.sol";
import {MockZKVerifier} from "@layer3/test/MockZKVerifier.sol";
import {ExecutionAuthorizer} from "@layer3/execution/ExecutionAuthorizer.sol";
import {LifecycleBridge} from "@layer3/execution/LifecycleBridge.sol";

import {ExecutionEngine} from "@layer4/ExecutionEngine.sol";
import {L4ZKVerifierAdapter} from "@layer4/zk/L4ZKVerifierAdapter.sol";
import {ZKProofArchive} from "@layer4/audit/ZKProofArchive.sol";
import {RegulatoryReporter} from "@layer4/audit/RegulatoryReporter.sol";
import {ComplianceCheckerAdapter} from "@layer4/compliance/ComplianceCheckerAdapter.sol";
import {SafeExecutionModule} from "@layer4/modules/SafeExecutionModule.sol";
import {MockSafe} from "@layer4/test/MockSafe.sol";
import {
    MockIdentityRegistry,
    MockSanctionsOracle,
    MockWhitelistRegistry
} from "@layer4/test/MockComplianceAdapters.sol";

/// @title DeploySepolia - L3 + L4 stack for Ethereum Sepolia (chainId 11155111)
/// @dev Uses testnet mocks for ZK verifier, compliance, and Safe unless env overrides are set.
contract DeploySepolia is Script {

    uint256 internal constant SEPOLIA_CHAIN_ID = 11_155_111;

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        address executor = vm.envOr("EXECUTOR_ADDRESS", deployer);
        bytes32 modelVersion = keccak256(bytes(vm.envOr("L2_MODEL_VERSION", string("model-v1"))));

        vm.chainId(SEPOLIA_CHAIN_ID);
        require(block.chainid == SEPOLIA_CHAIN_ID, "DeploySepolia: wrong chain");

        vm.startBroadcast(deployerKey);

        ConditionRegistry registry = new ConditionRegistry(deployer);
        ZKVerifierRouter zkRouter = new ZKVerifierRouter(deployer);
        MockZKVerifier mockVerifier = new MockZKVerifier(1, true);
        zkRouter.setVerifier(modelVersion, address(mockVerifier));

        ContractEngine engine = new ContractEngine(deployer, address(registry), deployer, address(zkRouter));
        uint256 disputeWindow = vm.envOr("SEPOLIA_DISPUTE_WINDOW_SECONDS", uint256(24 hours));
        engine.setDisputeWindowSeconds(disputeWindow);
        ExecutionAuthorizer authorizer = new ExecutionAuthorizer(deployer, address(engine));
        LifecycleBridge lifecycle = new LifecycleBridge(deployer, address(engine), address(authorizer));

        MockIdentityRegistry identity = new MockIdentityRegistry();
        MockSanctionsOracle sanctions = new MockSanctionsOracle();
        MockWhitelistRegistry whitelist = new MockWhitelistRegistry();
        ComplianceCheckerAdapter compliance =
            new ComplianceCheckerAdapter(address(identity), address(sanctions), address(whitelist));

        L4ZKVerifierAdapter zkAdapter = new L4ZKVerifierAdapter(address(zkRouter), modelVersion);
        ZKProofArchive archive = new ZKProofArchive(deployer);
        RegulatoryReporter reporter = new RegulatoryReporter(deployer);

        ExecutionEngine l4 = new ExecutionEngine(
            deployer,
            address(zkAdapter),
            address(lifecycle),
            address(compliance),
            address(authorizer),
            address(archive),
            address(reporter)
        );

        archive.grantRole(archive.ARCHIVER_ROLE(), address(l4));
        reporter.grantRole(reporter.REPORTER_ROLE(), address(l4));

        lifecycle.grantL4Caller(address(l4));
        engine.grantRole(engine.L4_EXECUTOR_ROLE(), address(lifecycle));

        l4.grantRole(l4.EXECUTOR_ROLE(), executor);
        l4.setRelayer(executor, true);
        authorizer.grantRole(authorizer.EXECUTION_RELAYER_ROLE(), executor);
        authorizer.grantRole(authorizer.EXECUTION_RELAYER_ROLE(), address(l4));

        address safeAddr = vm.envOr("SAFE_ADDRESS", address(0));
        if (safeAddr == address(0)) {
            MockSafe mockSafe = new MockSafe();
            mockSafe.setThreshold(1);
            mockSafe.setOwner(executor, true);
            safeAddr = address(mockSafe);
        }

        SafeExecutionModule safeModule =
            new SafeExecutionModule(deployer, safeAddr, address(zkAdapter), address(lifecycle));
        safeModule.grantRole(safeModule.EXECUTOR_ROLE(), executor);

        vm.stopBroadcast();

        string memory path = string.concat(vm.projectRoot(), "/../layer4/deployments/sepolia.json");
        _writeDeployments(
            path,
            deployer,
            executor,
            modelVersion,
            registry,
            zkRouter,
            mockVerifier,
            engine,
            authorizer,
            lifecycle,
            compliance,
            identity,
            zkAdapter,
            archive,
            reporter,
            l4,
            safeAddr,
            safeModule
        );

        console2.log("Sepolia deployment written to", path);
        console2.log("ExecutionEngine", address(l4));
        console2.log("LifecycleBridge", address(lifecycle));
        console2.log("Safe", safeAddr);
    }

    function _writeDeployments(
        string memory path,
        address deployer,
        address executor,
        bytes32 modelVersion,
        ConditionRegistry registry,
        ZKVerifierRouter zkRouter,
        MockZKVerifier mockVerifier,
        ContractEngine engine,
        ExecutionAuthorizer authorizer,
        LifecycleBridge lifecycle,
        ComplianceCheckerAdapter compliance,
        MockIdentityRegistry identity,
        L4ZKVerifierAdapter zkAdapter,
        ZKProofArchive archive,
        RegulatoryReporter reporter,
        ExecutionEngine l4,
        address safe,
        SafeExecutionModule safeModule
    ) private {
        string memory json = string.concat(
            "{\n",
            '  "chainId": ',
            vm.toString(SEPOLIA_CHAIN_ID),
            ",\n",
            '  "network": "sepolia",\n',
            '  "deployedAt": ',
            vm.toString(block.timestamp),
            ",\n",
            '  "deployer": "',
            _addr(deployer),
            '",\n',
            '  "executor": "',
            _addr(executor),
            '",\n',
            '  "modelVersion": "',
            vm.toString(modelVersion),
            '",\n',
            '  "conditionRegistry": "',
            _addr(address(registry)),
            '",\n',
            '  "zkVerifierRouter": "',
            _addr(address(zkRouter)),
            '",\n',
            '  "mockZkVerifier": "',
            _addr(address(mockVerifier)),
            '",\n',
            '  "contractEngine": "',
            _addr(address(engine)),
            '",\n',
            '  "executionAuthorizer": "',
            _addr(address(authorizer)),
            '",\n',
            '  "lifecycleBridge": "',
            _addr(address(lifecycle)),
            '",\n',
            '  "complianceChecker": "',
            _addr(address(compliance)),
            '",\n',
            '  "identityRegistry": "',
            _addr(address(identity)),
            '",\n',
            '  "l4ZkVerifierAdapter": "',
            _addr(address(zkAdapter)),
            '",\n',
            '  "zkProofArchive": "',
            _addr(address(archive)),
            '",\n',
            '  "regulatoryReporter": "',
            _addr(address(reporter)),
            '",\n',
            '  "executionEngine": "',
            _addr(address(l4)),
            '",\n',
            '  "safe": "',
            _addr(safe),
            '",\n',
            '  "safeExecutionModule": "',
            _addr(address(safeModule)),
            '",\n',
            '  "confirmationsRequired": 12\n',
            "}\n"
        );
        vm.writeFile(path, json);
    }

    function _addr(address a) private view returns (string memory) {
        return vm.toString(a);
    }
}
