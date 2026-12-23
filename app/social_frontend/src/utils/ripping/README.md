# Popping Algo

The following is designed to produce a system of chance to unlocking possibly existing encrypted files.

```ts
// Encrypt
const { ciphertext, iv } = await encryptFile(plaintextBytes, key);

// Pack into one file
const packed = packEncryptedFile(iv, ciphertext);

// Upload packed.data to IPFS/Arweave or a public cloud storage

// Later: download packed file as Uint8Array
const { iv: iv2, ciphertext: ct2 } = unpackEncryptedFile(packed.data);

// Decrypt
const decrypted = await decryptFile(ct2, iv2, key);
```
