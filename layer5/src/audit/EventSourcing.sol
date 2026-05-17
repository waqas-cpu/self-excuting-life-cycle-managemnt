// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

import {L5GatesLib} from "@layer5/libraries/L5GatesLib.sol";

/// @title EventSourcing - append-only audit chain (INV-706 / L5-GATE-506)
contract EventSourcing is AccessControl {
    bytes32 public constant RECORDER_ROLE = keccak256("RECORDER_ROLE");

    mapping(bytes32 contractId => uint256 seq) public sequence;

    event AuditRecord(bytes32 indexed contractId, uint256 seq, bytes32 digest, address indexed writer, uint256 ts);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(RECORDER_ROLE, admin);
    }

    function record(bytes32 contractId, bytes32 digest) external onlyRole(RECORDER_ROLE) returns (uint256 seq) {
        uint256 prior = sequence[contractId];
        seq = prior + 1;
        L5GatesLib.validateSequence(contractId, prior, seq);
        sequence[contractId] = seq;
        emit AuditRecord(contractId, seq, digest, msg.sender, block.timestamp);
    }
}
