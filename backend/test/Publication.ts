import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { padHex, stringToHex, zeroAddress } from "viem";
import { readFile } from "node:fs/promises";
import { DEFAULT_SCHEMA, decodeFields, encodeFields, validatePublicationSchema } from "../../app/social_frontend/src/schema/publication.js";
import { publicationAbi, publicationBytecode } from "../../app/social_frontend/src/utils/publicationArtifact.js";

describe("AveyrinPublication", async () => {
  const { viem, provider } = await network.connect();
  const client = await viem.getPublicClient();

  it("converts USD to native currency, refunds excess and reads the profile", async () => {
    const [owner, author] = await viem.getWalletClients();
    const feed = await viem.deployContract("MockAggregator", [200_000_000_000n]);
    const publication = await viem.deployContract("AveyrinPublication", [
      '{"version":1}',
      100n, feed.address, 3600n, zeroAddress,
    ]);
    const quote = await publication.read.publicationFee();
    assert.equal(quote, 500_000_000_000_000n);
    const before = await client.getBalance({ address: owner.account.address });
    const genome = padHex(stringToHex("genome"), { size: 32 });
    const attributes = padHex(stringToHex("attributes"), { size: 32 });

    await publication.write.publish(
      [genome, attributes, "example.01", "https://example.com/photo.jpg"],
      { account: author.account, value: quote + 123n },
    );

    assert.equal(await publication.read.schema(), '{"version":1}');
    assert.equal(await publication.read.profileCount(), 1n);
    const profile = await publication.read.getProfile([0n]);
    assert.equal(profile.genome, genome);
    assert.equal(profile.attributes, attributes);
    assert.equal(profile.contact, "example.01");
    assert.equal(profile.photoUrl, "https://example.com/photo.jpg");
    assert.equal(profile.author.toLowerCase(), author.account.address.toLowerCase());
    assert.equal(await client.getBalance({ address: owner.account.address }), before + quote);
    await feed.write.setAnswer([100_000_000_000n]);
    assert.equal(await publication.read.publicationFee(), quote * 2n);
  });

  it("rejects incorrect fees and invalid profile fields", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const publication = await viem.deployContract("AveyrinPublication", ["{}", 1n, feed.address, 3600n, zeroAddress]);
    const fee = await publication.read.publicationFee();
    const zero = `0x${"00".repeat(32)}` as const;
    await assert.rejects(publication.write.publish([zero, zero, "id", ""], { value: 0n }), /Insufficient publication fee/);
    await assert.rejects(publication.write.publish([zero, zero, "", ""], { value: fee }), /Invalid contact/);
    await assert.rejects(publication.write.publish([zero, zero, "id", "x".repeat(2049)], { value: fee }), /Photo URL too long/);
    assert.equal(await publication.read.profileCount(), 0n);
    await feed.write.setAnswer([0n]);
    await assert.rejects(publication.read.publicationFee(), /Invalid or stale price/);
  });

  it("rejects an empty schema", async () => {
    await assert.rejects(viem.deployContract("AveyrinPublication", ["", 0n, zeroAddress, 3600n, zeroAddress]), /Empty schema/);
  });

  it("rounds up and blocks stale prices and sequencer outages", async () => {
    const feed = await viem.deployContract("MockAggregator", [300_000_000n]);
    const sequencer = await viem.deployContract("MockAggregator", [1n]);
    const publication = await viem.deployContract("AveyrinPublication", ["{}", 1n, feed.address, 3600n, sequencer.address]);
    await assert.rejects(publication.read.publicationFee(), /Sequencer unavailable/);
    await sequencer.write.setAnswer([0n]);
    await assert.rejects(publication.read.publicationFee(), /Sequencer unavailable/);
    await provider.request({ method: "evm_increaseTime", params: [3601] });
    await provider.request({ method: "evm_mine" });
    await feed.write.setAnswer([300_000_000n]);
    assert.equal(await publication.read.publicationFee(), 3_333_333_333_333_334n);
    await provider.request({ method: "evm_increaseTime", params: [3601] });
    await provider.request({ method: "evm_mine" });
    await assert.rejects(publication.read.publicationFee(), /Invalid or stale price/);
  });

  it("does not record a profile when the fee recipient rejects payment", async () => {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const owner = await viem.deployContract("RejectingPublicationOwner", [feed.address]);
    const publication = await viem.getContractAt("AveyrinPublication", await owner.read.publication());
    const zero = `0x${"00".repeat(32)}` as const;
    await assert.rejects(publication.write.publish([zero, zero, "id", ""], { value: await publication.read.publicationFee() }), /Fee transfer failed/);
    assert.equal(await publication.read.profileCount(), 0n);
  });

  it("uses the current frontend artifact and round-trips the default schema", async () => {
    const artifact = JSON.parse(await readFile(
      new URL("../artifacts/contracts/AveyrinPublication.sol/AveyrinPublication.json", import.meta.url),
      "utf8",
    ));
    assert.equal(publicationBytecode, artifact.bytecode);
    assert.deepEqual(publicationAbi, artifact.abi);

    const { schema } = validatePublicationSchema(DEFAULT_SCHEMA);
    const feed = await viem.deployContract("MockAggregator", [200_000_000_000n]);
    const contract = await viem.deployContract("AveyrinPublication", [JSON.stringify(schema), 0n, feed.address, 3600n, zeroAddress]);
    const genome = encodeFields(schema.genome, { type: ["Social"], sex: ["Female"] }, "dpz");
    const attributes = encodeFields(schema.attributes, { pronouns: ["They/them"] }, "gcp");
    await contract.write.publish([genome, attributes, "example.01", "https://example.com/image.jpg"]);
    const profile = await client.readContract({
      address: contract.address, abi: publicationAbi, functionName: "getProfile", args: [0n],
    });
    assert.equal(decodeFields(schema.genome, profile.genome, true).geohash, "dpz");
    assert.deepEqual(decodeFields(schema.genome, profile.genome, true).selections.sex, ["Female"]);
    assert.deepEqual(decodeFields(schema.attributes, profile.attributes, true).selections.pronouns, ["They/them"]);
    assert.equal(decodeFields(schema.attributes, profile.attributes, true).geohash, "gcp");
    assert.equal(profile.photoUrl, "https://example.com/image.jpg");
  });
});
