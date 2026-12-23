// SPDX-License-Identifier: UNLICENSED
// Copyright (C) 2026 Addi Aveyrin
// You must legally be 18+ years or older to use this contract

pragma solidity ^0.8.28;

import "./AveyrinHashBank.sol";

contract AveyrinGenesis {

  address public aveyrin;
  uint256 public usdFee;
  address public _priceFeed;
  
  struct AveyrinHashBanks {
      bytes32 hashCode; // Searchable Hash Code
      address bankAddy; // Hash Code Contracts Address'
  }


  AveyrinHashBanks[] public hashBanks;
  
  // Get HashCode's Contract Address, if exists
  mapping(bytes32 => address) public bankIDLoc;

  event HashBankCreated(bytes32 indexed id, address child);

  constructor(address _priceFeedAddress){
    aveyrin = msg.sender;
    usdFee = 3;
    _priceFeed = _priceFeedAddress;
  }

  function createHashBank(bytes32 _id, bytes32 myID_1, bytes16 myID_2, bytes32 _attributes)
      external
      returns (address)
  {
      require(bankIDLoc[_id] == address(0), "Hash Bank already exists.");
      require(myID_1 != bytes32(0) || myID_2 != bytes16(0), "Invalid ID");

      AveyrinHashBank child = new AveyrinHashBank(
        address(this),
        aveyrin,
        _priceFeed,
        _id, 
        block.timestamp,
        _attributes, 
        myID_1,
        myID_2
      );

      address hashBankAddy = address(child);

      bankIDLoc[_id] = hashBankAddy;

      hashBanks.push(AveyrinHashBanks({
          hashCode: _id,
          bankAddy: hashBankAddy
      }));

      emit HashBankCreated(_id, hashBankAddy);
      return hashBankAddy;
  }

  function getRecord(uint256 index) external view returns (AveyrinHashBanks memory) {
      return hashBanks[index];
  }

  function setUsdFee(uint256 newFee) external {
      require(msg.sender == aveyrin, "Not owner");
      usdFee = newFee;
  }
}
