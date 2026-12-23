import { keccak256, toUtf8Bytes } from "ethers";

export function commitmentHash(k: bigint | number): string {
  const keyBigInt = typeof k === "number" ? BigInt(k) : k;

  const K64 = new Uint8Array(8); // <-- explicitly Uint8Array
  const view = new DataView(K64.buffer);
  view.setBigUint64(0, keyBigInt, false);

  const prefix = toUtf8Bytes("KEY");

  const data = new Uint8Array(prefix.length + K64.length);
  data.set(prefix, 0);
  data.set(K64, prefix.length);

  return keccak256(data);
}

/*
    Solidity File 

    function commitmentHash(uint64 k) public pure returns (bytes32) {
        return keccak256(abi.encodePacked("KEY", k));
    }

    To convert generated Key into hash to check if file exists

 */
