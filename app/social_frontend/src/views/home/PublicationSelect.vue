<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { RouteLocationNormalizedLoaded, Router } from "vue-router";
import { getAddress, isAddress } from "viem";
import SharePublicationLink from "./SharePublicationLink.vue";
import {
  addPublication,
  defaultPublication,
  initializePublications,
  networks,
  onChainPublicationNames,
  parsePublicationLink,
  publicationKey,
  publicationLinkParameters,
  publications,
  removePublication,
  selectPublication,
  selectedPublication,
  storageError,
} from "../../utils/publications";

const props = withDefaults(
  defineProps<{
    compact?: boolean;
    route: RouteLocationNormalizedLoaded;
    router: Router;
  }>(),
  { compact: false },
);
const expanded = ref(false);
const managing = ref(false);
const networkId = ref("80002");
const title = ref("");
const address = ref("");
const customName = ref("");
const customChain = ref("");
const customRpc = ref("");
const customSymbol = ref("");
const error = ref("");
const notice = ref("");
const fromLink = ref(false);
const current = computed(() =>
  publications.value.find(
    (item) => publicationKey(item) === selectedPublication.value,
  ),
);
const currentForSharing = computed(() =>
  current.value
    ? {
        ...current.value,
        name:
          onChainPublicationNames.value[publicationKey(current.value)] ||
          current.value.name,
      }
    : null,
);

function readSharedLink() {
  try {
    const shared = parsePublicationLink(new URL(window.location.href));
    if (!shared) return;
    title.value = shared.name;
    address.value = shared.address;
    networkId.value = "custom";
    customName.value = shared.networkName;
    customChain.value = String(shared.chainId);
    customRpc.value = shared.rpcUrl;
    customSymbol.value = shared.symbol;
    fromLink.value = true;
    expanded.value = true;
    managing.value = true;
  } catch (e) {
    managing.value = true;
    error.value = `Invalid shared publication link: ${e instanceof Error ? e.message : String(e)}`;
  }
}

onMounted(() => {
  void initializePublications();
  readSharedLink();
});
watch(() => props.route.fullPath, readSharedLink);

async function add() {
  try {
    if (!isAddress(address.value))
      throw new Error("Enter a valid contract address");
    const network =
      networkId.value === "custom"
        ? {
            name: customName.value,
            chainId: Number(customChain.value),
            rpcUrl: customRpc.value,
            symbol: customSymbol.value,
          }
        : networks.find((item) => String(item.chainId) === networkId.value);
    if (!network) throw new Error("Choose a valid network");
    const publication = {
      ...network,
      name: title.value,
      networkName: network.name,
      address: getAddress(address.value),
    };
    if (
      defaultPublication.value &&
      publicationKey(defaultPublication.value) === publicationKey(publication)
    ) {
      selectPublication(publicationKey(defaultPublication.value));
      notice.value =
        "The configured default publication was selected. Its saved network and RPC settings were not changed.";
    } else {
      addPublication(publication);
      notice.value = "Publication added to this browser.";
    }
    title.value = "";
    address.value = "";
    expanded.value = false;
    error.value = "";
    if (fromLink.value) {
      fromLink.value = false;
      const query = { ...props.route.query };
      for (const key of publicationLinkParameters) delete query[key];
      try {
        const failure = await props.router.replace({
          path: props.route.path,
          query,
          hash: props.route.hash,
        });
        if (failure) throw new Error(failure.message);
      } catch (e) {
        error.value = `Publication was selected, but the link parameters could not be cleared: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

function remove() {
  try {
    removePublication(selectedPublication.value);
    error.value = "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

function handleSelectionChange(event: Event) {
  const input = event.target as HTMLSelectElement;
  try {
    selectPublication(input.value);
    error.value = "";
  } catch (e) {
    input.value = selectedPublication.value;
    error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <section
    class="app-card"
    :class="compact ? 'publication-compact' : 'app-stack'"
  >
    <div v-if="!compact">
      <p class="app-eyebrow">Your community</p>
      <h2 class="app-heading">Choose a Publication</h2>
      <p class="app-muted">
        A publication is a shared collection of permanent profiles on a network,
        a community.
      </p>
    </div>
    <div class="publication-picker">
      <label for="publication-select" class="app-field publication-field"
        >Publication and network
        <select
          id="publication-select"
          :value="selectedPublication"
          class="app-input"
          @change="handleSelectionChange"
        >
          <option value="">Select a publication</option>
          <option
            v-for="item in publications"
            :key="publicationKey(item)"
            :value="publicationKey(item)"
          >
            {{ onChainPublicationNames[publicationKey(item)] || item.name }} —
            {{ item.networkName }}
          </option>
        </select>
      </label>
      <button
        v-if="compact"
        type="button"
        class="app-button app-button-secondary"
        :aria-expanded="managing"
        aria-controls="publication-management"
        @click="managing = !managing"
      >
        {{ managing ? "Close" : "Manage" }}
      </button>
    </div>
    <div
      v-if="!compact || managing"
      id="publication-management"
      class="app-stack"
    >
      <p v-if="current" class="app-muted break-all">
        <span
          aria-hidden="true"
          :class="
            current.chainId === 137 || current.chainId === 80002
              ? 'text-purple-400'
              : ''
          "
          >&#9670;</span
        >
        {{ current.networkName }} (chain {{ current.chainId }}) ·
        {{ current.address }}
      </p>
      <p
        v-if="current && onChainPublicationNames[publicationKey(current)]"
        class="app-muted"
      >
        On-chain publication name:
        {{ onChainPublicationNames[publicationKey(current)] }}
      </p>
      <p v-else-if="!current" class="app-muted">
        No publication selected yet. You can still explore the questions below.
        Add a trusted publication or create your own when you're ready.
      </p>
      <div class="flex flex-wrap gap-3 text-sm">
        <button
          type="button"
          class="app-link"
          :aria-expanded="expanded"
          aria-controls="add-publication"
          @click="expanded = !expanded"
        >
          {{ expanded ? "Cancel" : "Add a publication" }}
        </button>
        <button
          v-if="
            current &&
            (!defaultPublication ||
              publicationKey(current) !== publicationKey(defaultPublication))
          "
          type="button"
          class="app-link"
          @click="remove"
        >
          Remove from this browser
        </button>
        <router-link class="app-link" to="/studio"
          >Create a publication</router-link
        >
      </div>
      <details v-if="currentForSharing">
        <summary class="app-link cursor-pointer">
          Share selected publication
        </summary>
        <SharePublicationLink :publication="currentForSharing" class="mt-3" />
      </details>
      <div
        v-if="expanded"
        id="add-publication"
        class="app-card-soft grid gap-3"
      >
        <p v-if="fromLink" class="app-notice">
          These details came from a shared link. Check the contract address,
          network and RPC provider before adding them. Nothing from this link is
          saved or contacted until you choose Add publication.
        </p>
        <label class="app-field"
          >Local label<input
            v-model="title"
            class="app-input"
            placeholder="A name you'll recognize"
          />
          <span class="app-muted"
            >Used until the publication's on-chain name is loaded, or for older
            publications without one.</span
          >
        </label>
        <label class="app-field"
          >Contract address<input
            v-model="address"
            class="app-input"
            placeholder="0x..."
        /></label>
        <label class="app-field"
          >Network<select v-model="networkId" class="app-input">
            <option
              v-for="network in networks"
              :key="network.chainId"
              :value="String(network.chainId)"
            >
              {{ network.name }}
            </option>
            <option value="custom">Custom EVM network</option>
          </select></label
        >
        <template v-if="networkId === 'custom'">
          <label class="app-field"
            >Network name<input v-model="customName" class="app-input"
          /></label>
          <label class="app-field"
            >Chain ID<input
              v-model="customChain"
              class="app-input"
              type="number"
              min="1"
          /></label>
          <label class="app-field"
            >RPC URL<input
              v-model="customRpc"
              class="app-input"
              placeholder="https://..."
          /></label>
          <label class="app-field"
            >Currency symbol<input v-model="customSymbol" class="app-input"
          /></label>
          <p class="app-muted">
            Custom networks must use 18 decimal places for their native
            currency.
          </p>
        </template>
        <p class="app-muted">
          Your network provider can see your requests. Only use networks and
          contracts you trust.
        </p>
        <button type="button" class="app-button" @click="add">
          Add publication
        </button>
      </div>
      <p v-if="notice" role="status" class="app-success">{{ notice }}</p>
    </div>
    <p v-if="error || storageError" role="alert" class="app-error">
      {{ error || storageError }}
    </p>
  </section>
</template>

<style scoped>
.publication-picker {
  display: flex;
  align-items: end;
  gap: 0.75rem;
}
.publication-field {
  flex: 1;
  min-width: 0;
}
.publication-compact {
  padding: 0.8rem 1rem;
}
.publication-compact > * + * {
  margin-top: 0.8rem;
}
</style>
