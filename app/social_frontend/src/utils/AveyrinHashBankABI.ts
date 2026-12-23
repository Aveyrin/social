import type { Abi } from "viem";

export const SocialDNABankAbi: Abi = [
  {
    inputs: [
      { internalType: "address", name: "_genesis", type: "address" },
      { internalType: "address", name: "_aveyrin", type: "address" },
      { internalType: "address", name: "_priceFeed", type: "address" },
      { internalType: "bytes32", name: "_id", type: "bytes32" },
      { internalType: "uint256", name: "_date", type: "uint256" },
      { internalType: "bytes32", name: "_attributes", type: "bytes32" },
      { internalType: "bytes32", name: "myID_1", type: "bytes32" },
      { internalType: "bytes16", name: "myID_2", type: "bytes16" },
    ],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "bytes32",
        name: "hashCode",
        type: "bytes32",
      },
      {
        components: [
          { internalType: "bytes32", name: "part1", type: "bytes32" },
          { internalType: "bytes16", name: "part2", type: "bytes16" },
        ],
        indexed: false,
        internalType: "struct AveyrinHashBank.MyID",
        name: "_myID",
        type: "tuple",
      },
    ],
    name: "NewIdentityAdded",
    type: "event",
  },
  {
    inputs: [
      { internalType: "bytes32", name: "_attributes", type: "bytes32" },
      { internalType: "bytes32", name: "myID_1", type: "bytes32" },
      { internalType: "bytes16", name: "myID_2", type: "bytes16" },
    ],
    name: "addEntry",
    outputs: [],
    stateMutability: "payable",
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
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "entries",
    outputs: [
      { internalType: "uint256", name: "date", type: "uint256" },
      { internalType: "bytes32", name: "hashCode2", type: "bytes32" },
      {
        components: [
          { internalType: "bytes32", name: "part1", type: "bytes32" },
          { internalType: "bytes16", name: "part2", type: "bytes16" },
        ],
        internalType: "struct AveyrinHashBank.MyID",
        name: "myID",
        type: "tuple",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "genesis",
    outputs: [
      { internalType: "contract IAveyrinGenesis", name: "", type: "address" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getLatestPrice",
    outputs: [{ internalType: "int256", name: "", type: "int256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getRequiredFee",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const satisfies Abi;

export type SocialDNABankAbiType = typeof SocialDNABankAbi;
