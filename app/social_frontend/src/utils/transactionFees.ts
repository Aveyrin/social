import { parseGwei, type PublicClient } from "viem";
import type { Network } from "./publications";

export async function transactionFees(client: PublicClient, network: Network) {
  if (network.chainId !== 80002) return null;
  const [block, suggestedPriority] = await Promise.all([
    client.getBlock(),
    client.estimateMaxPriorityFeePerGas(),
  ]);
  if (block.baseFeePerGas === null)
    throw new Error("Cannot determine the Amoy base fee. Check the RPC and retry.");
  const minimumPriority = parseGwei("30");
  const maxPriorityFeePerGas = suggestedPriority > minimumPriority ? suggestedPriority : minimumPriority;
  return {
    maxPriorityFeePerGas,
    maxFeePerGas: block.baseFeePerGas * 2n + maxPriorityFeePerGas,
    estimatedGasPrice: block.baseFeePerGas + maxPriorityFeePerGas,
  };
}
