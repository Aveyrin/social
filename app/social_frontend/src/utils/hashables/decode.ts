import { bitsToGeohash } from "./geohashers.js";
import { verifyChecksum, base64ToBits } from "./converters.js";
import {
  GENOME_SCHEMA,
  type GenomeSchema,
} from "../../schema/genome_schema.ts";
import type { DecodedIdentity, Identity } from "./identity.ts";
import { hexToString } from "viem";
import { iDToAscii } from "./id_converter.ts";
import {
  ATTRIBUTES_SCHEMA,
  type AttributesSchema,
} from "../../schema/attributes_schema.ts";

export type SchemaType = GenomeSchema | AttributesSchema;

export function decodeChips(bits: string, schema: SchemaType) {
  let cursor = 0;
  const result: Record<string, string[]> = {};

  for (const category of schema) {
    const { key, type, options } = category;

    if (type === "single") {
      const bitWidth = Math.ceil(Math.log2(options.length));
      const chunk = bits.slice(cursor, cursor + bitWidth);
      cursor += bitWidth;

      const index = parseInt(chunk, 2);
      result[key] = [options[index]]; // always array, matches your UI
    }

    if (type === "multi") {
      const selected = [];
      for (let i = 0; i < options.length; i++) {
        if (bits[cursor + i] === "1") {
          selected.push(options[i]);
        }
      }
      cursor += options.length;
      result[key] = selected;
    }
  }

  return { decoded: result, cursor };
}

// Decode a Base64 to Binary to get selected items
// Convert back : const decodableHex = hexToString(idBytes32);
// Then Decode : const decoded = decodeSchemaHash(decodableHex);
export function decodeSchemaHash(encoded: string, schema: SchemaType) {
  const bitsWithChecksum = base64ToBits(encoded);
  const { ok, data } = verifyChecksum(bitsWithChecksum);

  if (!ok) throw new Error("Checksum failed");

  let cursor = 0;

  // 1. null bit (always 1)
  const nullBit = data[cursor];
  cursor += 1;

  if (nullBit !== "1") {
    throw new Error("Invalid null bit");
  }

  if (schema === GENOME_SCHEMA) {
    // 2. geohash (3 chars → 15 bits)
    const GEO_LEN = 3;
    const geoBitsLen = GEO_LEN * 5;

    const geoBits = data.slice(cursor, cursor + geoBitsLen);
    cursor += geoBitsLen;

    const geohash = bitsToGeohash(geoBits);

    // 3. chips (schema-driven)
    const chipBits = data.slice(cursor);
    const { decoded: chips } = decodeChips(chipBits, schema);

    return {
      geohash,
      chips,
    };
  } else {
    // 2. chips (schema-driven)
    // Older attribute records include one reserved bit before the choices.
    const chipBits = data.slice(cursor + (schema === ATTRIBUTES_SCHEMA ? 1 : 0));
    const { decoded: chips } = decodeChips(chipBits, schema);

    return {
      chips,
    };
  }
}

function hexToBitString(hex: string): string {
  // Normalize
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;

  // Each hex char -> 4-bit binary, left-padded with zeros
  return clean
    .split("")
    .map((ch) => parseInt(ch, 16).toString(2).padStart(4, "0"))
    .join("");
}

export function decodeIdentityStruct(
  entry: Identity,
  genomeSelection: Record<string, string[]>,
): DecodedIdentity {
  // The stored `hashCode2` is a bytes32 hex encoding of a base64 string
  // (the encoded attributes). Convert hex -> ASCII then decode using the
  // schema-aware `decodeSchemaHash` which validates checksum and parses
  // chips according to `ATTRIBUTES_SCHEMA`.
  const encodedAttributes = hexToString(entry.hashCode2 as string).replace(
    /\0+$/,
    "",
  );

  const { chips: attributes } = decodeSchemaHash(
    encodedAttributes,
    ATTRIBUTES_SCHEMA,
  );

  const myID = iDToAscii(entry.myID);

  return {
    date: new Date(Number(entry.date) * 1000),
    myID,
    genome: genomeSelection,
    attributes,
  };
}
