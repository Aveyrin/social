import type { MyID } from "./identity";
import { hexToString } from "viem";

export function iDToAscii(myID: MyID): string {
  const fullHex = (myID.part1 + myID.part2.replace(/^0x/, "")) as `0x${string}`;
  return hexToString(fullHex).replace(/\0+$/, "");
}
