// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/// @title ExecutionEvents - Layer 5 audit trail (vertical decomposition section 2.5)
/// @dev Canonical event surface consumed by L5 indexers; mirrored on L4 ExecutionEngine.
interface ExecutionEvents {
    event ExecutionInitiated(
        bytes32 indexed contractId,
        bytes32 indexed batchId,
        uint256 obligationsCount,
        address indexed executor,
        uint256 timestamp
    );

    event TransactionSubmitted(
        bytes32 indexed contractId,
        bytes32 indexed txHash,
        uint256 nonce,
        uint256 gasLimit,
        uint256 maxFeePerGas
    );

    event TransactionConfirmed(
        bytes32 indexed contractId,
        bytes32 indexed txHash,
        uint256 blockNumber,
        uint256 confirmationDepth,
        uint256 gasUsed
    );

    event TransactionReverted(
        bytes32 indexed contractId,
        bytes32 indexed txHash,
        string revertReason,
        uint256 refundAmount
    );

    event RollbackExecuted(
        bytes32 indexed contractId,
        bytes32 indexed batchId,
        bytes32 rollbackTxHash,
        string reason
    );

    event IdempotencyViolation(
        bytes32 indexed contractId,
        bytes32 indexed idempotencyKey,
        bytes32 originalTxHash,
        bytes32 attemptedTxHash
    );

    event SettlementComplete(
        bytes32 indexed contractId,
        bytes32 indexed batchId,
        uint256 totalGasUsed,
        uint256 totalValueTransferred,
        uint256 settlementTimestamp
    );

    event ObligationTransferred(
        bytes32 indexed contractId,
        bytes32 indexed partitionId,
        address indexed to,
        uint256 value,
        bytes32 oracleRef
    );

    event ExecutionRolledBack(bytes32 indexed contractId, bytes32 attemptHash, string reason);

    event ExecutionRetry(bytes32 indexed contractId, uint8 attempt, uint256 newMaxFeePerGas);

    event ContractSettled(bytes32 indexed contractId, bytes32 txHash);
}
