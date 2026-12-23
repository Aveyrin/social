import { deriveEncryptionKey } from "./encryption";

export async function decryptFile(
  ciphertext: Uint8Array,
  iv: Uint8Array,
  k: bigint | number,
): Promise<Uint8Array> {
  const keyBytes = await deriveEncryptionKey(k);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    ciphertext.buffer as ArrayBuffer,
  );

  return new Uint8Array(plaintextBuffer);
}

export interface UnpackedEncryptedFile {
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export function unpackEncryptedFile(packed: Uint8Array): UnpackedEncryptedFile {
  if (packed.length < 12) {
    throw new Error("Invalid encrypted file: too small");
  }

  const iv = packed.slice(0, 12); // first 12 bytes
  const ciphertext = packed.slice(12); // rest

  return { iv, ciphertext };
}
