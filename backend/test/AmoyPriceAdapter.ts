import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFile } from "node:fs/promises";
import { network } from "hardhat";
import { zeroAddress } from "viem";
import { amoyAdapterAbi, amoyAdapterBytecode } from "../../app/social_frontend/src/utils/amoyAdapterArtifact.js";

describe("AmoyPriceAdapter", async () => {
  const { viem, provider } = await network.connect();
  const client = await viem.getPublicClient();

  async function deploy() {
    const usd = await viem.deployContract("MockVariableAggregator", [8, 800_000_000n]);
    const pol = await viem.deployContract("MockVariableAggregator", [18, 100n * 10n ** 18n]);
    const adapter = await viem.deployContract("AmoyPriceAdapter", [usd.address, pol.address, 7200n]);
    return { usd, pol, adapter };
  }

  it("derives POL/USD and supports publication fees and profiles", async () => {
    const { usd, pol, adapter } = await deploy();
    assert.equal(await adapter.read.decimals(), 8);
    assert.equal((await adapter.read.latestRoundData())[1], 8_000_000n);
    const publication = await viem.deployContract("AveyrinPublication", ["{}", 100n, adapter.address, 7200n, zeroAddress]);
    assert.equal(await publication.read.publicationFee(), 12_500_000_000_000_000_000n);
    const block = await client.getBlock();
    await pol.write.setRound([1n, 200n * 10n ** 18n, block.timestamp, 1n]);
    assert.equal((await adapter.read.latestRoundData())[1], 4_000_000n);
    const zero = `0x${"00".repeat(32)}` as const;
    await publication.write.publish([zero, zero, "test.01", ""], { value: await publication.read.publicationFee() });
    assert.equal((await publication.read.getProfile([0n])).contact, "test.01");
    await usd.write.setRound([1n, 0n, block.timestamp, 1n]);
    await assert.rejects(publication.read.publicationFee(), /Invalid or stale source/);
  });

  it("rejects stale, future and incomplete source rounds", async () => {
    const { usd, pol, adapter } = await deploy();
    const now = (await client.getBlock()).timestamp;
    await usd.write.setRound([2n, 800_000_000n, now, 1n]);
    await assert.rejects(adapter.read.latestRoundData(), /Invalid or stale source/);
    await usd.write.setRound([1n, 800_000_000n, now + 100n, 1n]);
    await assert.rejects(adapter.read.latestRoundData(), /Invalid or stale source/);
    await usd.write.setRound([1n, 800_000_000n, now, 1n]);
    await provider.request({ method: "evm_increaseTime", params: [7201] });
    await provider.request({ method: "evm_mine" });
    await pol.write.setRound([1n, 100n * 10n ** 18n, (await client.getBlock()).timestamp, 1n]);
    await assert.rejects(adapter.read.latestRoundData(), /Invalid or stale source/);
  });

  it("exports the compiled adapter used by the frontend", async () => {
    const artifact = JSON.parse(await readFile(new URL("../artifacts/contracts/AmoyPriceAdapter.sol/AmoyPriceAdapter.json", import.meta.url), "utf8"));
    assert.deepEqual(amoyAdapterAbi, artifact.abi);
    assert.equal(amoyAdapterBytecode, artifact.bytecode);
  });
});
