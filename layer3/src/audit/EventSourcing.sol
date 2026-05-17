// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title EventSourcing - append-only audit chain (IMPLEMENTATION SCOPE)
/// @dev Gate doc INV-706 / section 3.3 event sourcing; index `AuditRecord` off-chain.
contract EventSourcing {
    mapping(bytes32 contractId => uint256 seq) public sequence;

    event AuditRecord(bytes32 indexed contractId, uint256 seq, bytes32 digest, address indexed writer, uint256 ts);

    /// @notice Append an audit digest for a contract instance
    function record(bytes32 contractId, bytes32 digest, address writer) external {
        uint256 seq = ++sequence[contractId];
        emit AuditRecord(contractId, seq, digest, writer, block.timestamp);
    }
}
