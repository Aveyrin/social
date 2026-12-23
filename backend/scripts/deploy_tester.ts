import { network, artifacts } from "hardhat";
import hre from "hardhat";

const { networkHelpers } = await hre.network.connect();

async function main() {
  const feedAddress = "0xAB594600376Ec9fD91F8e885dADF0CE036862dE0";

  // Connect to the Running Local hardhat Node
  const { viem, networkName } = await network.connect();

  // Setup Mock Price Feed to simulate Polygon Price Feed

  const mockFeed = await viem.deployContract("MockPriceFeed", [feedAddress]);

  const priceFeedAddress = mockFeed.address;

  // Deploy the Genesis Contract
  const Genesis = await viem.deployContract("AveyrinGenesis", [
    priceFeedAddress,
  ]);

  console.log("AveyrinGenesis deployed at:", Genesis.address);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
