// SPDX-License-Identifier: UNLICENSED

pragma solidity ^0.8.28;

import "@chainlink/contracts/src/v0.8/shared/mocks/MockV3Aggregator.sol";

contract MockPriceFeed {
    MockV3Aggregator public priceFeed;

    constructor(address _mockAddress) {
        priceFeed = MockV3Aggregator(_mockAddress);
    }

    function getLatestPrice() public view returns (int256) {
        (,int256 price,,,) = priceFeed.latestRoundData();
        return price;
    }
}