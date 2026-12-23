import { createPublicClient, createWalletClient, custom, http } from "viem";
import { hardhat } from "viem/chains";
import { provider } from "./metamask";

export const publicClient = createPublicClient({
  chain: hardhat,
  transport: custom(provider),
});

export const walletClient = createWalletClient({
  chain: hardhat,
  transport: custom(provider),
});
