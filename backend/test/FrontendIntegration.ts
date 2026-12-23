import assert from "node:assert/strict";
import { it } from "node:test";
import { network } from "hardhat";
import { encodeDeployData, encodeFunctionData, isAddress, zeroAddress } from "viem";
import { DEFAULT_SCHEMA, decodeFields, encodeFields, validatePublicationSchema } from "../../app/social_frontend/src/schema/publication.js";
import { publicationAbi, publicationBytecode } from "../../app/social_frontend/src/utils/publicationArtifact.js";
import { loadPublication, onChainPublicationNames, publicClientFor, publicationKey, transactionErrorMessage, walletClientFor } from "../../app/social_frontend/src/utils/publications.js";
import { estimateTransactionCost } from "../../app/social_frontend/src/utils/transactionCost.js";
import { publishedProfileIndex } from "../../app/social_frontend/src/utils/profile.js";
import { checkAmoyFeed } from "../../app/social_frontend/src/utils/priceFeeds.js";
import { transactionFees } from "../../app/social_frontend/src/utils/transactionFees.js";

it("deploys, publishes and discovers through the frontend clients", async () => {
  const connection = await network.create();
  const originalFetch = globalThis.fetch;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const provider = connection.provider;
  const chainId = Number(await provider.request({ method: "eth_chainId" }));
  const config = { name: "Local test", chainId, rpcUrl: "http://127.0.0.1:8545", symbol: "ETH" };
  const accounts = await provider.request({ method: "eth_accounts" });
  assert.ok(Array.isArray(accounts) && typeof accounts[1] === "string" && isAddress(accounts[1]));
  const selectedAccount = accounts[1];
  let rejectTransaction = false;
  let signingRequests = 0;
  let expectedPriority: bigint | null = null;
  let checkedFeeRequests = 0;

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      ethereum: {
        request: ({ method, params }: { method: string; params?: unknown[] }) => {
          if (method === "eth_requestAccounts") return Promise.resolve([selectedAccount]);
          if (method === "eth_sendTransaction") {
            signingRequests++;
            const transaction = params?.[0];
            assert.ok(transaction && typeof transaction === "object" && "from" in transaction);
            assert.equal(String(transaction.from).toLowerCase(), selectedAccount.toLowerCase());
            if (expectedPriority !== null) {
              assert.ok("maxPriorityFeePerGas" in transaction && typeof transaction.maxPriorityFeePerGas === "string");
              assert.equal(BigInt(transaction.maxPriorityFeePerGas), expectedPriority);
              checkedFeeRequests++;
            }
            if (rejectTransaction) throw Object.assign(new Error("User rejected the request"), { code: 4001 });
          }
          return provider.request({ method, params });
        },
      },
    },
  });
  globalThis.fetch = async (input, init) => {
    assert.equal(new URL(String(input)).origin, config.rpcUrl);
    const request = JSON.parse(String(init?.body));
    try {
      const result = await provider.request({ method: request.method, params: request.params });
      return Response.json({ jsonrpc: "2.0", id: request.id, result });
    } catch (error) {
      return Response.json({
        jsonrpc: "2.0", id: request.id,
        error: { code: -32000, message: error instanceof Error ? error.message : String(error) },
      });
    }
  };

  try {
    const feed = await connection.viem.deployContract("MockAggregator", [200_000_000_000n]);
    const pricing = [feed.address, 3600n, zeroAddress] as const;
    const client = await publicClientFor(config);
    const amoyFeed = { priceFeed: feed.address, maxAge: 3600n, sequencerFeed: zeroAddress };
    await checkAmoyFeed(client, amoyFeed);
    await feed.write.setDescription(["ETH / USD"]);
    await assert.rejects(checkAmoyFeed(client, amoyFeed), /not a fresh/);
    await feed.write.setDescription(["POL / USD"]);
    await feed.write.setAnswer([0n]);
    await assert.rejects(checkAmoyFeed(client, amoyFeed), /not a fresh/);
    await feed.write.setAnswer([200_000_000_000n]);
    await provider.request({ method: "evm_increaseTime", params: [3601] });
    await provider.request({ method: "evm_mine" });
    await assert.rejects(checkAmoyFeed(client, amoyFeed), /not a fresh/);
    await assert.rejects(checkAmoyFeed(client, { ...amoyFeed, priceFeed: zeroAddress }), /Cannot read/);
    await feed.write.setAnswer([200_000_000_000n]);
    const { wallet, account } = await walletClientFor(config);
    assert.equal(account.toLowerCase(), selectedAccount.toLowerCase());
    const amoyFees = await transactionFees(client, { ...config, chainId: 80002 });
    assert.ok(amoyFees);
    const feeOverrides = { maxFeePerGas: amoyFees.maxFeePerGas, maxPriorityFeePerGas: amoyFees.maxPriorityFeePerGas };
    expectedPriority = amoyFees.maxPriorityFeePerGas;
    const namedSchema = validatePublicationSchema({ ...DEFAULT_SCHEMA, publicationName: "Artemis" }).schema;
    const defaultData = encodeDeployData({
      abi: publicationAbi, bytecode: publicationBytecode, args: [JSON.stringify(namedSchema), 0n, ...pricing],
    });
    const deploymentEstimate = await estimateTransactionCost(config, { data: defaultData, value: 0n }, account);
    assert.ok(deploymentEstimate.gas > 0n);
    assert.equal(deploymentEstimate.networkFee, deploymentEstimate.gas * deploymentEstimate.gasPrice);
    assert.equal(deploymentEstimate.complete, true);
    const defaultHash = await wallet.deployContract({
      abi: publicationAbi, bytecode: publicationBytecode,
      args: [JSON.stringify(namedSchema), 0n, ...pricing], account, ...feeOverrides,
    });
    expectedPriority = null;
    const defaultReceipt = await client.waitForTransactionReceipt({ hash: defaultHash });
    assert.equal(defaultReceipt.status, "success");
    assert.ok(defaultReceipt.contractAddress);
    assert.ok(defaultReceipt.gasUsed <= deploymentEstimate.gas);
    const defaultPublication = {
      ...config, name: "Default", networkName: config.name, address: defaultReceipt.contractAddress,
    };
    assert.deepEqual((await loadPublication(defaultPublication)).schema, namedSchema);
    assert.equal(onChainPublicationNames.value[publicationKey(defaultPublication)], "Artemis");
    assert.equal((await client.readContract({
      address: defaultReceipt.contractAddress, abi: publicationAbi, functionName: "recipient",
    })).toLowerCase(), selectedAccount.toLowerCase());
    const customSchema = {
      ...DEFAULT_SCHEMA,
      genome: [{ key: "hobby", type: "single" as const, options: ["Art", "Music"], emojis: ["1F3A8", "1F3B5"] }],
    };
    const hash = await wallet.deployContract({
      abi: publicationAbi, bytecode: publicationBytecode,
      args: [JSON.stringify(customSchema), 123n, ...pricing], account,
    });
    const receipt = await client.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, "success");
    assert.ok(receipt.contractAddress);
    const publication = { ...config, name: "Demo", networkName: config.name, address: receipt.contractAddress };
    const loaded = await loadPublication(publication);
    assert.equal(loaded.schema.publicationName, undefined);
    assert.equal(onChainPublicationNames.value[publicationKey(publication)], undefined);
    await feed.write.setAnswer([0n]);
    assert.deepEqual((await loadPublication(publication)).schema, loaded.schema);
    await assert.rejects(client.readContract({ address: publication.address, abi: publicationAbi, functionName: "publicationFee" }), /Invalid or stale price/);
    await feed.write.setAnswer([200_000_000_000n]);
    const fee = await client.readContract({ address: publication.address, abi: publicationAbi, functionName: "publicationFee" });
    assert.equal(fee, 615_000_000_000_000n);
    assert.deepEqual(loaded.schema.genome[0], customSchema.genome[0]);
    const genome = encodeFields(loaded.schema.genome, { hobby: ["Music"] }, "dpz");
    const attributes = encodeFields(loaded.schema.attributes, { pronouns: ["They/them"] }, "gcp");
    const publishData = encodeFunctionData({
      abi: publicationAbi, functionName: "publish",
      args: [genome, attributes, "Signal: demo.01", "https://example.com/photo.jpg"],
    });
    const publishEstimate = await estimateTransactionCost(config, {
      to: publication.address, data: publishData, value: fee,
    }, account);
    assert.ok(publishEstimate.gas > 0n);
    assert.ok(publishEstimate.networkFee > 0n);
    const nonce = await client.getTransactionCount({ address: account });
    await assert.rejects(wallet.writeContract({
      address: publication.address, abi: publicationAbi, functionName: "publish",
      args: [genome, attributes, "Signal: demo.01", "https://example.com/photo.jpg"],
      account, value: fee, nonce: nonce + 1,
    }), (error: unknown) => {
      assert.match(transactionErrorMessage(error, config), /Delete activity and nonce data/);
      return true;
    });
    expectedPriority = amoyFees.maxPriorityFeePerGas;
    const publishHash = await wallet.writeContract({
      address: publication.address, abi: publicationAbi, functionName: "publish",
      args: [genome, attributes, "Signal: demo.01", "https://example.com/photo.jpg"],
      account, value: fee, ...feeOverrides,
    });
    expectedPriority = null;
    const publishReceipt = await client.waitForTransactionReceipt({ hash: publishHash });
    assert.equal(publishReceipt.status, "success");
    assert.equal(publishedProfileIndex(publishReceipt.logs, publication.address, account), 0n);
    assert.equal(publishedProfileIndex(publishReceipt.logs, defaultPublication.address, account), null);
    assert.equal(publishedProfileIndex(publishReceipt.logs, publication.address, zeroAddress), null);
    assert.ok(publishReceipt.gasUsed <= publishEstimate.gas);
    assert.equal(await client.readContract({ address: publication.address, abi: publicationAbi, functionName: "profileCount" }), 1n);
    const profile = await client.readContract({ address: publication.address, abi: publicationAbi, functionName: "getProfile", args: [0n] });
    const block = await client.getBlock();
    assert.equal(profile.contact, "Signal: demo.01");
    assert.equal(profile.photoUrl, "https://example.com/photo.jpg");
    assert.equal(profile.author.toLowerCase(), account.toLowerCase());
    assert.equal(profile.createdAt, block.timestamp);
    assert.equal(profile.genome, genome);
    assert.equal(profile.attributes, attributes);
    assert.equal(decodeFields(loaded.schema.genome, profile.genome, true).geohash, "dpz");
    assert.deepEqual(decodeFields(loaded.schema.genome, profile.genome, true).selections.hobby, ["Music"]);
    assert.deepEqual(decodeFields(loaded.schema.attributes, profile.attributes, true).selections.pronouns, ["They/them"]);
    assert.equal(decodeFields(loaded.schema.attributes, profile.attributes, true).geohash, "gcp");
    assert.ok(signingRequests >= 3);
    assert.equal(checkedFeeRequests, 2);
    rejectTransaction = true;
    await assert.rejects(wallet.deployContract({
      abi: publicationAbi, bytecode: publicationBytecode,
      args: [JSON.stringify(customSchema), 0n, ...pricing], account,
    }), /rejected/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    await connection.close();
  }
});
