import { GENOME_SCHEMA } from "./genome_schema.js";
import { ATTRIBUTES_SCHEMA } from "./attributes_schema.js";
import { DEFAULT_OPENMOJI } from "./defaultEmojis.js";

// ==================================================
// TYPES
// ==================================================

export type Category = {
  key: string;
  type: "single" | "multi";
  options: string[];
  emojis?: string[];
};

export type PublicationSchema = {
  version: 2 | 3;

  publicationName?: string;

  discoveryIndex?: "genome-banks-v1" | "genome-banks-v2";

  geohash: boolean;
  hometown?: boolean;

  genome: Category[];
  attributes: Category[];
};

export type Selections = Record<string, string[]>;

export type ProfileSelections = {
  genome: Selections;
  attributes: Selections;
};

export type EncodedField = {
  shift: number;
  width: number;
  choices: number;
  multi: boolean;
};

export type FieldLayout = {
  bits: number;
  fields: EncodedField[];
};

export type GenomeBankLayout = {
  genome: FieldLayout;
  attributes: FieldLayout;
};

export type DecodedFields = {
  selections: Selections;
  geohash: string;
};

export type DecodedProfile = {
  genome: Selections;
  attributes: Selections;
  geohash: string;
  hometown: string;
  error?: string;
};

// ==================================================
// CONSTANTS
// ==================================================

const GEOHASH_ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz";

const GEOHASH_LENGTH = 3;
const GEOHASH_BITS = 16;

const MAX_ENCODING_BITS = 256;
const MAX_FIELDS = 100;
const MAX_CHOICES = 512;

const MAX_SCHEMA_LENGTH = 100_000;

const EMPTY_BYTES32 = `0x${"0".repeat(64)}` as `0x${string}`;

// ==================================================
// FIELD WIDTH
// ==================================================

export function fieldWidth(category: Category): number {
  if (category.type === "multi") {
    return category.options.length;
  }

  return Math.ceil(Math.log2(category.options.length + 1));
}

// ==================================================
// SELECTION HELPERS
// ==================================================

export function toggleSelection(
  selections: Selections,
  category: Category,
  option: string,
): Selections {
  if (!category.options.includes(option)) {
    throw new Error(`Invalid selection for ${category.key}`);
  }

  const current = selections[category.key] ?? [];

  const selected = current.includes(option);

  const next = selected
    ? current.filter((value) => value !== option)
    : category.type === "single"
      ? [option]
      : [...current, option];

  return {
    ...selections,
    [category.key]: next,
  };
}

// ==================================================
// RECONCILE SELECTIONS
// ==================================================

export function reconcileSelections(
  selections: Selections,
  categories: Category[],
): {
  selections: Selections;
  removed: boolean;
} {
  const updated: Selections = Object.create(null);

  let removed = false;

  for (const [key, values] of Object.entries(selections)) {
    const category = categories.find((item) => item.key === key);

    if (!category) {
      if (values.length > 0) {
        removed = true;
      }

      continue;
    }

    const compatible = values.filter((value) =>
      category.options.includes(value),
    );

    const unique = [...new Set(compatible)];

    const retained = category.type === "single" ? unique.slice(0, 1) : unique;

    if (retained.length !== values.length) {
      removed = true;
    }

    if (retained.length > 0) {
      updated[key] = retained;
    }
  }

  return {
    selections: updated,
    removed,
  };
}

// ==================================================
// FILTER MATCHING
// ==================================================

/**
 * Determines whether a profile matches a collection
 * of selected filters.
 *
 * Matching rules:
 *
 * 1. No selected filters means every profile matches.
 *
 * 2. Multiple selections within one category use OR.
 *
 * 3. Different categories use AND.
 *
 * 4. Genome and attribute groups also use AND.
 *
 * Example:
 *
 * Interests: Photography OR Music
 * Age: 24-30
 * Dietary: Vegetarian
 *
 * Result:
 *
 * (Photography OR Music)
 * AND Age 24-30
 * AND Vegetarian
 */

export function matchesProfileSelections(
  profile: ProfileSelections,
  filters: ProfileSelections,
): boolean {
  const groups = [
    [profile.genome, filters.genome],
    [profile.attributes, filters.attributes],
  ] as const;

  return groups.every(([profileValues, selectedValues]) =>
    Object.entries(selectedValues).every(([key, wanted]) => {
      // An empty category does not restrict results.
      if (!wanted.length) {
        return true;
      }

      const available = profileValues[key] ?? [];

      // OR within a category.
      return wanted.some((value) => available.includes(value));
    }),
  );
}

// ==================================================
// FILTER UTILITIES
// ==================================================

export function hasSelectedChoices(selections: Selections): boolean {
  return Object.values(selections).some((values) => values.length > 0);
}

export function hasProfileFilters(filters: ProfileSelections): boolean {
  return (
    hasSelectedChoices(filters.genome) || hasSelectedChoices(filters.attributes)
  );
}

export function selectedChoiceCount(selections: Selections): number {
  return Object.values(selections).reduce(
    (count, values) => count + values.length,
    0,
  );
}

export function selectedCategoryCount(selections: Selections): number {
  return Object.values(selections).filter((values) => values.length > 0).length;
}

// ==================================================
// DEFAULT CATEGORY GENERATION
// ==================================================

function categories(
  source: {
    key: string;
    type: "single" | "multi";
    options: string[];
    emojis: string[];
  }[],
): Category[] {
  return source.map(({ key, type, options, emojis }) => {
    const unique = [...new Set(options)];

    const codes = unique.map((option) => {
      const index = options.indexOf(option);

      const emoji = emojis[index] ?? "";

      return DEFAULT_OPENMOJI[emoji] ?? "";
    });

    return {
      key,
      type,
      options: unique,

      ...(codes.some(Boolean) ? { emojis: codes } : {}),
    };
  });
}

// ==================================================
// DEFAULT SCHEMA
// ==================================================

export const DEFAULT_SCHEMA: PublicationSchema = {
  version: 3,

  geohash: true,
  hometown: true,

  genome: categories(GENOME_SCHEMA).map((category) =>
    category.key === "sex"
      ? {
          key: "sex",
          type: "single",
          options: ["Female", "Male"],
        }
      : category,
  ),

  attributes: categories(ATTRIBUTES_SCHEMA).filter(
    (category) => category.key !== "photoLoc",
  ),
};

// ==================================================
// GENOME BANK LAYOUT
// ==================================================

export function genomeBankLayout(schema: PublicationSchema): GenomeBankLayout {
  function fields(categories: Category[], location: boolean): FieldLayout {
    const bits = categories.reduce(
      (sum, category) => sum + fieldWidth(category),
      location ? GEOHASH_BITS : 0,
    );

    let remaining = bits - (location ? GEOHASH_BITS : 0);

    const layout: EncodedField[] = categories.map((category) => {
      const width = fieldWidth(category);

      remaining -= width;

      return {
        shift: remaining,
        width,
        choices: category.options.length,
        multi: category.type === "multi",
      };
    });

    return {
      bits,
      fields: layout,
    };
  }

  return {
    genome: fields(schema.genome, schema.geohash),

    attributes: fields(schema.attributes, schema.hometown === true),
  };
}

// ==================================================
// SCHEMA VALIDATION
// ==================================================

export function validatePublicationSchema(input: unknown): {
  schema: PublicationSchema;
  genomeBits: number;
  attributeBits: number;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Schema must be an object");
  }

  const data = input as Record<string, unknown>;

  // ----------------------------------------------
  // DISCOVERY INDEX
  // ----------------------------------------------

  if (
    data.discoveryIndex !== undefined &&
    data.discoveryIndex !== "genome-banks-v1" &&
    data.discoveryIndex !== "genome-banks-v2"
  ) {
    throw new Error("Unsupported discovery index");
  }

  // ----------------------------------------------
  // SCHEMA VERSION
  // ----------------------------------------------

  if (
    (data.version !== 2 && data.version !== 3) ||
    typeof data.geohash !== "boolean" ||
    (data.version === 3 && typeof data.hometown !== "boolean") ||
    (data.version === 2 && data.hometown !== undefined)
  ) {
    throw new Error(
      "Expected schema version 2 or 3 with valid location settings",
    );
  }

  // ----------------------------------------------
  // PUBLICATION NAME
  // ----------------------------------------------

  if (
    data.publicationName !== undefined &&
    (typeof data.publicationName !== "string" ||
      !data.publicationName.trim() ||
      data.publicationName !== data.publicationName.trim() ||
      new TextEncoder().encode(data.publicationName).length > 128)
  ) {
    throw new Error(
      "Publication name must be 1 to 128 UTF-8 bytes without surrounding spaces",
    );
  }

  // ----------------------------------------------
  // CATEGORY VALIDATION
  // ----------------------------------------------

  function readCategories(value: unknown, name: string): Category[] {
    if (!Array.isArray(value) || value.length > MAX_FIELDS) {
      throw new Error(
        `${name} must be an array of at most ${MAX_FIELDS} categories`,
      );
    }

    const keys = new Set<string>();

    return value.map((item: unknown) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(`Invalid category in ${name}`);
      }

      const category = item as Record<string, unknown>;

      // Validate category key.

      if (
        typeof category.key !== "string" ||
        !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(category.key) ||
        ["constructor", "prototype", "__proto__"].includes(category.key) ||
        keys.has(category.key)
      ) {
        throw new Error(`Invalid or duplicate category key in ${name}`);
      }

      keys.add(category.key);

      // Validate category type.

      if (category.type !== "single" && category.type !== "multi") {
        throw new Error(`Invalid category type for ${category.key}`);
      }

      // Validate options.

      if (
        !Array.isArray(category.options) ||
        category.options.length < 1 ||
        category.options.length > MAX_CHOICES ||
        category.options.some(
          (option: unknown) =>
            typeof option !== "string" || !option.trim() || option.length > 100,
        ) ||
        new Set(category.options).size !== category.options.length
      ) {
        throw new Error(`Invalid or duplicate options for ${category.key}`);
      }

      // Validate emoji metadata.

      if (
        category.emojis !== undefined &&
        (!Array.isArray(category.emojis) ||
          category.emojis.length !== category.options.length ||
          category.emojis.some(
            (emoji: unknown) =>
              typeof emoji !== "string" ||
              emoji.length > 120 ||
              (emoji !== "" &&
                !/^[0-9A-F]{1,6}(?:-[0-9A-F]{1,6})*$/.test(emoji)),
          ))
      ) {
        throw new Error(`Invalid OpenMoji choices for ${category.key}`);
      }

      return {
        key: category.key,
        type: category.type,
        options: category.options,

        ...(category.emojis !== undefined
          ? {
              emojis: category.emojis,
            }
          : {}),
      } as Category;
    });
  }

  const genome = readCategories(data.genome, "genome");

  const attributes = readCategories(data.attributes, "attributes");

  // ----------------------------------------------
  // FIELD WIDTH VALIDATION
  // ----------------------------------------------

  for (const category of [...genome, ...attributes]) {
    const width = fieldWidth(category);

    if (category.type === "single") {
      if (width > 10) {
        throw new Error(`Single-choice field ${category.key} exceeds 10 bits`);
      }
    }

    if (category.type === "multi" && width !== category.options.length) {
      throw new Error(`Invalid multi-choice width for ${category.key}`);
    }
  }

  // ----------------------------------------------
  // TOTAL WIDTH VALIDATION
  // ----------------------------------------------

  const genomeBits = genome.reduce(
    (sum, category) => sum + fieldWidth(category),
    data.geohash ? GEOHASH_BITS : 0,
  );

  const attributeBits = attributes.reduce(
    (sum, category) => sum + fieldWidth(category),
    data.hometown ? GEOHASH_BITS : 0,
  );

  if (genomeBits > MAX_ENCODING_BITS || attributeBits > MAX_ENCODING_BITS) {
    throw new Error(
      `Schema exceeds bytes32: genome ${genomeBits}/256 bits, attributes ${attributeBits}/256 bits`,
    );
  }

  // ----------------------------------------------
  // NORMALIZED SCHEMA
  // ----------------------------------------------

  const schema: PublicationSchema = {
    version: data.version as 2 | 3,

    geohash: data.geohash as boolean,

    genome,
    attributes,

    ...(data.version === 3
      ? {
          hometown: data.hometown as boolean,
        }
      : {}),

    ...(typeof data.publicationName === "string"
      ? {
          publicationName: data.publicationName,
        }
      : {}),

    ...(data.discoveryIndex === "genome-banks-v1" ||
    data.discoveryIndex === "genome-banks-v2"
      ? {
          discoveryIndex: data.discoveryIndex,
        }
      : {}),
  };

  if (JSON.stringify(schema).length > MAX_SCHEMA_LENGTH) {
    throw new Error("Publication schema is too large");
  }

  return {
    schema,
    genomeBits,
    attributeBits,
  };
}

// ==================================================
// GEOHASH ENCODING
// ==================================================

export function encodeGeohash(geohash: string): number {
  if (!geohash) {
    return 0;
  }

  const encoded = encodeFields([], {}, geohash);

  return Number(BigInt(encoded));
}

// ==================================================
// GEOHASH DECODING
// ==================================================

export function decodeGeohash(encoded: number): string {
  if (encoded === 0) {
    return "";
  }

  if (encoded < 0x8000 || encoded > 0xffff) {
    throw new Error("Invalid encoded Geohash");
  }

  let geohash = "";

  for (let shift = 10; shift >= 0; shift -= 5) {
    const index = (encoded >> shift) & 31;

    geohash += GEOHASH_ALPHABET[index];
  }

  return geohash;
}

// ==================================================
// FIELD ENCODING
// ==================================================

export function encodeFields(
  categories: Category[],
  selections: Selections,
  geohash?: string,
): `0x${string}` {
  let bits = "";

  // ----------------------------------------------
  // OPTIONAL LOCATION
  // ----------------------------------------------

  if (geohash !== undefined) {
    if (geohash && !/^[0123456789bcdefghjkmnpqrstuvwxyz]{3}$/.test(geohash)) {
      throw new Error("Geohash must be three lowercase geohash characters");
    }

    bits += geohash
      ? "1" +
        [...geohash]
          .map((character) =>
            GEOHASH_ALPHABET.indexOf(character).toString(2).padStart(5, "0"),
          )
          .join("")
      : "0".repeat(GEOHASH_BITS);
  }

  // ----------------------------------------------
  // CATEGORY ENCODING
  // ----------------------------------------------

  for (const category of categories) {
    const selected = selections[category.key] ?? [];

    if (
      !Array.isArray(selected) ||
      selected.some((value) => !category.options.includes(value)) ||
      new Set(selected).size !== selected.length ||
      (category.type === "single" && selected.length > 1)
    ) {
      throw new Error(`Invalid selection for ${category.key}`);
    }

    if (category.type === "single") {
      const index = selected.length
        ? category.options.indexOf(selected[0]) + 1
        : 0;

      bits += index.toString(2).padStart(fieldWidth(category), "0");
    } else {
      bits += category.options
        .map((option) => (selected.includes(option) ? "1" : "0"))
        .join("");
    }
  }

  // ----------------------------------------------
  // WIDTH VALIDATION
  // ----------------------------------------------

  if (bits.length > MAX_ENCODING_BITS) {
    throw new Error("Selections exceed bytes32");
  }

  if (!bits.length) {
    return EMPTY_BYTES32;
  }

  // ----------------------------------------------
  // CONVERT TO BYTES32
  // ----------------------------------------------

  const encoded = BigInt(`0b${bits}`);

  return `0x${encoded.toString(16).padStart(64, "0")}`;
}

// ==================================================
// FIELD DECODING
// ==================================================

export function decodeFields(
  categories: Category[],
  encoded: `0x${string}`,
  hasGeohash = false,
): DecodedFields {
  if (!/^0x[0-9a-fA-F]{64}$/.test(encoded)) {
    throw new Error("Invalid bytes32");
  }

  const length = categories.reduce(
    (sum, category) => sum + fieldWidth(category),
    hasGeohash ? GEOHASH_BITS : 0,
  );

  if (length > MAX_ENCODING_BITS) {
    throw new Error("Schema exceeds bytes32");
  }

  const value = BigInt(encoded);

  if (length === 0 ? value !== 0n : value >> BigInt(length) !== 0n) {
    throw new Error("Encoded value exceeds schema width");
  }

  const bits = length ? value.toString(2).padStart(length, "0") : "";

  let cursor = 0;
  let geohash = "";

  // ----------------------------------------------
  // DECODE LOCATION
  // ----------------------------------------------

  if (hasGeohash) {
    const locationBits = bits.slice(0, GEOHASH_BITS);

    if (locationBits[0] === "1") {
      for (let i = 1; i < GEOHASH_BITS; i += 5) {
        const index = parseInt(locationBits.slice(i, i + 5), 2);

        geohash += GEOHASH_ALPHABET[index];
      }
    } else if (locationBits.slice(1) !== "0".repeat(15)) {
      throw new Error("Invalid empty geohash");
    }

    cursor = GEOHASH_BITS;
  }

  // ----------------------------------------------
  // DECODE CATEGORIES
  // ----------------------------------------------

  const selections: Selections = Object.create(null);

  for (const category of categories) {
    const width = fieldWidth(category);

    const chunk = bits.slice(cursor, cursor + width);

    cursor += width;

    if (category.type === "single") {
      const index = parseInt(chunk, 2);

      if (index > category.options.length) {
        throw new Error(`Invalid value for ${category.key}`);
      }

      selections[category.key] = index ? [category.options[index - 1]] : [];
    } else {
      selections[category.key] = category.options.filter(
        (_, index) => chunk[index] === "1",
      );
    }
  }

  return {
    selections,
    geohash,
  };
}

// ==================================================
// PROFILE DECODING
// ==================================================

export function decodeProfileSelections(
  schema: PublicationSchema,
  genome: `0x${string}`,
  attributes: `0x${string}`,
): DecodedProfile {
  const result: DecodedProfile = {
    genome: {},
    attributes: {},
    geohash: "",
    hometown: "",
  };

  const errors: string[] = [];

  // ----------------------------------------------
  // DECODE GENOME
  // ----------------------------------------------

  try {
    const decoded = decodeFields(schema.genome, genome, schema.geohash);

    result.genome = decoded.selections;

    result.geohash = decoded.geohash;
  } catch (cause) {
    errors.push(
      `Cannot decode genome: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    );
  }

  // ----------------------------------------------
  // DECODE ATTRIBUTES
  // ----------------------------------------------

  try {
    const decoded = decodeFields(
      schema.attributes,
      attributes,
      schema.hometown === true,
    );

    result.attributes = decoded.selections;

    result.hometown = decoded.geohash;
  } catch (cause) {
    errors.push(
      `Cannot decode attributes: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    );
  }

  // ----------------------------------------------
  // REPORT DECODING ERRORS
  // ----------------------------------------------

  if (errors.length) {
    result.error = errors.join(" ");
  }

  return result;
}
