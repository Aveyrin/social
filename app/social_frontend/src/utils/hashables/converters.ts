import { B64 } from "./alphabet64";

export function appendChecksum(bits: string) {
  let parity = 0;
  for (const b of bits) if (b === "1") parity ^= 1;
  return bits + (parity ? "1" : "0");
}

export function verifyChecksum(bitsWithChecksum: string) {
  const data = bitsWithChecksum.slice(0, -1);
  const checksum = bitsWithChecksum.slice(-1);

  let parity = 0;
  for (const b of data) if (b === "1") parity ^= 1;

  return { ok: checksum === (parity ? "1" : "0"), data };
}

export function bitsToBase64(bits: string) {
  let value = 0n;
  for (const b of bits) {
    value = (value << 1n) | (b === "1" ? 1n : 0n);
  }

  // If value is zero, return the first char of your alphabet
  if (value === 0n) return "A";

  let out = "";
  while (value > 0n) {
    const rem = Number(value % 64n);
    out = B64[rem] + out;
    value /= 64n;
  }

  return out;
}

export function base64ToBits(str: string) {
  let value = 0n;
  for (const ch of str) {
    const idx = B64.indexOf(ch);
    if (idx < 0) throw new Error("Invalid base64 char: " + ch);
    value = value * 64n + BigInt(idx);
  }
  return value.toString(2);
}
