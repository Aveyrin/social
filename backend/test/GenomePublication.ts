import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { zeroAddress } from "viem";
import { readFile } from "node:fs/promises";
import { genomePublicationAbi, genomePublicationBytecode } from "../../app/social_frontend/src/utils/genomePublicationArtifact.js";
import {
  DEFAULT_SCHEMA,
  encodeFields,
  genomeBankLayout,
  validatePublicationSchema,
} from "../../app/social_frontend/src/schema/publication.js";
import {
  collectGenomeBankProfileIds,
  type GenomeBankReader,
} from "../../app/social_frontend/src/utils/discovery/genomeBankSearch.js";

describe("GenomePublication", async () => {
  const { viem } = await network.connect();
  const schema = validatePublicationSchema({
    version: 3,
    geohash: true,
    hometown: false,
    discoveryIndex: "genome-banks-v2",
    genome: [
      { key: "sex", type: "single", options: ["Female", "Male"] },
      { key: "interests", type: "multi", options: ["Art", "Music"] },
    ],
    attributes: [
      { key: "hobby", type: "multi", options: ["Reading", "Hiking"] },
    ],
  }).schema;

  it("indexes genome banks once and finds profiles by partial genome or attribute choices", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const layout = genomeBankLayout(schema);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(schema), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, true, false,
    ]);
    const female = encodeFields(schema.genome, { sex: ["Female"], interests: ["Art", "Music"] }, "dpz");
    const male = encodeFields(schema.genome, { sex: ["Male"], interests: ["Music"] }, "9q8");
    const reading = encodeFields(schema.attributes, { hobby: ["Reading"] });
    const hiking = encodeFields(schema.attributes, { hobby: ["Hiking"] });
    await publication.write.publish([female, reading, "a", ""]);
    await publication.write.publish([female, hiking, "b", ""]);
    await publication.write.publish([male, reading, "c", ""]);

    assert.deepEqual((await publication.read.choiceBankPage([0, 0, 0, 0n, 25n]))[0], [female]);
    assert.deepEqual((await publication.read.choiceBankPage([0, 1, 1, 0n, 25n]))[0], [female, male]);
    assert.deepEqual((await publication.read.attributeProfilePage([0, 0, 0, 0n, 25n]))[0], [0n, 2n]);
    assert.deepEqual((await publication.read.bankProfilePage([female, 0n, 1n])), [[0n], true]);
    assert.deepEqual((await publication.read.bankProfilePage([female, 1n, 1n])), [[1n], false]);
    const location = Number(BigInt(female) >> BigInt(layout.genome.bits - 16));
    assert.deepEqual((await publication.read.locationBankPage([location, 0n, 25n]))[0], [female]);
    assert.equal(await publication.read.profileCount(), 3n);
    assert.equal((await publication.read.getProfile([1n])).contact, "b");
    await assert.rejects(publication.read.choiceBankPage([0, 0, 2, 0n, 25n]), /Invalid choice/);
    await assert.rejects(publication.read.bankProfilePage([female, 0n, 0n]), /Invalid page size/);

    const reader: GenomeBankReader = {
      choiceBanks: (group, field, option, offset) => publication.read.choiceBankPage([group, field, option, offset, 1n]),
      locationBanks: (location, offset) => publication.read.locationBankPage([location, offset, 1n]),
      bankProfiles: (genome, offset) => publication.read.bankProfilePage([genome, offset, 1n]),
      attributeProfiles: (field, option, location, offset) =>
        publication.read.attributeProfilePage([field, option, location, offset, 1n]),
    };
    const search = (genome: Record<string, string[]>, attributes: Record<string, string[]>, geo = "") =>
      collectGenomeBankProfileIds(reader, schema, { genome, attributes }, geo, () => true);
    assert.deepEqual(await search({ sex: ["Female"] }, {}), [1n, 0n]);
    assert.deepEqual(await search({}, { hobby: ["Reading"] }), [2n, 0n]);
    assert.deepEqual(await search({}, { hobby: ["Reading"] }, "dpz"), [0n]);
    assert.deepEqual(await search({ sex: ["Female"] }, { hobby: ["Reading"] }), [2n, 1n, 0n]);
    assert.deepEqual(await search({ interests: ["Music"] }, {}, "dpz"), [1n, 0n]);
    assert.deepEqual(await search({ sex: ["Female"] }, {}, "9q8"), []);
    assert.deepEqual(await search({}, {}, "dpz"), [1n, 0n]);
    assert.deepEqual(await search({}, {}, "invalid"), []);
    assert.equal(await search({}, {}), null);
  });

  it("rejects malformed indexed data without recording a profile", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const layout = genomeBankLayout(schema);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(schema), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, true, false,
    ]);
    const invalid = `0x${(3n << BigInt(layout.genome.fields[0].shift)).toString(16).padStart(64, "0")}` as const;
    await assert.rejects(publication.write.publish([invalid, encodeFields(schema.attributes, {}), "x", ""]), /Invalid indexed value/);
    assert.equal(await publication.read.profileCount(), 0n);
    assert.deepEqual((await publication.read.bankPage([0n, 25n]))[0], []);
  });

  it("pages sparse attribute matches across bitmap words and intersects location", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const layout = genomeBankLayout(schema);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(schema), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, true, false,
    ]);
    const genome = encodeFields(schema.genome, {}, "dpz");
    const other = encodeFields(schema.genome, {}, "9q8");
    const selected = encodeFields(schema.attributes, { hobby: ["Reading"] });
    const empty = encodeFields(schema.attributes, {});
    for (let i = 0; i < 260; i++) {
      await publication.write.publish([
        i === 256 ? other : genome,
        i === 259 ? encodeFields(schema.attributes, { hobby: ["Reading", "Hiking"] })
          : [0, 255, 256].includes(i) ? selected : empty,
        "test",
        "",
      ]);
    }
    const location = Number(BigInt(genome) >> BigInt(layout.genome.bits - 16));
    const first = await publication.read.attributeProfilePage([0, 0, location, 0n, 1n]);
    assert.deepEqual(first, [[0n], true, 1n]);
    const second = await publication.read.attributeProfilePage([0, 0, location, first[2], 1n]);
    assert.deepEqual(second, [[255n], true, 256n]);
    const third = await publication.read.attributeProfilePage([0, 0, location, second[2], 1n]);
    assert.deepEqual(third, [[259n], false, 260n]);
    const unrestricted = await publication.read.attributeProfilePage([0, 0, 0, 0n, 100n]);
    assert.deepEqual(unrestricted, [[0n, 255n], true, 256n]);
    assert.deepEqual((await publication.read.attributeProfilePage([0, 0, 0, unrestricted[2], 100n]))[0], [256n, 259n]);
    const sparse = await publication.read.attributeProfilePage([0, 1, 0, 0n, 100n]);
    assert.deepEqual(sparse, [[], true, 256n]);
    assert.deepEqual((await publication.read.attributeProfilePage([0, 1, 0, sparse[2], 100n]))[0], [259n]);
  });

  it("finds sparse genome matches beyond the scan limit without fetching unrelated profiles", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const options = Array.from({ length: 260 }, (_, i) => `choice${i}`);
    const current = validatePublicationSchema({
      version: 3, geohash: false, hometown: false, discoveryIndex: "genome-banks-v2",
      genome: [{ key: "choice", type: "single", options }], attributes: [],
    }).schema;
    const layout = genomeBankLayout(current);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(current), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, false, false,
    ]);
    const empty = encodeFields([], {});
    for (const option of options) {
      await publication.write.publish([encodeFields(current.genome, { choice: [option] }), empty, "test", ""]);
    }
    const first = await publication.read.choiceBankPage([0, 0, 259, 0n, 100n]);
    assert.deepEqual(first, [[], true, 256n]);
    const second = await publication.read.choiceBankPage([0, 0, 259, first[2], 100n]);
    assert.deepEqual(second, [[encodeFields(current.genome, { choice: [options[259]] })], false, 260n]);
    const reader: GenomeBankReader = {
      choiceBanks: (group, field, option, offset) => publication.read.choiceBankPage([group, field, option, offset, 100n]),
      locationBanks: (location, offset) => publication.read.locationBankPage([location, offset, 100n]),
      bankProfiles: (genome, offset) => publication.read.bankProfilePage([genome, offset, 100n]),
      attributeProfiles: (field, option, location, offset) =>
        publication.read.attributeProfilePage([field, option, location, offset, 100n]),
    };
    assert.deepEqual(await collectGenomeBankProfileIds(
      reader, current, { genome: { choice: [options[259]] }, attributes: {} }, "", () => true,
    ), [259n]);
  });

  it("deploys with the full default schema and indexes its published choices", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const current = validatePublicationSchema(DEFAULT_SCHEMA).schema;
    const layout = genomeBankLayout(current);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(current), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, current.geohash, current.hometown === true,
    ]);
    const genome = encodeFields(current.genome, { sex: ["Female"] }, "dpz");
    const attributes = encodeFields(current.attributes, {}, "");
    await publication.write.publish([genome, attributes, "test", ""]);
    const field = current.genome.findIndex((item) => item.key === "sex");
    assert.deepEqual((await publication.read.choiceBankPage([0, field, 0, 0n, 25n]))[0], [genome]);
  });

  it("estimates and publishes every allowed choice in the default schema", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const current = validatePublicationSchema(DEFAULT_SCHEMA).schema;
    const layout = genomeBankLayout(current);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(current), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, current.geohash, current.hometown === true,
    ]);
    const emptyGenome = encodeFields(current.genome, {}, "");
    const emptyAttributes = encodeFields(current.attributes, {}, "");
    await publication.write.publish([emptyGenome, emptyAttributes, "first", ""]);
    const allChoices = (categories: typeof current.genome) => Object.fromEntries(
      categories.map((category) => [category.key, category.type === "multi" ? category.options : [category.options[0]]]),
    );
    const genome = encodeFields(current.genome, allChoices(current.genome), "dpz");
    const attributes = encodeFields(current.attributes, allChoices(current.attributes), "gcp");
    const publicClient = await viem.getPublicClient();
    const hash = await publication.write.publish([genome, attributes, "all", ""]);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    assert.ok(receipt.gasUsed < 2_000_000n, `Profile used ${receipt.gasUsed} gas`);
    assert.equal(await publication.read.profileCount(), 2n);
  });

  it("indexes maximum-width schemas and single-choice fields above 256 options", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const options = Array.from({ length: 256 }, (_, i) => `choice${i}`);
    const many = Array.from({ length: 512 }, (_, i) => `option${i}`);
    const full = validatePublicationSchema({
      version: 3, geohash: false, hometown: false, discoveryIndex: "genome-banks-v2",
      genome: [{ key: "all", type: "multi", options }],
      attributes: [{ key: "many", type: "single", options: many }],
    }).schema;
    const layout = genomeBankLayout(full);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(full), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, false, false,
    ]);
    const genome = encodeFields(full.genome, { all: options });
    const attributes = encodeFields(full.attributes, { many: [many[511]] });
    await publication.write.publish([genome, attributes, "test", ""]);
    assert.deepEqual((await publication.read.choiceBankPage([0, 0, 255, 0n, 25n]))[0], [genome]);
    assert.deepEqual((await publication.read.attributeProfilePage([0, 511, 0, 0n, 25n]))[0], [0n]);
    assert.deepEqual((await publication.read.attributeProfilePage([0, 255, 0, 0n, 25n]))[0], []);
  });

  it("automatically estimates a profile with the maximum number of fields", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const categories = (prefix: string) => [
      ...Array.from({ length: 99 }, (_, i) => ({ key: `${prefix}${i}`, type: "single", options: ["yes"] })),
      { key: `${prefix}multi`, type: "multi", options: Array.from({ length: 157 }, (_, i) => i.toString(36)) },
    ];
    const full = validatePublicationSchema({
      version: 3, geohash: false, hometown: false, discoveryIndex: "genome-banks-v2",
      genome: categories("g"), attributes: categories("a"),
    }).schema;
    const layout = genomeBankLayout(full);
    const publication = await viem.deployContract("GenomePublication", [
      JSON.stringify(full), 0n, feed.address, 3600n, zeroAddress,
      layout.genome.fields, layout.attributes.fields, layout.genome.bits,
      layout.attributes.bits, false, false,
    ]);
    const all = (fields: typeof full.genome) => Object.fromEntries(fields.map((field) => [field.key, field.options]));
    const genome = encodeFields(full.genome, all(full.genome));
    const attributes = encodeFields(full.attributes, all(full.attributes));
    const hash = await publication.write.publish([genome, attributes, "test", ""]);
    const receipt = await (await viem.getPublicClient()).waitForTransactionReceipt({ hash });
    assert.ok(receipt.gasUsed < 6_000_000n, `Profile used ${receipt.gasUsed} gas`);
    assert.deepEqual((await publication.read.choiceBankPage([0, 99, 156, 0n, 25n]))[0], [genome]);
    assert.deepEqual((await publication.read.attributeProfilePage([99, 156, 0, 0n, 25n]))[0], [0n]);
  });

  it("handles sparse index pages and rejects non-advancing cursors", async () => {
    const reader: GenomeBankReader = {
      choiceBanks: async () => [[], false],
      locationBanks: async () => [[], false],
      bankProfiles: async () => [[], false],
      attributeProfiles: async (_field, _option, _location, offset) =>
        offset === 0n ? [[], true, 256n] : [[4n], false, 257n],
    };
    const filters = { genome: {}, attributes: { hobby: ["Reading"] } };
    assert.deepEqual(await collectGenomeBankProfileIds(reader, schema, filters, "", () => true), [4n]);
    reader.attributeProfiles = async () => [[], true, 0n];
    await assert.rejects(collectGenomeBankProfileIds(reader, schema, filters, "", () => true), /Invalid index page cursor/);
  });

  it("exports the compiled indexed contract used by the frontend", async () => {
    const artifact = JSON.parse(await readFile(
      new URL("../artifacts/contracts/GenomePublication.sol/GenomePublication.json", import.meta.url), "utf8",
    ));
    assert.equal(genomePublicationBytecode, artifact.bytecode);
    assert.deepEqual(genomePublicationAbi, artifact.abi);
  });
});
