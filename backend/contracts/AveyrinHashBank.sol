// SPDX-License-Identifier: UNLICENSED
// Copyright (C) 2026 Addi Aveyrin
// You must legally be 18+ years or older to use this contract

pragma solidity ^0.8.28;

import "./AveyrinGenesis.sol";
import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

interface IAveyrinGenesis {
    function usdFee() external view returns (uint256);
}

contract AveyrinHashBank {
  AggregatorV3Interface internal priceFeed;
  IAveyrinGenesis public genesis;

  struct MyID {
    bytes32 part1;
    bytes16 part2;
  }

  struct Identity {
    uint256 date;
    bytes32 hashCode2;
    MyID myID;
  }

  address public aveyrin;
  bytes32 hashCode;
  Identity[] public entries;

  constructor(address _genesis, address _aveyrin, address _priceFeed, bytes32 _id, uint256 _date, bytes32 _attributes, bytes32 myID_1, bytes16 myID_2) {
      genesis = IAveyrinGenesis(_genesis);
      hashCode = _id;

      aveyrin = _aveyrin;
      priceFeed = AggregatorV3Interface(_priceFeed);

      entries.push(Identity({
          date: _date,
          hashCode2: _attributes,
          myID: MyID(myID_1, myID_2)
      }));
  }

  event NewIdentityAdded(bytes32 hashCode, MyID _myID);

  function getRequiredFee() public view returns (uint256) {
      int256 price = getLatestPrice();
      require(price > 0, "Invalid price");

      uint256 usdAmount = genesis.usdFee() * 1e8;
      uint256 requiredPOL = (usdAmount * 1e18) / uint256(price);

      return requiredPOL;
  }

  function addEntry(bytes32 _attributes, bytes32 myID_1, bytes16 myID_2) external payable {

    require(myID_1 != bytes32(0) || myID_2 != bytes16(0), "Invalid ID");
    
    uint256 requiredFee = getRequiredFee();
    require(msg.value >= requiredFee, "Insufficient fee");

    // Send fee using call (cheaper + safer than transfer)
    (bool sent, ) = aveyrin.call{value: requiredFee}("");
    require(sent, "Fee transfer failed");

    // Refund excess (only if needed)
    uint256 excess = msg.value - requiredFee;
    if (excess > 0) {
        (bool refunded, ) = msg.sender.call{value: excess}("");
        require(refunded, "Refund failed");
    }

    uint256 _date = block.timestamp;

    MyID memory _myID = MyID(myID_1, myID_2);

    entries.push(Identity({
        date: _date,
        hashCode2: _attributes,
        myID: _myID
    }));

    emit NewIdentityAdded(hashCode, _myID);

    uint256 len = entries.length;

    if (len < 5) return;

    uint256 pruneCount = 0;

    // Check for old entries & remove
    for (uint256 i = 0; i < 3; i++) {
        if (_date > entries[i].date + 90 days) {
            pruneCount++;
        } else {
            break;
        }
    }

    if (pruneCount == 0) return;

    // Reduce Array
    for (uint256 i = 0; i < len - pruneCount; i++) {
        entries[i] = entries[i + pruneCount];
    }

    for (uint256 i = 0; i < pruneCount; i++) {
        entries.pop();
    }
  }

   function getLatestPrice() public view returns (int256) {
        (
            , 
            int256 price,
            ,
            ,
            
        ) = priceFeed.latestRoundData();
        return price;
    }

}
