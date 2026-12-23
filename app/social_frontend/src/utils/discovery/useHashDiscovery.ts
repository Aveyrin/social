// useGenomeDiscovery.ts
import { type Ref, ref, computed, watch, onBeforeUnmount } from "vue";
import { stringToHex } from "viem";
import {
  usePersistentGenomeIterator,
  type HashSelections,
} from "./useHashIterator";
import type { DecodedIdentity, Identity } from "../hashables/identity";
import { decodeIdentityStruct } from "../hashables/decode";
import { GENOME_SCHEMA } from "../../schema/genome_schema";
import { publicClient } from "../web3";
import { SocialGenesisAbi } from "../AveyrinGenesisABI";
import { SocialDNABankAbi } from "../AveyrinHashBankABI";

const GENESIS_CONTRACT_ADDRESS =
  "0x70A06A14c7537509a2536DFed62F622C494F557c" as const;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

// ------------------------------------------------------------
// Contract Getters
// ------------------------------------------------------------
async function resolveHashBankAddress(
  hash: string,
): Promise<`0x${string}` | null> {
  const hashId = stringToHex(hash, { size: 32 }) as `0x${string}`;

  const bankAddress = (await publicClient.readContract({
    address: GENESIS_CONTRACT_ADDRESS,
    abi: SocialGenesisAbi,
    functionName: "bankIDLoc",
    args: [hashId],
  })) as `0x${string}`;

  if (!bankAddress || bankAddress === ZERO_ADDRESS) {
    return null;
  }

  return bankAddress;
}

async function contractHashBankExists(hash: string): Promise<boolean> {
  return (await resolveHashBankAddress(hash)) !== null;
}

async function contractGetEntries(hash: string): Promise<Identity[]> {
  const bankAddress = await resolveHashBankAddress(hash);
  if (!bankAddress) return [];

  const entries: Identity[] = [];
  let index = 0n;

  while (true) {
    try {
      const entry = (await publicClient.readContract({
        address: bankAddress,
        abi: SocialDNABankAbi,
        functionName: "entries",
        args: [index],
      })) as Identity;

      entries.push(entry);
      index += 1n;
    } catch {
      break;
    }

    if (index >= 1024n) {
      break;
    }
  }

  return entries;

  // MOCK DATA (for testing UI without blockchain)
  // return [
  //   {
  //     date: 1713441600n,
  //     hashCode2:
  //       "0x42776b6b424b444b726f64000000000000000000000000000000000000000000",
  //     myID: {
  //       part1:
  //         "0x616464696c6f76652e3939000000000000000000000000000000000000000000", // bytes32
  //       part2: "0x00000000000000000000000000000000", // bytes16
  //     },
  //   },
  //   {
  //     date: 1713441600n,
  //     hashCode2:
  //       "0x426b584a5570715957554a000000000000000000000000000000000000000000",
  //     myID: {
  //       part1:
  //         "0x6a616e65646f652e313233000000000000000000000000000000000000000000", // bytes32
  //       part2: "0x00000000000000000000000000000000", // bytes16
  //     },
  //   },
  //   {
  //     date: 1713441600n,
  //     hashCode2:
  //       "0x426e4e6967494a4a677548000000000000000000000000000000000000000000",
  //     myID: {
  //       part1:
  //         "0x686f747469652e34353600000000000000000000000000000000000000000000", // bytes32
  //       part2: "0x00000000000000000000000000000000", // bytes16
  //     },
  //   },
  //   {
  //     date: 1713441600n,
  //     hashCode2:
  //       "0x4271557754624254537556000000000000000000000000000000000000000000",
  //     myID: {
  //       part1:
  //         "0x6c69746572616c6c7966696e652e323935320000000000000000000000000000", // bytes32
  //       part2: "0x00000000000000000000000000000000", // bytes16
  //     },
  //   },
  //   {
  //     date: 1713441600n,
  //     hashCode2:
  //       "0x427366505a6c536f567379000000000000000000000000000000000000000000",
  //     myID: {
  //       part1:
  //         "0x68656c6c6f676f6f646279652e31303338390000000000000000000000000000", // bytes32
  //       part2: "0x00000000000000000000000000000000", // bytes16
  //     },
  //   },
  // ];
}

// ------------------------------------------------------------
// Decode Raw Contract Identity
// ------------------------------------------------------------
function decodeIdentity(raw: Identity, selectedItems: HashSelections) {
  const identity: DecodedIdentity = decodeIdentityStruct(raw, selectedItems);
  return identity;
}

// ------------------------------------------------------------
// MAIN DISCOVERY COMPOSABLE
// ------------------------------------------------------------
export function useGenomeDiscovery(
  selectedItems: Ref<HashSelections>,
  selectedGeohash: Ref<string>,
  options?: { minEntries?: number; maxEntries?: number },
) {
  const minEntries = options?.minEntries ?? 5;
  const maxEntries = options?.maxEntries ?? 10;

  // Persistent iterator (never repeats, fast-forwarding)
  const { nextGenomeHash, resetAllProgress } = usePersistentGenomeIterator(
    selectedItems,
    selectedGeohash,
    GENOME_SCHEMA,
  );

  // Rolling buffer of entries
  const entryQueue = ref<any[]>([]);
  const index = ref(0);

  // Decoded identity
  const decoded = ref<DecodedIdentity | null>(null);

  // Status
  const loading = ref(false);
  const error = ref<string | null>(null);
  let abortFlag = false;

  const total = computed(() => entryQueue.value.length);
  const currentEntry = computed(() =>
    total.value ? entryQueue.value[index.value] : null,
  );

  // ------------------------------------------------------------
  // Decode + load ALL media for the current entry
  // ------------------------------------------------------------
  async function hydrateCurrent(currentHashSelection: HashSelections) {
    const entry = currentEntry.value;
    if (!entry) {
      decoded.value = null;
      return;
    }

    const raw: Identity = entry.raw;

    const d: DecodedIdentity = decodeIdentity(raw, currentHashSelection);

    // Insert genome selections directly into DecodedIdentity
    d.genome = currentHashSelection;

    decoded.value = d;
  }

  // ------------------------------------------------------------
  // Fill the entry queue using the persistent iterator
  // ------------------------------------------------------------
  async function fillEntries() {
    loading.value = true;

    while (!abortFlag && entryQueue.value.length < maxEntries) {
      const result = nextGenomeHash();
      if (!result) break;

      const { hash, combo } = result;

      if (!hash) break;

      const exists = await contractHashBankExists(hash);
      if (!exists) continue;

      const entries = await contractGetEntries(hash);

      for (const e of entries) {
        entryQueue.value.push({
          raw: e,
          combo: combo, // <-- store the genome selections used
        });
      }

      if (entryQueue.value.length >= minEntries) break;
    }

    loading.value = false;

    if (entryQueue.value.length) {
      index.value = 0;
      await hydrateCurrent(entryQueue.value[0].combo);
    }
  }

  // ------------------------------------------------------------
  // Restart pipeline when filters change
  // ------------------------------------------------------------
  async function restartPipeline() {
    abortFlag = true;
    entryQueue.value = [];
    index.value = 0;
    decoded.value = null;
    error.value = null;

    abortFlag = false;
    resetAllProgress();
    await fillEntries();
  }

  // React to filter/geohash changes (debounced to avoid heavy work on quick toggles)
  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  watch(
    [selectedItems, selectedGeohash],
    () => {
      if (restartTimer) clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        void restartPipeline();
        restartTimer = null;
      }, 150);
    },
    { deep: true },
  );

  onBeforeUnmount(() => {
    if (restartTimer) clearTimeout(restartTimer);
  });

  // Load initial entries immediately
  void fillEntries();

  // ------------------------------------------------------------
  // Navigation
  // ------------------------------------------------------------
  async function next() {
    if (!total.value) return;

    index.value = (index.value + 1) % total.value;

    const combo = entryQueue.value[index.value].combo;
    await hydrateCurrent(combo);

    if (index.value > total.value - 3) {
      fillEntries();
    }
  }

  async function prev() {
    if (!total.value) return;

    index.value = (index.value - 1 + total.value) % total.value;

    const combo = entryQueue.value[index.value].combo;
    await hydrateCurrent(combo);
  }

  onBeforeUnmount(() => {
    abortFlag = true;
  });

  return {
    // entries
    entryQueue,
    index,
    total,

    // identity
    decoded,

    // controls
    next,
    prev,
    restartPipeline,
  };
}
