import { fileURLToPath } from "url";
import { stringToHex } from "viem";
import { encodeGenome, encodeAttributes } from "../hashables/encode.ts";
import { decodeSchemaHash } from "../hashables/decode.ts";
import { GEOHASH_ALPHABET } from "../hashables/geohashers.ts";
import { GENOME_SCHEMA } from "../../schema/genome_schema.ts";
import { ATTRIBUTES_SCHEMA } from "../../schema/attributes_schema.ts";

function randomElement(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function randomGeohash(length = 3) {
  return Array.from({ length }, () => randomElement(GEOHASH_ALPHABET)).join("");
}

function randomSelectionForSchema(schema) {
  return schema.reduce((acc, category) => {
    if (category.type === "single") {
      acc[category.key] = [randomElement(category.options)];
    } else if (category.type === "multi") {
      acc[category.key] = category.options.filter(() => Math.random() >= 0.5);
    }
    return acc;
  }, {});
}

function equalSelections(a, b, schema) {
  for (const category of schema) {
    const key = category.key;
    const left = a[key] || [];
    const right = b[key] || [];

    if (left.length !== right.length) {
      return false;
    }

    for (let i = 0; i < left.length; i++) {
      if (left[i] !== right[i]) {
        return false;
      }
    }
  }
  return true;
}

function encodeToBytes32(value) {
  return stringToHex(value, { size: 32 });
}

function validateAttributesRoundTrip(attributes) {
  const encoded = encodeAttributes(attributes);
  const decoded = decodeSchemaHash(encoded, ATTRIBUTES_SCHEMA);

  if (!decoded || !decoded.chips) {
    throw new Error("Decoded attributes returned invalid payload");
  }

  if (!equalSelections(attributes, decoded.chips, ATTRIBUTES_SCHEMA)) {
    throw new Error(
      `Attributes round-trip mismatch: expected ${JSON.stringify(attributes)} but got ${JSON.stringify(decoded.chips)}`,
    );
  }

  return decoded.chips;
}

function validateGenomeRoundTrip(selectedItems, geohash) {
  const encoded = encodeGenome(selectedItems, geohash);
  const decoded = decodeSchemaHash(encoded, GENOME_SCHEMA);

  if (!decoded || !decoded.chips || typeof decoded.geohash !== "string") {
    throw new Error("Decoded genome returned invalid payload");
  }

  if (decoded.geohash !== geohash) {
    throw new Error(
      `Genome geohash mismatch: expected ${geohash} but got ${decoded.geohash}`,
    );
  }

  if (!equalSelections(selectedItems, decoded.chips, GENOME_SCHEMA)) {
    throw new Error(
      `Genome round-trip mismatch: expected ${JSON.stringify(selectedItems)} but got ${JSON.stringify(decoded.chips)}`,
    );
  }

  return { geohash: decoded.geohash, chips: decoded.chips };
}

function runSchemaConversionValidation({ iterations = 100 } = {}) {
  const results = {
    genome: { iterations, failures: [], sampleSuccess: null },
    attributes: { iterations, failures: [], sampleSuccess: null },
  };

  for (let i = 0; i < iterations; i++) {
    const randomGenome = randomSelectionForSchema(GENOME_SCHEMA);
    const geohash = randomGeohash(3);

    try {
      const decodedGenome = validateGenomeRoundTrip(randomGenome, geohash);
      if (!results.genome.sampleSuccess) {
        const encodedGenome = encodeGenome(randomGenome, geohash);
        results.genome.sampleSuccess = {
          selectedItems: randomGenome,
          geohash,
          encodedBase64: encodedGenome,
          bytes32: encodeToBytes32(encodedGenome),
          decoded: decodedGenome,
        };
      }
    } catch (error) {
      results.genome.failures.push({
        iteration: i,
        error: String(error),
        payload: { randomGenome, geohash },
      });
    }

    const randomAttributes = randomSelectionForSchema(ATTRIBUTES_SCHEMA);
    try {
      const decodedAttributes = validateAttributesRoundTrip(randomAttributes);
      if (!results.attributes.sampleSuccess) {
        const encodedAttributes = encodeAttributes(randomAttributes);
        results.attributes.sampleSuccess = {
          selectedItems: randomAttributes,
          encodedBase64: encodedAttributes,
          bytes32: encodeToBytes32(encodedAttributes),
          decoded: decodedAttributes,
        };
      }
    } catch (error) {
      results.attributes.failures.push({
        iteration: i,
        error: String(error),
        payload: randomAttributes,
      });
    }
  }

  return results;
}

function formatResults(results) {
  return {
    genome: {
      tested: results.genome.iterations,
      failures: results.genome.failures.length,
      sampleFailure: results.genome.failures[0] || null,
      sampleSuccess: results.genome.sampleSuccess,
    },
    attributes: {
      tested: results.attributes.iterations,
      failures: results.attributes.failures.length,
      sampleFailure: results.attributes.failures[0] || null,
      sampleSuccess: results.attributes.sampleSuccess,
    },
  };
}

export {
  randomSelectionForSchema,
  randomGeohash,
  validateAttributesRoundTrip,
  validateGenomeRoundTrip,
  runSchemaConversionValidation,
};

const isMain = fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const iterations = Number(process.env.SCHEMA_VALIDATION_ITERATIONS) || 100;
  const results = runSchemaConversionValidation({ iterations });
  console.log("Schema conversion validation results:");
  console.log(JSON.stringify(formatResults(results), null, 2));

  if (
    results.genome.failures.length > 0 ||
    results.attributes.failures.length > 0
  ) {
    console.error("Schema conversion validation failed.");
    if (results.genome.failures.length) {
      console.error(`Genome failures: ${results.genome.failures.length}`);
    }
    if (results.attributes.failures.length) {
      console.error(
        `Attribute failures: ${results.attributes.failures.length}`,
      );
    }
    process.exit(1);
  }

  console.log("Example genome selection and decoded result:");
  console.log(JSON.stringify(results.genome.sampleSuccess, null, 2));

  console.log("Example attributes selection and decoded result:");
  console.log(JSON.stringify(results.attributes.sampleSuccess, null, 2));

  process.exit(0);
}
