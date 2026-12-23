import { ref } from "vue";
import { evmClient, provider } from "./metamask";

const account = ref<string | null>(null);
const chainId = ref<string | null>(null);
const isConnected = ref(false);

export function useWallet() {
  async function connect() {
    const result = await evmClient.connect({
      chainIds: ["0x7a69"], // Hardhat
    });

    account.value = result.accounts[0];
    chainId.value = result.chainId;
    isConnected.value = true;

    return result;
  }

  async function signMessage(message: string) {
    return evmClient.connectAndSign({ message });
  }

  return {
    account,
    chainId,
    isConnected,
    provider,
    connect,
    signMessage,
  };
}
