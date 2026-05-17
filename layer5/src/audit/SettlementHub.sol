// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L3Types} from "@layer3/types/L3Types.sol";
import {L5Types} from "@layer5/types/L5Types.sol";
import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";
import {ImmutableEventLog} from "@layer5/audit/ImmutableEventLog.sol";
import {EventSourcing} from "@layer5/audit/EventSourcing.sol";
import {AuditTrailRegistry} from "@layer5/audit/AuditTrailRegistry.sol";
import {ZKProofAnchor} from "@layer5/zk/ZKProofAnchor.sol";
import {RegulatoryRegistry} from "@layer5/regulatory/RegulatoryRegistry.sol";
import {DisputeResolution} from "@layer5/dispute/DisputeResolution.sol";

/// @title SettlementHub - L4 to L5 handoff orchestrator (integration section 4.1)
contract SettlementHub is AccessControl {
    bytes32 public constant COORDINATOR_ROLE = keccak256("COORDINATOR_ROLE");

    ImmutableEventLog public immutable eventLog;
    EventSourcing public immutable eventSourcing;
    AuditTrailRegistry public immutable settlementRegistry;
    ZKProofAnchor public immutable zkAnchor;
    RegulatoryRegistry public immutable regulatoryRegistry;
    DisputeResolution public immutable disputeResolution;

    constructor(
        address admin,
        ImmutableEventLog eventLog_,
        EventSourcing eventSourcing_,
        AuditTrailRegistry settlementRegistry_,
        ZKProofAnchor zkAnchor_,
        RegulatoryRegistry regulatoryRegistry_,
        DisputeResolution disputeResolution_
    ) {
        eventLog = eventLog_;
        eventSourcing = eventSourcing_;
        settlementRegistry = settlementRegistry_;
        zkAnchor = zkAnchor_;
        regulatoryRegistry = regulatoryRegistry_;
        disputeResolution = disputeResolution_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COORDINATOR_ROLE, admin);
    }

    function finalizeSettlement(
        L3Types.ContractState fromState,
        L5Types.TimelineAnchor memory anchor,
        uint256 evalIndex,
        bytes calldata zkProof,
        bytes32 reportContentHash,
        bytes32 jurisdictionHash,
        bytes32 templateCidHash
    ) external onlyRole(COORDINATOR_ROLE) returns (bytes32 proofId, bytes32 reportId) {
        if (eventLog.transitionCount(anchor.contractId) > 0) {
            revert L5Errors.Handoff__AlreadyFinalized(anchor.contractId);
        }

        L5GatesLib.validateL4Handoff(anchor, L5Types.MIN_CONFIRMATIONS);
        L5GatesLib.validateProofCorrelation(anchor.contractId, anchor.txHash, zkProof, anchor.proofId);
        L5GatesLib.validateProofSize(zkProof);

        proofId = _anchorZkProof(anchor, evalIndex, zkProof);
        reportId = _registerReport(anchor, proofId, reportContentHash, jurisdictionHash, templateCidHash);
        _recordTrail(anchor);
        eventLog.emitTransition(
            anchor.contractId,
            fromState,
            L3Types.ContractState.SETTLED,
            anchor.timelineDigest,
            anchor.proofId,
            msg.sender
        );
    }

    function _anchorZkProof(L5Types.TimelineAnchor memory anchor, uint256 evalIndex, bytes calldata zkProof)
        private
        returns (bytes32 proofId)
    {
        proofId = zkAnchor.anchorProof(
            anchor.contractId, evalIndex, zkProof, anchor.inputHash, anchor.outputCommitment
        );
        zkAnchor.bindSettlementTx(proofId, anchor.txHash);
    }

    function _recordTrail(L5Types.TimelineAnchor memory anchor) private {
        settlementRegistry.anchorSettlement(anchor);
        eventSourcing.record(anchor.contractId, anchor.timelineDigest);
    }

    function _registerReport(
        L5Types.TimelineAnchor memory anchor,
        bytes32 proofId,
        bytes32 reportContentHash,
        bytes32 jurisdictionHash,
        bytes32 templateCidHash
    ) private returns (bytes32 reportId) {
        reportId = keccak256(abi.encode(anchor.contractId, reportContentHash, block.timestamp));
        bytes32[] memory proofRefs = new bytes32[](1);
        proofRefs[0] = proofId;
        regulatoryRegistry.registerReport(
            reportId,
            anchor.contractId,
            reportContentHash,
            anchor.timelineDigest,
            proofRefs,
            keccak256("MLR_2017_SAR"),
            block.timestamp > 1 days ? block.timestamp - 1 days : 0,
            block.timestamp,
            jurisdictionHash,
            templateCidHash
        );
    }
}
