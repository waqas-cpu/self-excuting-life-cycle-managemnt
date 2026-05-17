// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {Test} from "forge-std/Test.sol";

import {L3Types} from "../src/types/L3Types.sol";
import {L3FsmLib} from "../src/libraries/L3FsmLib.sol";
import {L3Errors} from "../src/libraries/L3Errors.sol";
import {ContractEngine} from "../src/ContractEngine.sol";
import {ConditionRegistry} from "../src/registry/ConditionRegistry.sol";
import {MockZKVerifier} from "../src/test/MockZKVerifier.sol";
import {ZKVerifierRouter} from "../src/zk/ZKVerifierRouter.sol";

contract L3FsmLibTest is Test {
    function test_validMonitoringToTriggered() public view {
        assertTrue(L3FsmLib.isValidTransition(L3Types.ContractState.MONITORING, L3Types.ContractState.TRIGGERED));
    }

    function test_invalidMonitoringToSettled() public view {
        assertFalse(L3FsmLib.isValidTransition(L3Types.ContractState.MONITORING, L3Types.ContractState.SETTLED));
    }

    function test_executionRollbackTransition() public view {
        assertTrue(
            L3FsmLib.isExecutionSpecialTransition(
                L3Types.ContractState.EXECUTING, L3Types.ContractState.MONITORING
            )
        );
    }

    function test_terminalStatesHaveNoOutbound() public view {
        assertFalse(L3FsmLib.isValidTransition(L3Types.ContractState.SETTLED, L3Types.ContractState.MONITORING));
        assertFalse(L3FsmLib.isValidTransition(L3Types.ContractState.EXPIRED, L3Types.ContractState.DRAFT));
    }
}

contract ContractEngineTest is Test {
    uint256 internal constant ORACLE_PK = uint256(keccak256("layer3-oracle-test-key"));

    ConditionRegistry internal registry;
    ZKVerifierRouter internal zkRouter;
    ContractEngine internal engine;
    MockZKVerifier internal verifier;

    address internal admin = address(0xA11CE);
    address internal aiExec = address(0xA1E);

    bytes32 internal constant CID = bytes32(uint256(1));
    bytes32 internal constant COND = keccak256("condition-text");
    bytes32 internal constant MODEL = keccak256("llama-3.3-70b");

    bytes32 internal s1 = keccak256("src-1");
    bytes32 internal s2 = keccak256("src-2");
    bytes32 internal s3 = keccak256("src-3");

    function setUp() public {
        vm.startPrank(admin);
        registry = new ConditionRegistry(admin);
        zkRouter = new ZKVerifierRouter(admin);
        verifier = new MockZKVerifier(1, true);
        zkRouter.setVerifier(MODEL, address(verifier));
        engine = new ContractEngine(admin, address(registry), aiExec, address(zkRouter));
        address oracleAddr = vm.addr(ORACLE_PK);
        uint256 maxAge = 7 days;
        engine.registerOracleSource(s1, oracleAddr, maxAge);
        engine.registerOracleSource(s2, oracleAddr, maxAge);
        engine.registerOracleSource(s3, oracleAddr, maxAge);
        registry.registerCondition(CID, COND, MODEL);
        engine.governanceSetState(CID, L3Types.ContractState.MONITORING);
        vm.stopPrank();
    }

    function _sign(bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ORACLE_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _buildEvidence(uint256 ts) internal view returns (L3Types.OracleDataPoint[] memory ev) {
        ev = new L3Types.OracleDataPoint[](3);
        bytes32 h1 = keccak256("dp1");
        bytes32 h2 = keccak256("dp2");
        bytes32 h3 = keccak256("dp3");
        ev[0] = L3Types.OracleDataPoint(s1, h1, _sign(h1), ts, 8500);
        ev[1] = L3Types.OracleDataPoint(s2, h2, _sign(h2), ts, 8800);
        ev[2] = L3Types.OracleDataPoint(s3, h3, _sign(h3), ts, 9000);
    }

    function _packet(L3Types.OracleDataPoint[] memory ev, bool met, uint256 confBps, uint256 evaluatedAt)
        internal
        pure
        returns (L3Types.AIEvaluationPacket memory p)
    {
        bytes32 outC = bytes32(uint256(777));
        uint256[] memory pub = new uint256[](1);
        pub[0] = uint256(outC);
        p = L3Types.AIEvaluationPacket({
            conditionId: COND,
            inputHash: keccak256(abi.encode(ev, MODEL)),
            met: met,
            confidenceBps: confBps,
            outputCommitment: outC,
            zkProof: hex"01",
            publicInputs: pub,
            modelVersion: MODEL,
            evaluatedAt: evaluatedAt,
            evidence: ev,
            reasoningURI: "ipfs://bafy",
            hasMultiModelConsensus: false
        });
    }

    function test_submitEvaluation_met_movesToTriggered() public {
        uint256 ts = block.timestamp;
        L3Types.OracleDataPoint[] memory ev = _buildEvidence(ts);
        L3Types.AIEvaluationPacket memory packet = _packet(ev, true, 9600, ts);

        vm.prank(aiExec);
        (bool ok, L3Types.ContractState next) = engine.submitEvaluation(CID, packet);
        assertTrue(ok);
        assertEq(uint8(next), uint8(L3Types.ContractState.TRIGGERED));
        assertEq(uint8(engine.fsmState(CID)), uint8(L3Types.ContractState.TRIGGERED));
    }

    function test_revert_emptyZkProof() public {
        uint256 ts = block.timestamp;
        L3Types.OracleDataPoint[] memory ev = _buildEvidence(ts);
        L3Types.AIEvaluationPacket memory packet = _packet(ev, true, 9600, ts);
        packet.zkProof = "";

        vm.prank(aiExec);
        vm.expectRevert(abi.encodeWithSelector(L3Errors.L3_ZKProofEmpty.selector, CID));
        engine.submitEvaluation(CID, packet);
    }

    function test_revert_wrongState() public {
        vm.prank(admin);
        engine.governanceSetState(CID, L3Types.ContractState.DRAFT);

        uint256 ts = block.timestamp;
        L3Types.OracleDataPoint[] memory ev = _buildEvidence(ts);
        L3Types.AIEvaluationPacket memory packet = _packet(ev, true, 9600, ts);

        vm.prank(aiExec);
        vm.expectRevert(
            abi.encodeWithSelector(L3Errors.L3_InvalidStateForAIInput.selector, CID, uint8(L3Types.ContractState.DRAFT))
        );
        engine.submitEvaluation(CID, packet);
    }

    function test_verifyBatch_matchesGate201() public {
        uint256 ts = block.timestamp;
        L3Types.OracleDataPoint[] memory ev = _buildEvidence(ts);
        L3Types.AIEvaluationPacket memory packet = _packet(ev, true, 9600, ts);
        bytes32[] memory ids = new bytes32[](1);
        ids[0] = CID;
        L3Types.AIEvaluationPacket[] memory pkts = new L3Types.AIEvaluationPacket[](1);
        pkts[0] = packet;
        bool[] memory v = engine.verifyBatch(ids, pkts);
        assertTrue(v[0]);
    }
}
