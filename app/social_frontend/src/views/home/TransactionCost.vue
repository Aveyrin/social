<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { formatEther, type Address, type PublicClient } from "viem";
import { walletClientFor, type Network } from "../../utils/publications";
import {
  coinbaseUsdPrice,
  estimateTransactionCost,
  marketCurrency,
  usdAmount,
  type CostEstimate,
  type CostTransaction,
} from "../../utils/transactionCost";

import { friendlyTransactionError } from "../../utils/friendlyError";

const props = defineProps<{
  network: Network | null;
  transaction: CostTransaction | null;
  reason: string;
  profile?: boolean;
  autoConnect?: boolean;
  validateEstimate?: (client: PublicClient, network: Network) => Promise<void>;
}>();
const account = ref<Address | null>(null);
const connecting = ref(false);
const loading = ref(false);
const estimate = ref<CostEstimate | null>(null);
const price = ref<number | null>(null);
const priceError = ref("");
const error = ref("");
const refresh = ref(0);
const updated = ref("");
let generation = 0;
const provider = typeof window === "undefined" ? undefined : window.ethereum;

function disconnect() {
  account.value = null;
  error.value =
    "Wallet account or network changed. Connect again to refresh the estimate.";
}
onMounted(() => {
  provider?.on("accountsChanged", disconnect);
  provider?.on("chainChanged", disconnect);
  provider?.on("disconnect", disconnect);
});
onUnmounted(() => {
  generation++;
  provider?.removeListener("accountsChanged", disconnect);
  provider?.removeListener("chainChanged", disconnect);
  provider?.removeListener("disconnect", disconnect);
});

watch(
  () => props.network && `${props.network.chainId}:${props.network.rpcUrl}`,
  () => {
    account.value = null;
  },
);

async function connect() {
  if (!props.network) return;
  const network = props.network;
  try {
    connecting.value = true;
    error.value = "";
    const result = await walletClientFor(network);
    if (
      props.network?.chainId !== network.chainId ||
      props.network.rpcUrl !== network.rpcUrl
    ) {
      throw new Error("Network changed. Connect again to estimate.");
    }
    account.value = result.account;
    refresh.value++;
  } catch (e) {
    console.error("Wallet connection failed:", e);
    error.value = friendlyTransactionError(e);
  } finally {
    connecting.value = false;
  }
}

let autoConnectTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => [props.autoConnect, props.network, props.transaction],
  ([enabled, network, transaction]) => {
    if (autoConnectTimer) {
      clearTimeout(autoConnectTimer);
    }

    if (
      !enabled ||
      !network ||
      !transaction ||
      account.value ||
      connecting.value
    ) {
      return;
    }

    autoConnectTimer = setTimeout(() => {
      if (
        props.autoConnect &&
        props.network &&
        props.transaction &&
        !account.value &&
        !connecting.value
      ) {
        connect();
      }
    }, 800);
  },
  { immediate: true },
);

onUnmounted(() => {
  if (autoConnectTimer) {
    clearTimeout(autoConnectTimer);
  }
});

watch(
  [() => props.network, () => props.transaction, account, refresh],
  ([network, transaction, currentAccount], _old, onCleanup) => {
    const id = ++generation;
    estimate.value = null;
    price.value = null;
    priceError.value = "";
    updated.value = "";
    loading.value = false;
    if (!network || !transaction || !currentAccount) return;
    loading.value = true;
    error.value = "";
    const timer = setTimeout(async () => {
      try {
        const validateEstimate = props.validateEstimate;
        const result = await estimateTransactionCost(
          network,
          transaction,
          currentAccount,
          validateEstimate
            ? (client) => validateEstimate(client, network)
            : undefined,
        );
        if (id !== generation) return;
        estimate.value = result;
        updated.value = new Date().toLocaleTimeString();
        const currency = marketCurrency(network);
        if (currency) {
          try {
            const usd = await coinbaseUsdPrice(currency);
            if (id === generation) price.value = usd;
          } catch (e) {
            if (id === generation)
              priceError.value = e instanceof Error ? e.message : String(e);
          }
        }
      } catch (e) {
        if (id === generation)
          console.error("Transaction estimation failed:", e);
        error.value = friendlyTransactionError(e);
      } finally {
        if (id === generation) loading.value = false;
      }
    }, 700);
    onCleanup(() => clearTimeout(timer));
  },
  { immediate: true },
);
</script>

<template>
  <div class="app-card-soft app-stack" aria-live="polite">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <strong>Approximate cost</strong>
      <button
        v-if="network"
        type="button"
        class="app-button"
        :disabled="connecting"
        @click="account ? refresh++ : connect()"
      >
        {{
          connecting
            ? "Connecting..."
            : account
              ? "Refresh estimate"
              : "Connect wallet to estimate"
        }}
      </button>
    </div>
    <p v-if="!network || !transaction" class="app-muted">{{ reason }}</p>
    <p v-else-if="!account" class="app-muted">
      Connect your wallet to estimate using the current network and transaction.
    </p>
    <p v-else-if="loading && !estimate" class="app-muted">
      Calculating from current network prices...
    </p>
    <template v-if="estimate && network && transaction">
      <p v-if="profile">
        Publication fee: {{ formatEther(transaction.value) }}
        {{ network.symbol }}
      </p>
      <p>
        Estimated network fee: {{ formatEther(estimate.networkFee) }}
        {{ network.symbol }}
        <span v-if="price !== null">
          ({{ usdAmount(estimate.networkFee, price) }})</span
        >
      </p>
      <p v-if="estimate.extraFee !== null">
        Estimated L1 data and operator fees:
        {{ formatEther(estimate.extraFee) }} {{ network.symbol }}
      </p>
      <p v-if="estimate.complete">
        Estimated total:
        {{
          formatEther(
            transaction.value + estimate.networkFee + (estimate.extraFee ?? 0n),
          )
        }}
        {{ network.symbol }}
        <span v-if="price !== null">
          ({{
            usdAmount(
              transaction.value +
                estimate.networkFee +
                (estimate.extraFee ?? 0n),
              price,
            )
          }})</span
        >
      </p>
      <p v-else class="app-notice">
        Additional network fees may apply; a complete total is unavailable.
      </p>
      <p v-if="estimate.extraError" class="app-error">
        Additional fee estimate unavailable:
        {{ friendlyTransactionError(estimate.extraError) }}
      </p>
      <p v-if="priceError" class="app-error">
        USD conversion unavailable: {{ priceError }}
      </p>
      <p v-else-if="!marketCurrency(network)" class="app-muted">
        USD conversion is unavailable for test or unrecognized networks.
      </p>
      <p v-else-if="price !== null" class="app-muted">
        USD uses Coinbase's public spot price. Last estimated at {{ updated }}.
      </p>
    </template>
    <p v-if="error" class="app-error">Estimate unavailable: {{ error }}</p>
    <p class="app-muted opacity-30">
      Estimates change and are not guarantees. MetaMask shows the final
      transaction details.
      {{
        profile
          ? "Estimating sends your current profile details to the selected network's RPC provider."
          : "Estimating sends your publication settings to the selected network's RPC provider."
      }}
      USD pricing requests go to Coinbase without your wallet address or
      profile.
    </p>
  </div>
</template>
