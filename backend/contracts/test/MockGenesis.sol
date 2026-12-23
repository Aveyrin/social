// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

contract MockGenesis {
    uint256 public usdFee = 1;

    function setUsdFee(uint256 newFee) external {
        usdFee = newFee;
    }
}
