// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {IDisputeResolution} from "@layer5/interfaces/IDisputeResolution.sol";
import {L5LifecycleEvents} from "@layer5/events/L5LifecycleEvents.sol";
import {L5Errors} from "@layer5/libraries/L5Errors.sol";

/// @title DisputeResolution - GATE-L5-004 append-only dispute archive with 2-of-3 panel
contract DisputeResolution is IDisputeResolution, L5LifecycleEvents, AccessControl, ReentrancyGuard {
    bytes32 public constant ARBITRATOR_ROLE = keccak256("ARBITRATOR_ROLE");
    bytes32 public constant DISPUTE_ADMIN_ROLE = keccak256("DISPUTE_ADMIN_ROLE");

    uint256 public constant RESOLUTION_WINDOW = 7 days;
    uint256 public constant MIN_BOND = 0.001 ether;
    uint256 public constant BOND_BURN_BPS = 50; // 0.5% per GATE-L5-004 P.4.6

    address public constant BURN_SINK = address(0x000000000000000000000000000000000000dEaD);

    mapping(bytes32 disputeId => Dispute) internal _disputes;
    mapping(bytes32 disputeId => address[3]) internal _panel;
    mapping(bytes32 disputeId => mapping(address => bool)) internal _voted;
    mapping(bytes32 disputeId => mapping(address => bool)) internal _voteUpheld;
    mapping(address => uint256) public pendingWithdrawals;

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(DISPUTE_ADMIN_ROLE, admin);
    }

    function raiseDispute(bytes32 contractId, bytes32 reasonHash, bytes32 evidenceBundleHash)
        external
        payable
        nonReentrant
        returns (bytes32 disputeId)
    {
        if (msg.value < MIN_BOND) revert L5Errors.InsufficientBond(MIN_BOND, msg.value);

        disputeId = keccak256(abi.encode(contractId, msg.sender, block.timestamp, reasonHash));
        _disputes[disputeId] = Dispute({
            disputeId: disputeId,
            contractId: contractId,
            challenger: msg.sender,
            bondAmount: msg.value,
            reasonHash: reasonHash,
            evidenceBundleHash: evidenceBundleHash,
            status: DisputeStatus.RAISED,
            raisedAt: block.timestamp,
            resolvedAt: 0,
            outcome: false,
            votesFor: 0,
            votesAgainst: 0
        });

        emit DisputeRaised(contractId, disputeId, msg.sender, msg.value, reasonHash);
    }

    function convenePanel(bytes32 disputeId, address[3] calldata panelMembers)
        external
        onlyRole(DISPUTE_ADMIN_ROLE)
    {
        Dispute storage d = _disputes[disputeId];
        if (d.raisedAt == 0) revert L5Errors.DisputeNotFound(disputeId);
        _panel[disputeId] = panelMembers;
        for (uint256 i = 0; i < 3; i++) {
            _grantRole(ARBITRATOR_ROLE, panelMembers[i]);
        }
        d.status = DisputeStatus.PANEL_CONVENED;
        emit PanelConvened(d.contractId, disputeId, panelMembers[0], panelMembers[1], panelMembers[2]);
    }

    function castVote(bytes32 disputeId, bool uphold, bytes32 reasonHash) external onlyRole(ARBITRATOR_ROLE) {
        Dispute storage d = _disputes[disputeId];
        if (d.status != DisputeStatus.PANEL_CONVENED && d.status != DisputeStatus.VOTING) {
            revert L5Errors.PanelNotConvened(disputeId);
        }
        if (_voted[disputeId][msg.sender]) revert L5Errors.DuplicateVote(disputeId, msg.sender);

        _voted[disputeId][msg.sender] = true;
        _voteUpheld[disputeId][msg.sender] = uphold;
        if (uphold) d.votesFor++;
        else d.votesAgainst++;

        d.status = DisputeStatus.VOTING;
        emit PanelVoteCast(disputeId, msg.sender, uphold, reasonHash);
    }

    function resolveDispute(bytes32 disputeId) external nonReentrant {
        Dispute storage d = _disputes[disputeId];
        if (d.raisedAt == 0) revert L5Errors.DisputeNotFound(disputeId);
        if (d.votesFor < 2 && d.votesAgainst < 2) revert L5Errors.DisputeNotResolvable(disputeId);

        if (block.timestamp > d.raisedAt + RESOLUTION_WINDOW) {
            emit DisputeEscalatedToDAO(d.contractId, uint64(d.raisedAt + RESOLUTION_WINDOW), uint64(block.timestamp));
        }

        d.outcome = d.votesFor >= 2;
        d.status = DisputeStatus.RESOLVED;
        d.resolvedAt = block.timestamp;

        address[3] memory panel = _panel[disputeId];
        emit DisputeResolved(
            d.contractId, disputeId, d.outcome, d.evidenceBundleHash, panel[0], panel[1], panel[2]
        );

        _settleBond(d);
    }

    function withdrawBond() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert L5Errors.Bond__NothingToWithdraw(msg.sender);
        pendingWithdrawals[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "withdraw failed");
    }

    function getDispute(bytes32 disputeId) external view returns (Dispute memory) {
        return _disputes[disputeId];
    }

    function _settleBond(Dispute storage d) private {
        uint256 bond = d.bondAmount;
        d.bondAmount = 0;
        if (bond == 0) return;

        if (d.outcome) {
            pendingWithdrawals[d.challenger] += bond;
            return;
        }

        uint256 burnAmount = (bond * BOND_BURN_BPS) / 10_000;
        uint256 returnAmount = bond - burnAmount;
        if (burnAmount > 0) {
            pendingWithdrawals[BURN_SINK] += burnAmount;
        }
        if (returnAmount > 0) {
            pendingWithdrawals[d.challenger] += returnAmount;
        }
    }
}
