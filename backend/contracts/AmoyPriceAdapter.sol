// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/// @notice Derives POL/USD from LINK/USD and LINK/POL. Intended for Amoy testing.
contract AmoyPriceAdapter {
    AggregatorV3Interface public immutable linkUsdFeed;
    AggregatorV3Interface public immutable linkPolFeed;
    uint256 public immutable maxAge;
    uint8 public immutable decimals;
    uint8 public immutable linkPolDecimals;
    string public constant description = "POL / USD";

    constructor(address linkUsd_, address linkPol_, uint256 maxAge_) {
        require(linkUsd_.code.length != 0 && linkPol_.code.length != 0 && maxAge_ > 0, "Invalid feed");
        linkUsdFeed = AggregatorV3Interface(linkUsd_);
        linkPolFeed = AggregatorV3Interface(linkPol_);
        maxAge = maxAge_;
        decimals = linkUsdFeed.decimals();
        linkPolDecimals = linkPolFeed.decimals();
        require(decimals <= 18 && linkPolDecimals <= 18, "Unsupported decimals");
        latestRoundData();
    }

    function latestRoundData() public view returns (uint80, int256, uint256, uint256, uint80) {
        require(linkUsdFeed.decimals() == decimals && linkPolFeed.decimals() == linkPolDecimals, "Decimals changed");
        (uint256 usd, uint256 usdUpdated) = readFeed(linkUsdFeed);
        (uint256 pol, uint256 polUpdated) = readFeed(linkPolFeed);
        uint256 price = usd * (10 ** linkPolDecimals) / pol;
        require(price > 0 && price <= uint256(type(int256).max), "Invalid derived price");
        uint256 updated = usdUpdated < polUpdated ? usdUpdated : polUpdated;
        return (1, int256(price), updated, updated, 1);
    }

    function readFeed(AggregatorV3Interface feed) private view returns (uint256, uint256) {
        (uint80 roundId, int256 answer,, uint256 updatedAt, uint80 answeredInRound) = feed.latestRoundData();
        require(roundId != 0 && answer > 0 && updatedAt != 0 && updatedAt <= block.timestamp &&
            block.timestamp - updatedAt <= maxAge && answeredInRound >= roundId, "Invalid or stale source");
        return (uint256(answer), updatedAt);
    }
}
