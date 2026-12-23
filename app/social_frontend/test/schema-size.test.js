import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  validateSchemaFitsInBytes32,
  validateSchemaSize,
} from "../src/utils/validator/schema_size_validation.js";
import { appendChecksum, bitsToBase64 } from "../src/utils/hashables/converters.ts";
import { stringToHex } from "viem";

const multi = (length) => ({
  key: "features",
  type: "multi",
  options: Array.from({ length }, (_, index) => `option-${index}`),
});

describe("schema size validation", () => {
  it("counts the prefix, geohash, checksum and encoded characters", () => {
    const result = validateSchemaFitsInBytes32([multi(10)], {
      includeGeohash: true,
    });
    assert.equal(result.bitCount, 26);
    assert.equal(result.encodedBits, 27);
    assert.equal(result.encodedCharacters, 5);
    assert.equal(result.ok, true);
  });

  it("accepts exactly 32 encoded bytes and rejects the next bit", () => {
    assert.equal(validateSchemaFitsInBytes32([multi(190)]).ok, true);
    const tooLarge = validateSchemaFitsInBytes32([multi(191)]);
    assert.equal(tooLarge.encodedCharacters, 33);
    assert.equal(tooLarge.ok, false);

    const atLimit = bitsToBase64(appendChecksum(`1${"0".repeat(190)}`));
    const overLimit = bitsToBase64(appendChecksum(`1${"0".repeat(191)}`));
    assert.equal(atLimit.length, 32);
    assert.equal(overLimit.length, 33);
    assert.doesNotThrow(() => stringToHex(atLimit, { size: 32 }));
    assert.throws(() => stringToHex(overLimit, { size: 32 }));
  });

  it("rejects ambiguous categories and invalid definitions", () => {
    const result = validateSchemaSize([
      { key: "a", type: "single", options: ["only"] },
      { key: "b", type: "multi", options: ["same", "same"] },
      { key: "b", type: "multi", options: [""] },
    ]);
    assert.equal(result.ok, false);
    assert.match(result.errors.join(" "), /at least two options/);
    assert.match(result.errors.join(" "), /duplicate options/);
    assert.match(result.errors.join(" "), /Duplicate category key/);
    assert.match(result.errors.join(" "), /empty or invalid option/);
  });

  it("rejects invalid schema containers and limits", () => {
    assert.throws(() => validateSchemaSize(null), /Schema must be an array/);
    assert.throws(() => validateSchemaSize([], { maxBits: -1 }), /maxBits/);
  });
});
