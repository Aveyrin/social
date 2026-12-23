export interface DecodedIdentity {
  date: Date;
  myID: string;
  genome: Record<string, string[]>;
  attributes: Record<string, string[]>;
}

export interface MyID {
  part1: `0x${string}`; // bytes32
  part2: `0x${string}`; // bytes16
}

export interface Identity {
  date: bigint; // uint256
  hashCode2: `0x${string}`; // bytes32
  myID: MyID;
}
