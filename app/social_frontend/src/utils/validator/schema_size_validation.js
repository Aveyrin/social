import { fileURLToPath } from "url";
import { ATTRIBUTES_SCHEMA } from "../../schema/attributes_schema.ts";
import { GENOME_SCHEMA } from "../../schema/genome_schema.ts";

const BYTES32_BITS = 256;
const GEOHASH_BITS = 15;
const CHECKSUM_BITS = 1;
const BITS_PER_ENCODED_CHARACTER = 6;
const BYTES32_CHARACTERS = BYTES32_BITS / 8;

function bitWidthForCategory(category) {
  if (!category || typeof category !== "object") {
    throw new Error("Invalid category: expected an object");
  }

  const { type, key, options } = category;

  if (!Array.isArray(options)) {
    throw new Error(
      `Category ${key || "<unknown>"} must include an options array`,
    );
  }

  if (type === "single") {
    if (options.length < 2) {
      throw new Error(
        `Single-choice category ${key || "<unknown>"} must have at least two options`,
      );
    }
    return Math.ceil(Math.log2(options.length));
  }

  if (type === "multi") {
    return options.length;
  }

  throw new Error(
    `Unknown category type '${type}' for key ${key || "<unknown>"}`,
  );
}

function totalSchemaBitWidth(
  schema,
  { includeNullBit = true, includeGeohash = false } = {},
) {
  let bitCount = includeNullBit ? 1 : 0;

  if (includeGeohash) {
    bitCount += GEOHASH_BITS;
  }

  for (const category of schema) {
    bitCount += bitWidthForCategory(category);
  }

  return bitCount;
}

function validateSchemaSize(schema, options = {}) {
  const {
    includeNullBit = true,
    includeGeohash = false,
    maxBits = BYTES32_BITS,
  } = options;

  const errors = [];
  let bitCount = includeNullBit ? 1 : 0;

  if (!Array.isArray(schema)) {
    throw new TypeError("Schema must be an array");
  }
  if (!Number.isSafeInteger(maxBits) || maxBits < 0) {
    throw new RangeError("maxBits must be a non-negative safe integer");
  }

  if (includeGeohash) {
    bitCount += GEOHASH_BITS;
  }

  const keys = new Set();
  for (const category of schema) {
    try {
      bitCount += bitWidthForCategory(category);
      if (typeof category.key !== "string" || !category.key.trim()) {
        errors.push("Each category must have a non-empty key");
      } else if (keys.has(category.key)) {
        errors.push(`Duplicate category key '${category.key}'`);
      } else {
        keys.add(category.key);
      }
      if (
        category.options.some(
          (option) => typeof option !== "string" || !option.trim(),
        )
      ) {
        errors.push(`Category ${category.key || "<unknown>"} has an empty or invalid option`);
      }
      if (new Set(category.options).size !== category.options.length) {
        errors.push(`Category ${category.key || "<unknown>"} has duplicate options`);
      }
    } catch (error) {
      errors.push(error.message);
    }
  }

  if (bitCount > maxBits) {
    errors.push(
      `Schema requires ${bitCount} bits, which exceeds bytes32 capacity of ${maxBits} bits`,
    );
  }

  return {
    ok: errors.length === 0,
    bitCount,
    byteCount: Math.ceil(bitCount / 8),
    maxBits,
    includeNullBit,
    includeGeohash,
    errors,
  };
}

function validateSchemaFitsInBytes32(schema, options = {}) {
  const result = validateSchemaSize(schema, {
    ...options,
    maxBits: BYTES32_BITS,
  });
  // The current codec stores its base64-like text as bytes32, not packed bits.
  // Its leading null bit ensures that the encoded value retains its full length.
  const encodedBits = result.bitCount + CHECKSUM_BITS;
  const encodedCharacters = Math.ceil(encodedBits / BITS_PER_ENCODED_CHARACTER);
  if (encodedCharacters > BYTES32_CHARACTERS) {
    result.errors.push(
      `Encoded schema requires ${encodedCharacters} bytes, exceeding bytes32 capacity of ${BYTES32_CHARACTERS} bytes`,
    );
    result.ok = false;
  }
  return { ...result, encodedBits, encodedCharacters };
}

function validateBuiltInSchemas() {
  return {
    attributes: validateSchemaFitsInBytes32(ATTRIBUTES_SCHEMA, {
      includeNullBit: true,
      includeGeohash: false,
    }),
    genome: validateSchemaFitsInBytes32(GENOME_SCHEMA, {
      includeNullBit: true,
      includeGeohash: true,
    }),
  };
}

export {
  BYTES32_BITS,
  GEOHASH_BITS,
  bitWidthForCategory,
  totalSchemaBitWidth,
  validateSchemaSize,
  validateSchemaFitsInBytes32,
  validateBuiltInSchemas,
};

const isMain = fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const results = validateBuiltInSchemas();
  console.log("Schema size validation results:");
  console.log(JSON.stringify(results, null, 2));
  if (Object.values(results).some((result) => !result.ok)) {
    process.exitCode = 1;
  }
}
