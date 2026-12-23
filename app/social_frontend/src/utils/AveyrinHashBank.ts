import { ref, type Ref } from "vue";
import { publicClient, walletClient } from "./web3";
import { SocialDNABankAbi } from "./AveyrinHashBankABI";

export function useDNABank(
  bankAddress: Ref<`0x${string}` | null>,
  account: Ref<`0x${string}` | null>,
) {
  const requiredFee = ref<bigint | null>(null);
  const entries = ref<
    Array<{
      date: bigint;
      attributes: `0x${string}`;
      chatID: string;
    }>
  >([]);

  // -----------------------------
  // Load required fee
  // -----------------------------
  async function loadRequiredFee() {
    if (!bankAddress.value) return;

    requiredFee.value = (await publicClient.readContract({
      address: bankAddress.value,
      abi: SocialDNABankAbi,
      functionName: "getRequiredFee",
    })) as bigint;
  }

  // -----------------------------
  // Load all entries
  // -----------------------------
  async function loadEntries() {
    if (!bankAddress.value) return;

    const results: typeof entries.value = [];

    let index = 0;
    while (true) {
      try {
        const entry = (await publicClient.readContract({
          address: bankAddress.value,
          abi: SocialDNABankAbi,
          functionName: "entries",
          args: [BigInt(index)],
        })) as {
          date: bigint;
          attributes: `0x${string}`;
          chatID: string;
        };

        results.push({
          date: entry.date,
          attributes: entry.attributes,
          chatID: entry.chatID,
        });

        index++;
      } catch {
        break;
      }
    }

    entries.value = results;
  }

  // -----------------------------
  // Add entry (payable)
  // -----------------------------
  async function addEntry(
    attributes: `0x${string}`,
    myID_1: `0x${string}`,
    myID_2: `0x${string}`,
  ) {
    if (!bankAddress.value) throw new Error("Bank address not set");
    if (!account.value) throw new Error("Wallet not connected");

    const fee = (await publicClient.readContract({
      address: bankAddress.value,
      abi: SocialDNABankAbi,
      functionName: "getRequiredFee",
    })) as bigint;

    const txHash = await walletClient.writeContract({
      account: account.value,
      address: bankAddress.value,
      abi: SocialDNABankAbi,
      functionName: "addEntry",
      args: [attributes, myID_1, myID_2],
      value: fee,
    });

    await publicClient.waitForTransactionReceipt({ hash: txHash });

    await loadEntries();

    return txHash;
  }

  return {
    requiredFee,
    entries,
    loadRequiredFee,
    loadEntries,
    addEntry,
  };
}
