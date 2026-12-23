import { ref } from "vue";
import type { Ref } from "vue";
import { publicClient, walletClient } from "./web3";
import { SocialGenesisAbi } from "./AveyrinGenesisABI";

export function useSocialGenesis(
  contractAddress: `0x${string}`,
  account: Ref<`0x${string}` | null>,
) {
  const usdFee = ref<bigint>(0n);

  async function loadUsdFee() {
    usdFee.value = (await publicClient.readContract({
      address: contractAddress,
      abi: SocialGenesisAbi,
      functionName: "usdFee",
    })) as bigint;
  }

  async function setUsdFee(newFee: bigint) {
    const tx = await walletClient.writeContract({
      account: account.value!,
      address: contractAddress,
      abi: SocialGenesisAbi,
      functionName: "setUsdFee",
      args: [newFee],
    });

    await loadUsdFee();
    return tx;
  }

  async function createHashBank(
    id: `0x${string}`,
    myID_1: `0x${string}`,
    myID_2: `0x${string}`,
    attributes: `0x${string}`,
  ) {
    return walletClient.writeContract({
      account: account.value!,
      address: contractAddress,
      abi: SocialGenesisAbi,
      functionName: "createHashBank",
      args: [id, myID_1, myID_2, attributes],
    });
  }

  return {
    usdFee,
    loadUsdFee,
    setUsdFee,
    createHashBank,
  };
}
