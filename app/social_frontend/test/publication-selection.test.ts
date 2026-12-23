import assert from "node:assert/strict";
import { it } from "node:test";
import {
  addPublication, buildPublicationLink, chooseInitialPublication, defaultPublication, initializePublications,
  parsePublicationLink, publicationKey, publications, removePublication, selectedPublication, selectPublication, storageError,
  transactionErrorMessage,
  type Publication,
} from "../src/utils/publications";

const configured: Publication = {
  name: "Artemis", networkName: "Polygon", chainId: 137,
  rpcUrl: "https://example.com", symbol: "POL",
  address: "0x1111111111111111111111111111111111111111",
};
const custom: Publication = {
  name: "Local", networkName: "Local Hardhat", chainId: 31337,
  rpcUrl: "http://127.0.0.1:8545", symbol: "ETH",
  address: "0x2222222222222222222222222222222222222222",
};

it("explains local nonce errors without changing other transaction errors", () => {
  const cause = new Error("Nonce too high. Expected nonce to be 3 but got 4.");
  const nested = Object.assign(new Error("Transaction failed"), { cause });
  assert.match(transactionErrorMessage(nested, custom), /Delete activity and nonce data/);
  assert.match(transactionErrorMessage(nested, custom), /Transaction failed/);
  assert.equal(transactionErrorMessage(nested, configured), "Transaction failed");
  assert.equal(transactionErrorMessage(new Error("User rejected the request"), custom), "User rejected the request");
  assert.equal(transactionErrorMessage(nested, { ...custom, rpcUrl: "https://example.com" }), "Transaction failed");
});

it("explains Amoy priority-fee rejections without exposing transaction data", () => {
  const amoy = { ...configured, chainId: 80002 };
  const nested = Object.assign(new Error("transaction failed 0x1234"), {
    cause: new Error("transaction gas price below minimum: gas tip cap 24250000000, minimum needed 25000000000"),
  });
  const message = transactionErrorMessage(nested, amoy);
  assert.match(message, /priority fee as too low/);
  assert.match(message, /minimum needed 25000000000/);
  assert.doesNotMatch(message, /0x1234/);
  assert.equal(transactionErrorMessage(nested, configured), "transaction failed 0x1234");
  assert.equal(transactionErrorMessage(new Error("User rejected the request"), amoy), "User rejected the request");
});

it("shows Ledger 0x6980 signing guidance without exposing transaction data", () => {
  const nested = Object.assign(new Error("Transaction failed 0x1234"), {
    cause: new Error("Ledger device: UNKNOWN_ERROR (0x6980)"),
  });
  const message = transactionErrorMessage(nested, configured);
  assert.match(message, /Ledger returned UNKNOWN_ERROR \(0x6980\)/);
  assert.match(message, /Ethereum app/);
  assert.match(message, /never enter your Ledger recovery phrase/);
  assert.doesNotMatch(message, /0x1234/);
  assert.equal(transactionErrorMessage(new Error("Ledger device: UNKNOWN_ERROR (0x6985)"), configured), "Ledger device: UNKNOWN_ERROR (0x6985)");
});

it("round-trips share links with custom network details and preserves the website path and query", () => {
  const publication = {
    ...custom, name: "Friends & art", networkName: "Example test",
    rpcUrl: "https://rpc.example.test/path?a=1&b=2", symbol: "TST",
  };
  const link = new URL(buildPublicationLink("example.com/discovery?theme=dark#feed", publication));
  assert.equal(link.origin, "https://example.com");
  assert.equal(link.pathname, "/discovery");
  assert.equal(link.searchParams.get("theme"), "dark");
  assert.equal(link.hash, "#feed");
  assert.deepEqual(parsePublicationLink(link), publication);
  assert.equal(parsePublicationLink(new URL("https://example.com/?theme=dark")), null);
});

it("supports optional link labels and symbols without guessing custom network currencies", () => {
  const link = new URL(buildPublicationLink("http://localhost:5173/", configured));
  link.searchParams.delete("publicationName");
  link.searchParams.delete("publicationSymbol");
  const draft = parsePublicationLink(link);
  assert.equal(draft?.name, "Shared publication");
  assert.equal(draft?.symbol, "POL");
  link.searchParams.set("publicationChainId", "123456");
  assert.equal(parsePublicationLink(link)?.symbol, "");
});

it("rejects malformed or unsafe share links", () => {
  assert.throws(() => buildPublicationLink("http://example.com", custom), /Website address must use HTTPS/);
  assert.throws(() => buildPublicationLink("https://user:pass@example.com", custom), /contain no credentials/);
  const link = new URL(buildPublicationLink("https://example.com", custom));
  link.searchParams.append("publicationAddress", custom.address);
  assert.throws(() => parsePublicationLink(link), /repeats publicationAddress/);
  link.searchParams.delete("publicationAddress");
  assert.throws(() => parsePublicationLink(link), /valid contract address/);
  link.searchParams.set("publicationAddress", custom.address);
  link.searchParams.set("publicationChainId", "1e2");
  assert.throws(() => parsePublicationLink(link), /valid chain ID/);
  link.searchParams.set("publicationChainId", "31337");
  link.searchParams.set("publicationRpcUrl", "http://example.com");
  assert.throws(() => parsePublicationLink(link), /RPC URL must use HTTPS/);
});

it("selects the configured publication unless the user has made a selection", () => {
  const list = [configured, custom];
  assert.equal(chooseInitialPublication(list, configured, null), publicationKey(configured));
  assert.equal(chooseInitialPublication(list, configured, publicationKey(custom)), publicationKey(custom));
  assert.equal(chooseInitialPublication(list, configured, ""), "");
  assert.equal(chooseInitialPublication(list, configured, "missing"), publicationKey(configured));
  assert.equal(chooseInitialPublication([custom], null, null), publicationKey(custom));
});

it("loads a configured default, keeps custom publications, and persists the selection", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const originalFetch = globalThis.fetch;
  const stored = new Map<string, string>([["aveyrin.publications.v2", JSON.stringify([custom])]]);
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
  });
  globalThis.fetch = async (input) => {
    assert.equal(input, "/default-publication.json");
    return Response.json({ defaultPublication: configured });
  };
  try {
    await initializePublications();
    assert.equal(storageError.value, "");
    assert.equal(publicationKey(defaultPublication.value!), publicationKey(configured));
    assert.equal(selectedPublication.value, publicationKey(configured));
    assert.equal(publications.value.length, 2);
    selectPublication(publicationKey(custom));
    assert.equal(stored.get("aveyrin.selectedPublication.v2"), publicationKey(custom));
    assert.throws(() => removePublication(publicationKey(configured)), /cannot be removed/);
    const other = { ...custom, name: "Second", address: "0x3333333333333333333333333333333333333333" as const };
    addPublication(other);
    assert.equal(selectedPublication.value, publicationKey(other));
    assert.equal(JSON.parse(stored.get("aveyrin.publications.v2")!).length, 2);
    removePublication(publicationKey(other));
    assert.equal(selectedPublication.value, publicationKey(configured));
    selectPublication("");
    assert.equal(stored.get("aveyrin.selectedPublication.v2"), "");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
