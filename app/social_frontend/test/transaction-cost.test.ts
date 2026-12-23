import assert from "node:assert/strict";
import { it } from "node:test";
import { encodeAbiParameters, toFunctionSelector } from "viem";
import { coinbaseUsdPrice, estimateTransactionCost, marketCurrency, usdAmount } from "../src/utils/transactionCost";
import { networks, publicClientFor } from "../src/utils/publications";
import { checkAmoyFeed } from "../src/utils/priceFeeds";
import { zeroAddress } from "viem";
import { transactionFees } from "../src/utils/transactionFees";

it("only prices recognized mainnet currencies", () => {
  const polygon = networks.find((network) => network.chainId === 137)!;
  assert.equal(marketCurrency(polygon), "POL");
  assert.equal(marketCurrency({ ...polygon, symbol: "ETH" }), null);
  assert.equal(marketCurrency(networks.find((network) => network.chainId === 8453)!), "ETH");
  assert.equal(marketCurrency(networks.find((network) => network.chainId === 80002)!), null);
  assert.equal(marketCurrency(networks.find((network) => network.chainId === 31337)!), null);
  assert.equal(marketCurrency({ ...polygon, chainId: 12345 }), null);
  assert.equal(usdAmount(500000000000000000n, 2000), "$1,000.00");
  assert.equal(usdAmount(1n, 2000), "< $0.01");
});

it("includes OP Stack data and operator fees and does not claim a total if either fails", async () => {
  const originalFetch = globalThis.fetch;
  const base = networks.find((network) => network.chainId === 8453)!;
  const data = "0x1234";
  const account = "0x1111111111111111111111111111111111111111";
  let failOperator = false;
  try {
    globalThis.fetch = async (_input, init) => {
      const request = JSON.parse(String(init?.body));
      let result: string;
      if (request.method === "eth_chainId") result = "0x2105";
      else if (request.method === "eth_estimateGas") result = "0x5208";
      else if (request.method === "eth_gasPrice") result = "0x3b9aca00";
      else if (request.method === "eth_call") {
        const calldata: string = request.params[0].data;
        if (calldata.startsWith(toFunctionSelector("getL1Fee(bytes)"))) {
          result = encodeAbiParameters([{ type: "uint256" }], [123n]);
        } else if (calldata.startsWith(toFunctionSelector("getOperatorFee(uint256)"))) {
          if (failOperator) return Response.json({ jsonrpc: "2.0", id: request.id, error: { code: -32000, message: "oracle unavailable" } });
          result = encodeAbiParameters([{ type: "uint256" }], [45n]);
        } else throw new Error(`Unexpected call ${calldata}`);
      } else throw new Error(`Unexpected RPC method ${request.method}`);
      return Response.json({ jsonrpc: "2.0", id: request.id, result });
    };
    const estimate = await estimateTransactionCost(base, { data, value: 0n }, account);
    assert.equal(estimate.networkFee, 21000n * 1000000000n);
    assert.equal(estimate.extraFee, 168n);
    assert.equal(estimate.complete, true);
    failOperator = true;
    const incomplete = await estimateTransactionCost(base, { data, value: 0n }, account);
    assert.equal(incomplete.complete, false);
    assert.equal(incomplete.extraFee, null);
    assert.match(incomplete.extraError, /oracle unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

it("reports an unavailable Amoy feed before estimating deployment gas", async () => {
  const originalFetch = globalThis.fetch;
  const amoy = networks.find((network) => network.chainId === 80002)!;
  let estimates = 0;
  try {
    globalThis.fetch = async (_input, init) => {
      const request = JSON.parse(String(init?.body));
      if (request.method === "eth_estimateGas") estimates++;
      if (request.method === "eth_chainId") {
        return Response.json({ jsonrpc: "2.0", id: request.id, result: "0x13882" });
      }
      return Response.json({ jsonrpc: "2.0", id: request.id, error: { code: 3, message: "execution reverted" } });
    };
    await assert.rejects(estimateTransactionCost(
      amoy, { data: "0x1234", value: 0n }, "0x1111111111111111111111111111111111111111",
      (client) => checkAmoyFeed(client, { priceFeed: zeroAddress, maxAge: 7200n, sequencerFeed: zeroAddress }),
    ), /Cannot read the Amoy POL\/USD feed/);
    assert.equal(estimates, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

it("uses the Amoy RPC quote with a 30 gwei priority floor", async () => {
  const originalFetch = globalThis.fetch;
  const amoy = networks.find((network) => network.chainId === 80002)!;
  let tip = 25_000_000_000n;
  try {
    globalThis.fetch = async (_input, init) => {
      const request = JSON.parse(String(init?.body));
      let result: unknown;
      if (request.method === "eth_chainId") result = "0x13882";
      else if (request.method === "eth_getBlockByNumber") result = { baseFeePerGas: "0x2540be400", timestamp: "0x1" };
      else if (request.method === "eth_maxPriorityFeePerGas") result = `0x${tip.toString(16)}`;
      else throw new Error(`Unexpected RPC method ${request.method}`);
      return Response.json({ jsonrpc: "2.0", id: request.id, result });
    };
    const client = await publicClientFor(amoy);
    assert.deepEqual(await transactionFees(client, amoy), {
      maxPriorityFeePerGas: 30_000_000_000n,
      maxFeePerGas: 50_000_000_000n,
      estimatedGasPrice: 40_000_000_000n,
    });
    tip = 35_000_000_000n;
    assert.equal((await transactionFees(client, amoy))?.maxPriorityFeePerGas, tip);
    assert.equal(await transactionFees(client, { ...amoy, chainId: 137 }), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

it("requests a public spot price without transaction or account data and rejects invalid responses", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), "https://api.coinbase.com/v2/prices/POL-USD/spot");
      assert.deepEqual(Object.keys(init ?? {}), ["signal"]);
      return Response.json({ data: { amount: "0.12", currency: "USD" } });
    };
    assert.equal(await coinbaseUsdPrice("POL"), 0.12);
    globalThis.fetch = async () => Response.json({ data: { amount: "invalid", currency: "USD" } });
    await assert.rejects(coinbaseUsdPrice("POL"), /invalid USD price/);
    globalThis.fetch = async () => new Response("", { status: 503 });
    await assert.rejects(coinbaseUsdPrice("ETH"), /HTTP 503/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
