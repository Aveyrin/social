import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { padHex, stringToHex, zeroAddress } from "viem";

describe("AveyrinGenesis", async () => {
  const { viem } = await network.connect();
  const genome = padHex(stringToHex("genome"), { size: 32 });
  const attributes = padHex(stringToHex("attributes"), { size: 32 });
  const part1 = padHex(stringToHex("contact"), { size: 32 });
  const part2 = `0x${"00".repeat(16)}` as const;
  const zero32 = `0x${"00".repeat(32)}` as const;

  async function deploy() {
    const feed = await viem.deployContract("MockAggregator", [100_000_000n]);
    return viem.deployContract("AveyrinGenesis", [feed.address]);
  }

  it("initializes the owner and default fee", async () => {
    const [owner] = await viem.getWalletClients();
    const genesis = await deploy();
    assert.equal((await genesis.read.aveyrin()).toLowerCase(), owner.account.address.toLowerCase());
    assert.equal(await genesis.read.usdFee(), 3n);
  });

  it("allows only the owner to change the fee", async () => {
    const [, other] = await viem.getWalletClients();
    const genesis = await deploy();
    await assert.rejects(genesis.write.setUsdFee([9n], { account: other.account }), /Not owner/);
    await genesis.write.setUsdFee([9n]);
    assert.equal(await genesis.read.usdFee(), 9n);
  });

  it("creates and indexes a bank and rejects duplicate or empty IDs", async () => {
    const genesis = await deploy();
    assert.equal(await genesis.read.bankIDLoc([genome]), zeroAddress);
    await assert.rejects(genesis.write.createHashBank([genome, zero32, part2, attributes]), /Invalid ID/);
    await genesis.write.createHashBank([genome, part1, part2, attributes]);
    const address = await genesis.read.bankIDLoc([genome]);
    assert.notEqual(address, zeroAddress);
    const record = await genesis.read.getRecord([0n]);
    assert.equal(record.hashCode, genome);
    assert.equal(record.bankAddy.toLowerCase(), address.toLowerCase());
    await assert.rejects(genesis.write.createHashBank([genome, part1, part2, attributes]), /Hash Bank already exists/);
  });
});
