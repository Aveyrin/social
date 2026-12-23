import { appendChecksum, bitsToBase64 } from "./converters.js";
import { geohashToBits } from "./geohashers.js";
import { GENOME_SCHEMA } from "../../schema/genome_schema.ts";
import { type SchemaType } from "../hashables/decode.ts";
import { ATTRIBUTES_SCHEMA } from "../../schema/attributes_schema.ts";

// Hash Code items Encoder
export function encodeGenome(
  selectedItemsObj: Record<string, string[]>,
  selectedGeohash: string,
) {
  const nullBit = "1"; // always 1

  const geoBits = geohashToBits(selectedGeohash);
  const chipBits = encodeChips(selectedItemsObj, GENOME_SCHEMA);

  const combined = nullBit + geoBits + chipBits;
  const withChecksum = appendChecksum(combined);

  return bitsToBase64(withChecksum);
}

export function encodeAttributes(attributes: Record<string, string[]>) {
  const nullBit = "1"; // always 1

  const chipBits = encodeChips(attributes, ATTRIBUTES_SCHEMA);

  const combined = nullBit + "0" + chipBits; // Preserve the reserved bit in legacy records.
  const withChecksum = appendChecksum(combined);

  return bitsToBase64(withChecksum);
}

function encodeChips(
  selectedItems: Record<string, string[]>,
  schema: SchemaType,
) {
  let bits = "";

  for (const category of schema) {
    const selected = selectedItems[category.key] || [];

    if (category.type === "single") {
      const index = category.options.indexOf(selected[0]);
      const bitWidth = Math.ceil(Math.log2(category.options.length));
      bits += index.toString(2).padStart(bitWidth, "0");
    }

    if (category.type === "multi") {
      for (const option of category.options) {
        bits += selected.includes(option) ? "1" : "0";
      }
    }
  }

  return bits;
}
