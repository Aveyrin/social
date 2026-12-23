import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SCHEMA,
  decodeFields,
  decodeProfileSelections,
  encodeFields,
  matchesProfileSelections,
  reconcileSelections,
  toggleSelection,
  validatePublicationSchema,
} from "../src/schema/publication";
import { GENOME_SCHEMA } from "../src/schema/genome_schema";
import { ATTRIBUTES_SCHEMA } from "../src/schema/attributes_schema";
import {
  contactValidationError,
  draftProfile,
  formatPublicContact,
} from "../src/utils/profile";
import { encodeAttributes } from "../src/utils/hashables/encode";
import { decodeSchemaHash } from "../src/utils/hashables/decode";
import {
  appendChecksum,
  base64ToBits,
  bitsToBase64,
  verifyChecksum,
} from "../src/utils/hashables/converters";

describe("publication schema", () => {
  it("fits and round trips optional selections and a geohash", () => {
    const { schema, genomeBits, attributeBits } =
      validatePublicationSchema(DEFAULT_SCHEMA);
    assert.ok(genomeBits <= 256 && attributeBits <= 256);
    const selections = { type: ["Social"], sex: ["Male"] };
    const encoded = encodeFields(schema.genome, selections, "dpz");
    const decoded = decodeFields(schema.genome, encoded, true);
    assert.equal(decoded.geohash, "dpz");
    assert.deepEqual(decoded.selections.type, ["Social"]);
    assert.deepEqual(decoded.selections.sex, ["Male"]);
    assert.deepEqual(decoded.selections.age, []);
  });

  it("retains all legacy categories and their unique options", () => {
    for (const [legacy, current] of [
      [GENOME_SCHEMA, DEFAULT_SCHEMA.genome],
      [ATTRIBUTES_SCHEMA, DEFAULT_SCHEMA.attributes],
    ] as const) {
      for (const category of legacy) {
        const found = current.find((item) => item.key === category.key);
        if (legacy === ATTRIBUTES_SCHEMA && category.key === "photoLoc") {
          assert.equal(found, undefined);
          continue;
        }
        assert.ok(found, `Missing ${category.key}`);
        if (legacy === GENOME_SCHEMA && category.key === "sex") continue;
        assert.deepEqual(found.options, [...new Set(category.options)]);
      }
    }
  });

  it("preserves the reserved bit in legacy attribute records", () => {
    const selections = Object.fromEntries(
      ATTRIBUTES_SCHEMA.map((category) => [
        category.key,
        category.type === "single" ? [category.options[0]] : [],
      ]),
    );
    selections.photoLoc = ["Flickr"];
    const encoded = encodeAttributes(selections);
    const { ok, data } = verifyChecksum(base64ToBits(encoded));
    assert.ok(ok);
    assert.equal(data[1], "0");
    for (const bit of ["0", "1"]) {
      const historical = bitsToBase64(
        appendChecksum(data[0] + bit + data.slice(2)),
      );
      assert.deepEqual(
        decodeSchemaHash(historical, ATTRIBUTES_SCHEMA).chips.photoLoc,
        ["Flickr"],
      );
    }
  });

  it("round trips a hometown independently of the searchable genome and supports old schemas", () => {
    const { schema, attributeBits } = validatePublicationSchema(DEFAULT_SCHEMA);
    const genome = encodeFields(schema.genome, {}, "dpz");
    const attributes = encodeFields(
      schema.attributes,
      { pronouns: ["They/them"] },
      "gcp",
    );
    const decoded = decodeProfileSelections(schema, genome, attributes);
    assert.equal(decoded.geohash, "dpz");
    assert.equal(decoded.hometown, "gcp");
    assert.deepEqual(decoded.attributes.pronouns, ["They/them"]);
    assert.equal(
      attributeBits,
      validatePublicationSchema({ ...schema, hometown: false }).attributeBits +
        16,
    );
    const legacy = validatePublicationSchema({
      ...schema,
      version: 2,
      hometown: undefined,
    }).schema;
    const legacyAttributes = encodeFields(legacy.attributes, {
      pronouns: ["They/them"],
    });
    assert.deepEqual(
      decodeProfileSelections(legacy, genome, legacyAttributes).attributes
        .pronouns,
      ["They/them"],
    );
    assert.throws(
      () => encodeFields(schema.attributes, {}, "invalid"),
      /Geohash/,
    );
    assert.throws(
      () => validatePublicationSchema({ ...schema, version: 2 }),
      /location settings/,
    );
    assert.throws(
      () => validatePublicationSchema({ ...schema, hometown: undefined }),
      /location settings/,
    );
  });

  it("encodes optional female and male choices without reinterpreting older sex flags", () => {
    const sex = DEFAULT_SCHEMA.genome.find(
      (category) => category.key === "sex",
    );
    assert.ok(sex);
    const schema = {
      version: 2,
      geohash: false,
      genome: [sex],
      attributes: [],
    };
    assert.equal(validatePublicationSchema(schema).genomeBits, 2);
    const answers = [[], ["Female"], ["Male"]];
    const encodings = answers.map((value) =>
      encodeFields([sex], { sex: value }),
    );
    assert.equal(new Set(encodings).size, 3);
    answers.forEach((value, index) => {
      assert.deepEqual(
        decodeFields([sex], encodings[index]).selections.sex,
        value,
      );
    });

    const oldSex = { key: "sex", type: "multi" as const, options: ["Sex"] };
    assert.equal(
      validatePublicationSchema({ ...schema, genome: [oldSex] }).genomeBits,
      1,
    );
    for (const value of [[], ["Sex"]]) {
      assert.deepEqual(
        decodeFields([oldSex], encodeFields([oldSex], { sex: value }))
          .selections.sex,
        value,
      );
    }
  });

  it("rejects oversized and ambiguous definitions", () => {
    const options = Array.from({ length: 128 }, (_, i) => `option${i}`);
    assert.throws(
      () =>
        validatePublicationSchema({
          version: 2,
          geohash: true,
          genome: [
            { key: "a", type: "multi", options },
            { key: "b", type: "multi", options },
          ],
          attributes: [],
        }),
      /exceeds bytes32/,
    );
    assert.throws(
      () =>
        validatePublicationSchema({
          version: 2,
          geohash: false,
          genome: [{ key: "a", type: "single", options: ["same", "same"] }],
          attributes: [],
        }),
      /duplicate options/,
    );
  });

  it("preserves OpenMoji choices in the on-chain schema without changing encoded answers", () => {
    const category = {
      key: "hobby",
      type: "single" as const,
      options: ["Art", "Music"],
      emojis: ["1F3A8", "1F3B5"],
    };
    const input = {
      version: 2,
      geohash: false,
      genome: [category],
      attributes: [],
    };
    const validated = validatePublicationSchema(
      JSON.parse(JSON.stringify(input)),
    ).schema;
    assert.deepEqual(validated.genome[0].emojis, category.emojis);
    const encoded = encodeFields(validated.genome, { hobby: ["Music"] });
    assert.deepEqual(decodeFields(validated.genome, encoded).selections.hobby, [
      "Music",
    ]);
    assert.throws(
      () =>
        validatePublicationSchema({
          ...input,
          genome: [{ ...category, emojis: ["1F3A8"] }],
        }),
      /Invalid OpenMoji/,
    );
    assert.throws(
      () =>
        validatePublicationSchema({
          ...input,
          genome: [{ ...category, emojis: ["../x", ""] }],
        }),
      /Invalid OpenMoji/,
    );
  });

  it("preserves an optional publication name and rejects invalid names", () => {
    assert.equal(
      validatePublicationSchema(DEFAULT_SCHEMA).schema.publicationName,
      undefined,
    );
    assert.equal(
      validatePublicationSchema({
        ...DEFAULT_SCHEMA,
        publicationName: "Artemis",
      }).schema.publicationName,
      "Artemis",
    );
    for (const publicationName of ["", " Artemis ", "é".repeat(65)]) {
      assert.throws(
        () => validatePublicationSchema({ ...DEFAULT_SCHEMA, publicationName }),
        /Publication name/,
      );
    }
  });

  it("formats a chosen contact platform without changing older contact strings", () => {
    assert.equal(
      formatPublicContact("Signal", "  river.42 "),
      "Signal: river.42",
    );
    assert.equal(formatPublicContact("Discord", ""), "");
    const preview = draftProfile(DEFAULT_SCHEMA, {}, {}, "", "old-contact", "");
    assert.equal(preview.contact, "old-contact");
  });

  it("validates Signal usernames without applying Signal rules to other platforms", () => {
    for (const username of [
      "river.42",
      "River_1.02",
      "_name.100",
      "name.18446744073709551615",
    ]) {
      assert.equal(contactValidationError("Signal", username), "", username);
    }
    for (const username of [
      "ab.42",
      "1river.42",
      "river",
      "river.0",
      "river.00",
      "river.001",
      "river.18446744073709551616",
      "river name.42",
    ]) {
      assert.match(
        contactValidationError("Signal", username),
        /Signal username/,
        username,
      );
    }
    assert.equal(contactValidationError("Instagram", "river"), "");
    assert.match(contactValidationError("Discord", ""), /Enter your username/);
    assert.match(
      contactValidationError("Discord", "é".repeat(64)),
      /128 UTF-8 bytes/,
    );
  });

  it("rejects schemas too large for the publication loader", () => {
    const options = Array.from(
      { length: 512 },
      (_, index) => `${String(index).padStart(3, "0")}${"x".repeat(97)}`,
    );
    const input = {
      version: 2,
      geohash: false,
      genome: [{ key: "a", type: "single", options }],
      attributes: [{ key: "b", type: "single", options }],
    };
    assert.throws(
      () => validatePublicationSchema(input),
      /schema is too large/,
    );
  });

  it("rejects invalid selections and malformed encodings", () => {
    const category = [
      { key: "x", type: "single" as const, options: ["a", "b"] },
    ];
    assert.throws(
      () => encodeFields(category, { x: ["unknown"] }),
      /Invalid selection/,
    );
    assert.throws(() => encodeFields(category, {}, "!!!"), /Geohash/);
    assert.throws(
      () => decodeFields(category, `0x${"ff".repeat(32)}`),
      /exceeds schema width/,
    );
    assert.throws(
      () => decodeFields(category, `0x${"00".repeat(31)}03`),
      /Invalid value/,
    );
  });

  it("preserves valid profile answers when the other encoded field is malformed", () => {
    const genome = encodeFields(
      DEFAULT_SCHEMA.genome,
      { type: ["Artist"] },
      "dpz",
    );
    const attributes = encodeFields(
      DEFAULT_SCHEMA.attributes,
      { languages: ["English"] },
      "",
    );
    const invalid = `0x${"ff".repeat(32)}` as const;
    const badAttributes = decodeProfileSelections(
      DEFAULT_SCHEMA,
      genome,
      invalid,
    );
    assert.equal(badAttributes.geohash, "dpz");
    assert.deepEqual(badAttributes.genome.type, ["Artist"]);
    assert.match(badAttributes.error ?? "", /Cannot decode attributes/);
    const badGenome = decodeProfileSelections(
      DEFAULT_SCHEMA,
      invalid,
      attributes,
    );
    assert.deepEqual(badGenome.attributes.languages, ["English"]);
    assert.match(badGenome.error ?? "", /Cannot decode genome/);
    const both = decodeProfileSelections(DEFAULT_SCHEMA, invalid, invalid);
    assert.match(
      both.error ?? "",
      /Cannot decode genome.*Cannot decode attributes/,
    );
  });

  it("previews selections in their on-chain order and excludes unavailable choices", () => {
    const schema = {
      version: 2 as const,
      geohash: true,
      genome: [
        {
          key: "hobby",
          type: "multi" as const,
          options: ["Art", "Music", "Books"],
        },
      ],
      attributes: [
        {
          key: "language",
          type: "single" as const,
          options: ["English", "French"],
        },
      ],
    };
    const preview = draftProfile(
      schema,
      { hobby: ["Books", "Art", "Unknown"], removed: ["Old"] },
      { language: ["French"] },
      "dpz",
      "  user.example  ",
      "  https://example.com/image.jpg  ",
    );
    assert.deepEqual(preview.genome.hobby, ["Art", "Books"]);
    assert.equal(preview.genome.removed, undefined);
    assert.deepEqual(preview.attributes.language, ["French"]);
    assert.equal(preview.geohash, "dpz");
    assert.equal(preview.contact, "user.example");
    assert.equal(preview.photoUrl, "https://example.com/image.jpg");
    assert.equal(preview.author, undefined);
    assert.equal(
      draftProfile({ ...schema, geohash: false }, {}, {}, "dpz", "", "")
        .geohash,
      "",
    );
  });

  it("toggles visual choices according to each category's selection mode", () => {
    const single = {
      key: "type",
      type: "single" as const,
      options: ["Social", "Artist"],
    };
    const multi = {
      key: "languages",
      type: "multi" as const,
      options: ["English", "French"],
    };
    let values = toggleSelection({}, single, "Social");
    values = toggleSelection(values, single, "Artist");
    assert.deepEqual(values.type, ["Artist"]);
    values = toggleSelection(values, multi, "English");
    values = toggleSelection(values, multi, "French");
    assert.deepEqual(values.languages, ["English", "French"]);
    values = toggleSelection(values, single, "Artist");
    values = toggleSelection(values, multi, "English");
    assert.deepEqual(values, { type: [], languages: ["French"] });
    assert.throws(
      () => toggleSelection(values, single, "Unknown"),
      /Invalid selection/,
    );
  });

  it("preserves compatible drafts and reports selections unavailable in a new schema", () => {
    const categories = [
      { key: "type", type: "single" as const, options: ["Social", "Artist"] },
      { key: "languages", type: "multi" as const, options: ["English"] },
    ];
    const result = reconcileSelections(
      {
        type: ["Social"],
        languages: ["English", "French"],
        removedCategory: ["value"],
      },
      categories,
    );
    assert.deepEqual(
      { ...result.selections },
      { type: ["Social"], languages: ["English"] },
    );
    assert.equal(result.removed, true);
    assert.equal(
      matchesProfileSelections(
        { genome: { type: ["Social"], languages: ["English"] }, attributes: {} },
        { genome: result.selections, attributes: {} },
      ),
      true,
    );
    assert.equal(
      matchesProfileSelections(
        { genome: { type: ["Artist"] }, attributes: {} },
        { genome: result.selections, attributes: {} },
      ),
      false,
    );
  });

  it("matches any selected choice across genome and attributes, or all profiles when none are selected", () => {
    const profile = {
      genome: { type: ["Artist"], languages: ["English"] },
      attributes: { type: ["Social"], pronouns: ["They/them"] },
    };
    assert.equal(matchesProfileSelections(profile, { genome: {}, attributes: {} }), true);
    assert.equal(matchesProfileSelections(profile, { genome: { type: [] }, attributes: { pronouns: [] } }), true);
    assert.equal(matchesProfileSelections(profile, {
      genome: { type: ["Social"], languages: ["English", "French"] },
      attributes: { pronouns: ["She/her"] },
    }), true);
    assert.equal(matchesProfileSelections(profile, {
      genome: { type: ["Social"] },
      attributes: { pronouns: ["They/them"] },
    }), true);
    assert.equal(matchesProfileSelections(profile, {
      genome: { type: ["Social"] },
      attributes: { pronouns: ["She/her"] },
    }), false);
    assert.equal(matchesProfileSelections(profile, {
      genome: {},
      attributes: { type: ["Artist"] },
    }), false);
  });
});

import { existsSync as emojiExists } from "node:fs";
import { DEFAULT_SCHEMA as EMOJI_DEFAULT } from "../src/schema/publication.ts";
it("default schema has valid prefilled OpenMoji codes within size limit", () => {
  const coded = [...EMOJI_DEFAULT.genome, ...EMOJI_DEFAULT.attributes].filter(
    (c) => c.emojis,
  );
  assert.ok(coded.length > 10);
  for (const c of coded)
    for (const code of c.emojis!)
      if (code)
        assert.ok(
          emojiExists(`node_modules/openmoji/color/svg/${code}.svg`),
          code,
        );
  assert.ok(JSON.stringify(EMOJI_DEFAULT).length < 100000);
});
