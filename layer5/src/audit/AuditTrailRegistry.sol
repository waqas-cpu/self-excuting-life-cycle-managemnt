// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L5Types} from "@layer5/types/L5Types.sol";
import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

/// @title AuditTrailRegistry - on-chain settlement anchors (L5-GATE-502)
contract AuditTrailRegistry is AccessControl {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");

    mapping(bytes32 contractId => L5Types.TimelineAnchor) public anchors;

    event TimelineAnchored(bytes32 indexed contractId, bytes32 timelineDigest, bytes32 txHash, uint256 settledAt);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, admin);
    }

    function getAnchor(bytes32 contractId) external view returns (L5Types.TimelineAnchor memory) {
        return anchors[contractId];
    }

    function anchorSettlement(L5Types.TimelineAnchor calldata anchor) external onlyRole(ANCHOR_ROLE) {
        if (anchors[anchor.contractId].timelineDigest != bytes32(0)) {
            revert L5Errors.AuditTrail__AlreadyAnchored(anchor.contractId);
        }
        L5GatesLib.validateSettlementAnchor(anchor);
        anchors[anchor.contractId] = anchor;
        emit TimelineAnchored(anchor.contractId, anchor.timelineDigest, anchor.txHash, anchor.settledAt);
    }
}
