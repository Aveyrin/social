import { formatEther, type Address, type Hex, type PublicClient } from "viem";
import { estimateL1Fee, estimateOperatorFee } from "viem/op-stack";
import { publicClientFor, type Network } from "./publications";
import { transactionFees } from "./transactionFees";

export type CostTransaction = { to?: Address; data: Hex; value: bigint };
export type CostEstimate = {
  gas: bigint;
  gasPrice: bigint;
  networkFee: bigint;
  extraFee: bigint | null;
  extraError: string;
  complete: boolean;
};

const opStack = new Set([10, 8453]);
const knownComplete = new Set([1, 137, 31337, 80002, 11155111, 42161]);
const oracle = "0x420000000000000000000000000000000000000F";

export async function estimateTransactionCost(
  network: Network,
  transaction: CostTransaction,
  account: Address,
  validate?: (client: PublicClient) => Promise<void>,
): Promise<CostEstimate> {
  const client = await publicClientFor(network);
  if (validate) await validate(client);
  const request = { ...transaction, account };
  const [gas, quotedGasPrice, fees] = await Promise.all([
    client.estimateGas(request), client.getGasPrice(), transactionFees(client, network),
  ]);
  const gasPrice = fees && fees.estimatedGasPrice > quotedGasPrice ? fees.estimatedGasPrice : quotedGasPrice;
  let extraFee: bigint | null = null;
  let extraError = "";
  if (opStack.has(network.chainId)) {
    try {
      const [l1, operator] = await Promise.all([
        estimateL1Fee(client, { ...request, gasPriceOracleAddress: oracle }),
        estimateOperatorFee(client, { ...request, gasPriceOracleAddress: oracle }),
      ]);
      extraFee = l1 + operator;
    } catch (error) {
      extraError = error instanceof Error ? error.message : String(error);
    }
  }
  return {
    gas, gasPrice, networkFee: gas * gasPrice, extraFee, extraError,
    complete: knownComplete.has(network.chainId) || (opStack.has(network.chainId) && extraFee !== null),
  };
}

export function marketCurrency(network: Network): "ETH" | "POL" | null {
  if (network.chainId === 137 && network.symbol.toUpperCase() === "POL") return "POL";
  if ([1, 10, 8453, 42161].includes(network.chainId) && network.symbol.toUpperCase() === "ETH") return "ETH";
  return null;
}

export async function coinbaseUsdPrice(currency: "ETH" | "POL"): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`https://api.coinbase.com/v2/prices/${currency}-USD/spot`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Coinbase price request failed (HTTP ${response.status})`);
    const json: unknown = await response.json();
    if (!json || typeof json !== "object" || !("data" in json) ||
        !json.data || typeof json.data !== "object" || !("amount" in json.data) ||
        !("currency" in json.data) || json.data.currency !== "USD" ||
        typeof json.data.amount !== "string" || !/^\d+(\.\d+)?$/.test(json.data.amount)) {
      throw new Error("Coinbase returned an invalid USD price");
    }
    const price = Number(json.data.amount);
    if (!Number.isFinite(price) || price <= 0) throw new Error("Coinbase returned an invalid USD price");
    return price;
  } finally {
    clearTimeout(timer);
  }
}

export function usdAmount(wei: bigint, price: number): string {
  const amount = Number(formatEther(wei)) * price;
  if (!Number.isFinite(amount)) return "USD estimate unavailable";
  if (amount > 0 && amount < 0.01) return "< $0.01";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}
