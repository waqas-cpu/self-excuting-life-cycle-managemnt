// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

interface IDisputeResolution {
    enum DisputeStatus {
        RAISED,
        PANEL_CONVENED,
        EVIDENCE_REVIEW,
        VOTING,
        RESOLVED,
        BOND_FORFEITED,
        BOND_RETURNED
    }

    struct Dispute {
        bytes32 disputeId;
        bytes32 contractId;
        address challenger;
        uint256 bondAmount;
        bytes32 reasonHash;
        bytes32 evidenceBundleHash;
        DisputeStatus status;
        uint256 raisedAt;
        uint256 resolvedAt;
        bool outcome;
        uint8 votesFor;
        uint8 votesAgainst;
    }

    event DisputeRaised(
        bytes32 indexed contractId,
        bytes32 indexed disputeId,
        address indexed challenger,
        uint256 bondAmount,
        bytes32 reasonHash
    );

    event PanelVoteCast(bytes32 indexed disputeId, address indexed arbitrator, bool uphold, bytes32 reasonHash);

    event DisputeResolved(
        bytes32 indexed contractId,
        bytes32 indexed disputeNonce,
        bool outcome,
        bytes32 evidenceBundleHash,
        address arbitratorA,
        address arbitratorB,
        address arbitratorC
    );

    function raiseDispute(bytes32 contractId, bytes32 reasonHash, bytes32 evidenceBundleHash)
        external
        payable
        returns (bytes32 disputeId);

    function convenePanel(bytes32 disputeId, address[3] calldata panelMembers) external;

    function castVote(bytes32 disputeId, bool uphold, bytes32 reasonHash) external;

    function resolveDispute(bytes32 disputeId) external;

    function getDispute(bytes32 disputeId) external view returns (Dispute memory);
}
