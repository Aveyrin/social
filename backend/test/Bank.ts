import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { padHex, stringToHex } from "viem";

describe("AveyrinHashBank", async () => {
  const { viem } = await network.connect();
  const client = await viem.getPublicClient();
  const genome = padHex(stringToHex("genome"), { size: 32 });
  const attributes = padHex(stringToHex("attributes"), { size: 32 });
  const part1 = padHex(stringToHex("contact"), { size: 32 });
  const part2 = `0x${"00".repeat(16)}` as const;
  const zero32 = `0x${"00".repeat(32)}` as const;

  async function deploy() {
    const [owner, author] = await viem.getWalletClients();
    const genesis = await viem.deployContract("MockGenesis");
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    const bank = await viem.deployContract("AveyrinHashBank", [
      genesis.address, owner.account.address, feed.address, genome,
      1_774_026_360n, attributes, part1, part2,
    ]);
    return { owner, author, genesis, feed, bank };
  }

  it("stores the initial entry and computes the required fee", async () => {
    const { bank } = await deploy();
    const entry = await bank.read.entries([0n]);
    assert.equal(entry[0], 1_774_026_360n);
    assert.equal(entry[1], attributes);
    assert.equal(entry[2].part1, part1);
    assert.equal(await bank.read.getRequiredFee(), 10n ** 18n);
  });

  it("records paid entries, transfers the fee and refunds excess", async () => {
    const { bank, owner, author } = await deploy();
    const fee = await bank.read.getRequiredFee();
    const before = await client.getBalance({ address: owner.account.address });
    await bank.write.addEntry([attributes, part1, part2], { account: author.account, value: fee + 42n });
    assert.equal(await client.getBalance({ address: owner.account.address }), before + fee);
    assert.equal(await client.getBalance({ address: bank.address }), 0n);
    const entry = await bank.read.entries([1n]);
    assert.equal(entry[2].part1, part1);
  });

  it("rejects insufficient fees, empty IDs and invalid oracle prices", async () => {
    const { bank, feed } = await deploy();
    await assert.rejects(bank.write.addEntry([attributes, part1, part2], { value: 0n }), /Insufficient fee/);
    await assert.rejects(bank.write.addEntry([attributes, zero32, part2], { value: 10n ** 18n }), /Invalid ID/);
    await feed.write.setAnswer([0n]);
    await assert.rejects(bank.read.getRequiredFee(), /Invalid price/);
  });
});
