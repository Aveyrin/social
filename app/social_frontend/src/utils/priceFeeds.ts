import { parseAbi, zeroAddress, type Address, type PublicClient } from "viem";
import { amoyAdapterAbi } from "./amoyAdapterArtifact";

type FeedConfig = { priceFeed: Address; maxAge: bigint; sequencerFeed: Address };

export const AMOY_PRICE_SOURCES = {
  linkUsd: "0xc2e2848e28B9fE430Ab44F55a8437a33802a219C",
  linkPol: "0x408D97c89c141e60872C0835e18Dd1E670CD8781",
  maxAge: 7200n,
} as const;

// Verify feed addresses and freshness limits before deployment.
export const PRICE_FEEDS: Record<number, FeedConfig> = {
  137: { priceFeed: "0xAB594600376Ec9fD91F8e885dADF0CE036862dE0", maxAge: 3600n, sequencerFeed: zeroAddress },
  1: { priceFeed: "0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419", maxAge: 7200n, sequencerFeed: zeroAddress },
  11155111: { priceFeed: "0x694AA1769357215DE4FAC081bf1f309aDC325306", maxAge: 7200n, sequencerFeed: zeroAddress },
  8453: { priceFeed: "0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70", maxAge: 3600n, sequencerFeed: "0xBCF85224fc0756B9Fa45aA7892530B47e10b6433" },
  42161: { priceFeed: "0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612", maxAge: 5400n, sequencerFeed: "0xFdB631F5EE196F0ed6FAa767959853A9F217697D" },
  10: { priceFeed: "0x13e3Ee699D1909E989722E753853AE30b17e08c5", maxAge: 3600n, sequencerFeed: "0x371EAD81c9102C9BF4874A9075FFFf170F2Ee389" },
};

const feedAbi = parseAbi([
  "function description() view returns (string)",
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
]);

export async function checkAmoyFeed(client: PublicClient, config: FeedConfig): Promise<void> {
  let description: string;
  let decimals: number;
  let round: readonly [bigint, bigint, bigint, bigint, bigint];
  let timestamp: bigint;
  try {
    [description, decimals, round, { timestamp }] = await Promise.all([
      client.readContract({ address: config.priceFeed, abi: feedAbi, functionName: "description" }),
      client.readContract({ address: config.priceFeed, abi: feedAbi, functionName: "decimals" }),
      client.readContract({ address: config.priceFeed, abi: feedAbi, functionName: "latestRoundData" }),
      client.getBlock(),
    ]);
  } catch (error) {
    throw new Error("Cannot read the Amoy POL/USD feed. Deployment is blocked; verify the feed and RPC before retrying.", { cause: error });
  }

  const pair = description.replace(/\s+/g, "").toUpperCase();
  const [roundId, price, , updatedAt, answeredInRound] = round;
  if ((pair !== "POL/USD" && pair !== "MATIC/USD") || decimals > 18 ||
      roundId === 0n || price <= 0n || updatedAt === 0n || updatedAt > timestamp ||
      timestamp - updatedAt > config.maxAge || answeredInRound < roundId) {
    throw new Error("The Amoy feed is not a fresh POL/USD or MATIC/USD feed. Deployment is blocked; verify the feed and its heartbeat.");
  }
}

export async function checkAmoyAdapter(client: PublicClient, address: Address): Promise<void> {
  let usd: Address;
  let pol: Address;
  let maxAge: bigint;
  try {
    [usd, pol, maxAge] = await Promise.all([
      client.readContract({ address, abi: amoyAdapterAbi, functionName: "linkUsdFeed" }),
      client.readContract({ address, abi: amoyAdapterAbi, functionName: "linkPolFeed" }),
      client.readContract({ address, abi: amoyAdapterAbi, functionName: "maxAge" }),
    ]);
  } catch (error) {
    throw new Error("Cannot read the Amoy price adapter. Verify its address and the RPC.", { cause: error });
  }
  if (usd.toLowerCase() !== AMOY_PRICE_SOURCES.linkUsd.toLowerCase() ||
      pol.toLowerCase() !== AMOY_PRICE_SOURCES.linkPol.toLowerCase() || maxAge !== AMOY_PRICE_SOURCES.maxAge) {
    throw new Error("The Amoy price adapter does not use the expected feeds and freshness limit.");
  }
  await checkAmoyFeed(client, { priceFeed: address, maxAge, sequencerFeed: zeroAddress });
}
