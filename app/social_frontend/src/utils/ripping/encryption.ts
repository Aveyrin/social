export async function deriveEncryptionKey(
  k: bigint | number,
): Promise<Uint8Array> {
  const keyBigInt = typeof k === "number" ? BigInt(k) : k;

  const K64 = new Uint8Array(8);
  new DataView(K64.buffer).setBigUint64(0, keyBigInt, false);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    K64.buffer as ArrayBuffer,
    "HKDF",
    false,
    ["deriveBits"],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode("RIPPING-ENC-SALT"),
      info: new TextEncoder().encode("FILE-KEY-v1"),
    },
    keyMaterial,
    256,
  );

  return new Uint8Array(derivedBits);
}

export interface EncryptedFile {
  ciphertext: Uint8Array;
  iv: Uint8Array;
}

export async function encryptFile(
  plaintext: Uint8Array,
  k: bigint | number,
): Promise<EncryptedFile> {
  const keyBytes = await deriveEncryptionKey(k);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    plaintext.buffer as ArrayBuffer,
  );

  return {
    ciphertext: new Uint8Array(ciphertextBuffer),
    iv,
  };
}

export interface PackedEncryptedFile {
  data: Uint8Array; // iv + ciphertext
}

export function packEncryptedFile(
  iv: Uint8Array,
  ciphertext: Uint8Array,
): PackedEncryptedFile {
  if (iv.length !== 12) {
    throw new Error("AES-GCM IV must be 12 bytes");
  }

  const combined = new Uint8Array(iv.length + ciphertext.length);

  // First 12 bytes = IV
  combined.set(iv, 0);

  // Remaining bytes = ciphertext
  combined.set(ciphertext, iv.length);

  return { data: combined };
}
