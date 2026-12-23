/// <reference lib="dom" />

import { ref } from "vue";
import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  getAddress,
  http,
  isAddress,
  type Address,
  type EIP1193Provider,
} from "viem";
import { publicationAbi } from "./publicationArtifact.js";
import {
  validatePublicationSchema,
  type PublicationSchema,
} from "../schema/publication.js";

export type Network = {
  name: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
};
export type Publication = Network & {
  name: string;
  networkName: string;
  address: Address;
};
export type PublicationLinkDraft = Omit<Publication, "symbol"> & {
  symbol: string;
};

export const networks: Network[] = [
  {
    name: "Polygon Amoy",
    chainId: 80002,
    rpcUrl: "https://polygon-amoy.drpc.org",
    symbol: "POL",
  },
  {
    name: "Polygon",
    chainId: 137,
    rpcUrl: "https://polygon.drpc.org",
    symbol: "POL",
  },
  {
    name: "Local Hardhat",
    chainId: 31337,
    rpcUrl: "http://127.0.0.1:8545",
    symbol: "ETH",
  },
  {
    name: "Ethereum",
    chainId: 1,
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    symbol: "ETH",
  },
  {
    name: "Ethereum Sepolia",
    chainId: 11155111,
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    symbol: "ETH",
  },
  {
    name: "Base",
    chainId: 8453,
    rpcUrl: "https://mainnet.base.org",
    symbol: "ETH",
  },
  {
    name: "Arbitrum One",
    chainId: 42161,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    symbol: "ETH",
  },
  {
    name: "Optimism",
    chainId: 10,
    rpcUrl: "https://mainnet.optimism.io",
    symbol: "ETH",
  },
];

const STORAGE_KEY = "aveyrin.publications.v2";
const SELECTION_KEY = "aveyrin.selectedPublication.v2";
export const publications = ref<Publication[]>([]);
export const selectedPublication = ref("");
export const onChainPublicationNames = ref<Record<string, string | undefined>>(
  {},
);
export const defaultPublication = ref<Publication | null>(null);
export const storageError = ref("");
let initialized = false;
let initialization: Promise<void> | undefined;

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

function validateNetwork(network: Network) {
  if (
    !network.name.trim() ||
    !network.symbol.trim() ||
    !Number.isSafeInteger(network.chainId) ||
    network.chainId <= 0
  ) {
    throw new Error(
      "Provide a network name, currency symbol and valid chain ID",
    );
  }
  const url = new URL(network.rpcUrl);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  ) {
    throw new Error(
      "RPC URL must use HTTPS, or HTTP on localhost, and contain no credentials",
    );
  }
}

export function chooseInitialPublication(
  available: Publication[],
  configured: Publication | null,
  savedSelection: string | null,
): string {
  if (
    savedSelection === "" ||
    available.some((item) => publicationKey(item) === savedSelection)
  ) {
    return savedSelection ?? "";
  }
  return configured
    ? publicationKey(configured)
    : available[0]
      ? publicationKey(available[0])
      : "";
}

export function initializePublications(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!initialization) initialization = loadPublications();
  return initialization;
}

async function loadPublications() {
  let saved: Publication[] = [];
  let savedSelection: string | null = null;
  let storageReady = false;
  const errors: string[] = [];
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed))
        throw new Error("Saved publication list is invalid");
      saved = parsed.map((item) => normalizePublication(item));
    }
    savedSelection = localStorage.getItem(SELECTION_KEY);
    storageReady = true;
  } catch (error) {
    errors.push(
      `Unable to load saved publications: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    const response = await fetch("/default-publication.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const config: unknown = await response.json();
    if (
      !config ||
      typeof config !== "object" ||
      !("defaultPublication" in config)
    ) {
      throw new Error("Expected a defaultPublication property");
    }
    if (config.defaultPublication !== null) {
      defaultPublication.value = normalizePublication(
        config.defaultPublication,
      );
    }
  } catch (error) {
    errors.push(
      `Unable to load the default publication: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const configured = defaultPublication.value;
  publications.value = configured
    ? [
        configured,
        ...saved.filter(
          (item) => publicationKey(item) !== publicationKey(configured),
        ),
      ]
    : saved;
  selectedPublication.value = chooseInitialPublication(
    publications.value,
    configured,
    savedSelection,
  );
  storageError.value = errors.join(" ");
  initialized = storageReady;
}

function normalizePublication(value: unknown): Publication {
  if (!value || typeof value !== "object")
    throw new Error("Invalid publication");
  const entry = value as Record<string, unknown>;
  if (
    typeof entry.name !== "string" ||
    !entry.name.trim() ||
    typeof entry.networkName !== "string" ||
    typeof entry.chainId !== "number" ||
    typeof entry.rpcUrl !== "string" ||
    typeof entry.symbol !== "string" ||
    typeof entry.address !== "string" ||
    !isAddress(entry.address)
  ) {
    throw new Error("Invalid publication configuration");
  }
  const network = {
    name: entry.networkName,
    chainId: entry.chainId,
    rpcUrl: entry.rpcUrl,
    symbol: entry.symbol,
  };
  validateNetwork(network);
  return {
    ...network,
    name: entry.name,
    networkName: network.name,
    address: getAddress(entry.address),
  };
}

export const publicationLinkParameters = [
  "publicationAddress",
  "publicationName",
  "publicationChainId",
  "publicationNetworkName",
  "publicationRpcUrl",
  "publicationSymbol",
] as const;

export function buildPublicationLink(
  website: string,
  publication: Publication,
): string {
  const normalized = normalizePublication(publication);
  const input = website.trim();
  if (!input)
    throw new Error(
      "Enter the website address where people should open the publication",
    );
  let url: URL;
  try {
    url = new URL(input.includes("://") ? input : `https://${input}`);
  } catch {
    throw new Error("Enter a valid website address");
  }
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  ) {
    throw new Error(
      "Website address must use HTTPS, or HTTP on localhost, and contain no credentials",
    );
  }
  url.searchParams.set("publicationAddress", normalized.address);
  url.searchParams.set("publicationName", normalized.name);
  url.searchParams.set("publicationChainId", String(normalized.chainId));
  url.searchParams.set("publicationNetworkName", normalized.networkName);
  url.searchParams.set("publicationRpcUrl", normalized.rpcUrl);
  url.searchParams.set("publicationSymbol", normalized.symbol);
  return url.href;
}

export function parsePublicationLink(url: URL): PublicationLinkDraft | null {
  const params = url.searchParams;
  if (!publicationLinkParameters.some((key) => params.has(key))) return null;
  for (const key of publicationLinkParameters) {
    if (params.getAll(key).length > 1)
      throw new Error(`The shared link repeats ${key}`);
  }
  const address = params.get("publicationAddress") ?? "";
  const networkName = params.get("publicationNetworkName") ?? "";
  const chainText = params.get("publicationChainId") ?? "";
  const rpcUrl = params.get("publicationRpcUrl") ?? "";
  if (!isAddress(address))
    throw new Error("The shared link must contain a valid contract address");
  if (!/^[1-9]\d*$/.test(chainText))
    throw new Error("The shared link must contain a valid chain ID");
  const chainId = Number(chainText);
  const symbol =
    params.get("publicationSymbol")?.trim() ||
    networks.find((network) => network.chainId === chainId)?.symbol ||
    "";
  validateNetwork({
    name: networkName,
    chainId,
    rpcUrl,
    symbol: symbol || "unknown",
  });
  return {
    name: params.get("publicationName")?.trim() || "Shared publication",
    networkName,
    chainId,
    rpcUrl,
    symbol,
    address: getAddress(address),
  };
}

export function publicationKey(publication: Publication): string {
  return `${publication.chainId}:${publication.address.toLowerCase()}`;
}

export function addPublication(publication: Publication) {
  if (!initialized) throw new Error("Publication storage is not available");
  const normalized = normalizePublication(publication);
  const key = publicationKey(normalized);
  if (
    defaultPublication.value &&
    publicationKey(defaultPublication.value) === key
  ) {
    throw new Error("This publication is already configured as the default");
  }
  const updated = [
    ...publications.value.filter((item) => publicationKey(item) !== key),
    normalized,
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutDefault(updated)));
  localStorage.setItem(SELECTION_KEY, key);
  publications.value = updated;
  selectedPublication.value = key;
}

export function removePublication(key: string) {
  if (!initialized) throw new Error("Publication storage is not available");
  if (
    defaultPublication.value &&
    publicationKey(defaultPublication.value) === key
  ) {
    throw new Error(
      "The configured default cannot be removed from this browser",
    );
  }
  const updated = publications.value.filter(
    (item) => publicationKey(item) !== key,
  );
  const next = defaultPublication.value
    ? publicationKey(defaultPublication.value)
    : updated[0]
      ? publicationKey(updated[0])
      : "";
  localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutDefault(updated)));
  localStorage.setItem(SELECTION_KEY, next);
  publications.value = updated;
  selectedPublication.value = next;
}

function withoutDefault(items: Publication[]) {
  return items.filter(
    (item) =>
      !defaultPublication.value ||
      publicationKey(item) !== publicationKey(defaultPublication.value),
  );
}

export function selectPublication(key: string) {
  if (!initialized) throw new Error("Publication storage is not available");
  if (key && !publications.value.some((item) => publicationKey(item) === key)) {
    throw new Error("Publication is not in the list");
  }
  localStorage.setItem(SELECTION_KEY, key);
  selectedPublication.value = key;
}

export function networkChain(network: Network) {
  validateNetwork(network);
  return defineChain({
    id: network.chainId,
    name: network.name,
    nativeCurrency: {
      name: network.symbol,
      symbol: network.symbol,
      decimals: 18,
    },
    rpcUrls: { default: { http: [network.rpcUrl] } },
  });
}

export async function publicClientFor(network: Network) {
  const chain = networkChain(network);
  const client = createPublicClient({ chain, transport: http(network.rpcUrl) });
  if ((await client.getChainId()) !== network.chainId) {
    throw new Error("RPC network does not match the selected chain ID");
  }
  return client;
}

export async function walletClientFor(network: Network) {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error(
      "MetaMask was not found. Open this page in MetaMask's browser or install its extension.",
    );
  }
  const chain = networkChain(network);
  const wallet = createWalletClient({
    chain,
    transport: custom(window.ethereum),
  });
  const [account] = await wallet.requestAddresses();
  if (!account) throw new Error("No wallet account was selected");
  if ((await wallet.getChainId()) !== network.chainId) {
    await wallet.switchChain({ id: network.chainId });
  }
  if ((await wallet.getChainId()) !== network.chainId)
    throw new Error("Wallet is on the wrong network");
  return { wallet, account };
}

export function transactionErrorMessage(
  error: unknown,
  network: Network,
): string {
  const message = error instanceof Error ? error.message : String(error);
  const hostname = new URL(network.rpcUrl).hostname;
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if (
      "message" in current &&
      typeof current.message === "string" &&
      /ledger device:\s*unknown_error\s*\(0x6980\)/i.test(current.message)
    ) {
      return "Ledger returned UNKNOWN_ERROR (0x6980) while signing. The device did not explain the cause. Check that it is unlocked, the Ethereum app is open, and Ledger and MetaMask are up to date. Check wallet activity before retrying. For Amoy testing, you can use a separate MetaMask test account funded only with test POL; never enter your Ledger recovery phrase into MetaMask.";
    }
    if (
      network.chainId === 80002 &&
      "message" in current &&
      typeof current.message === "string"
    ) {
      const minimum = current.message.match(/transaction gas price below minimum(?::\s*gas tip cap\s*\d+,\s*minimum needed\s*\d+)?/i);
      if (minimum) {
        return `The Amoy RPC rejected the priority fee as too low. ${minimum[0]}. In MetaMask, review the network fee and set the priority fee above the reported minimum; ensure the maximum fee also covers the base fee. Check wallet activity before retrying.`;
      }
    }
    if (
      network.chainId === 31337 &&
      ["localhost", "127.0.0.1", "[::1]"].includes(hostname) &&
      "message" in current &&
      typeof current.message === "string" &&
      /nonce too high/i.test(current.message)
    ) {
      return `Local Hardhat nonce mismatch. If you restarted the local node, MetaMask may remember the previous chain's transactions. In MetaMask, select the local Hardhat network and test account, then open Settings > Developer tools > Delete activity and nonce data. This irreversibly clears activity for the current network; check for pending transactions first. Reconnect and retry. Original error: ${message}`;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return message;
}

export async function loadPublication(publication: Publication): Promise<{
  schema: PublicationSchema;
}> {
  const key = publicationKey(publication);
  onChainPublicationNames.value = {
    ...onChainPublicationNames.value,
    [key]: undefined,
  };
  const client = await publicClientFor({
    ...publication,
    name: publication.networkName,
  });
  const rawSchema = await client.readContract({
    address: publication.address,
    abi: publicationAbi,
    functionName: "schema",
  });
  if (rawSchema.length > 100_000)
    throw new Error("Publication schema is too large");
  const schema = validatePublicationSchema(JSON.parse(rawSchema)).schema;
  onChainPublicationNames.value = {
    ...onChainPublicationNames.value,
    [key]: schema.publicationName,
  };
  return { schema };
}
