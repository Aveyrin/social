import type { Abi } from "viem";

export const SocialGenesisAbi: Abi = [
  {
    inputs: [
      { internalType: "address", name: "_priceFeedAddress", type: "address" },
    ],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "bytes32", name: "id", type: "bytes32" },
      {
        indexed: false,
        internalType: "address",
        name: "child",
        type: "address",
      },
    ],
    name: "HashBankCreated",
    type: "event",
  },
  {
    inputs: [],
    name: "_priceFeed",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "aveyrin",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "bytes32", name: "", type: "bytes32" }],
    name: "bankIDLoc",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "bytes32", name: "_id", type: "bytes32" },
      { internalType: "bytes32", name: "myID_1", type: "bytes32" },
      { internalType: "bytes16", name: "myID_2", type: "bytes16" },
      { internalType: "bytes32", name: "_attributes", type: "bytes32" },
    ],
    name: "createHashBank",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "index", type: "uint256" }],
    name: "getRecord",
    outputs: [
      {
        components: [
          { internalType: "bytes32", name: "hashCode", type: "bytes32" },
          { internalType: "address", name: "bankAddy", type: "address" },
        ],
        internalType: "struct AveyrinGenesis.AveyrinHashBanks",
        name: "",
        type: "tuple",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "hashBanks",
    outputs: [
      { internalType: "bytes32", name: "hashCode", type: "bytes32" },
      { internalType: "address", name: "bankAddy", type: "address" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "newFee", type: "uint256" }],
    name: "setUsdFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "usdFee",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const satisfies Abi;

export type SocialGenesisAbiType = typeof SocialGenesisAbi;
