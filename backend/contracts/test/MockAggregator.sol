// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

contract MockAggregator {
    int256 public answer;
    uint8 public constant decimals = 8;
    string public description = "POL / USD";
    uint256 public updatedAt;

    constructor(int256 answer_) {
        answer = answer_;
        updatedAt = block.timestamp;
    }

    function setAnswer(int256 answer_) external {
        answer = answer_;
        updatedAt = block.timestamp;
    }

    function setDescription(string calldata description_) external {
        description = description_;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}
