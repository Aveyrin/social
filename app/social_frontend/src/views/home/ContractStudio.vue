<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  encodeDeployData,
  isAddress,
  parseUnits,
  zeroAddress,
  type Address,
  type Hash,
  type PublicClient,
} from "viem";
import Header from "./Header.vue";
import SchemaBuilder from "./SchemaBuilder.vue";
import TransactionCost from "./TransactionCost.vue";
import SharePublicationLink from "./SharePublicationLink.vue";
import {
  DEFAULT_SCHEMA,
  genomeBankLayout,
  validatePublicationSchema,
} from "../../schema/publication";
import { editableSchema } from "../../schema/editor";
import {
  AMOY_PRICE_SOURCES,
  checkAmoyAdapter,
  PRICE_FEEDS,
} from "../../utils/priceFeeds";
import {
  amoyAdapterAbi,
  amoyAdapterBytecode,
} from "../../utils/amoyAdapterArtifact";
import { transactionFees } from "../../utils/transactionFees";
import {
  genomePublicationAbi,
  genomePublicationBytecode,
} from "../../utils/genomePublicationArtifact";
import {
  addPublication,
  initializePublications,
  networks,
  publicClientFor,
  transactionErrorMessage,
  walletClientFor,
  type Network,
  type Publication,
} from "../../utils/publications";

const schemaText = ref(JSON.stringify(DEFAULT_SCHEMA, null, 2));
const name = ref("");
const fee = ref("0");
const networkId = ref("31337");
const localFeed = ref("");
const amoyAdapter = ref("0xc102e127fd63feed54b81d6ebddc737c30b5cd41");
const consent = ref(false);
const busy = ref(false);
const connecting = ref(false);
const deployingAccount = ref<Address | null>(null);
const error = ref("");
const status = ref("");
const adapterError = ref("");
const adapterStatus = ref("");
const deployment = ref<{
  address: Address;
  account: Address;
  network: string;
  chainId: number;
  hash: Hash;
  publication: Publication;
} | null>(null);

watch([schemaText, name, fee, networkId, localFeed, amoyAdapter], () => {
  consent.value = false;
});

function invalidateWallet() {
  deployingAccount.value = null;
  consent.value = false;
}

watch([networkId, localFeed], invalidateWallet);

onMounted(() => {
  initializePublications();
  window.ethereum?.on("accountsChanged", invalidateWallet);
  window.ethereum?.on("chainChanged", invalidateWallet);
  window.ethereum?.on("disconnect", invalidateWallet);
});
onUnmounted(() => {
  window.ethereum?.removeListener("accountsChanged", invalidateWallet);
  window.ethereum?.removeListener("chainChanged", invalidateWallet);
  window.ethereum?.removeListener("disconnect", invalidateWallet);
});
const validation = computed(() => {
  try {
    const result = validatePublicationSchema(JSON.parse(schemaText.value));
    return { result, error: "" };
  } catch (e) {
    return { result: null, error: e instanceof Error ? e.message : String(e) };
  }
});
const guidedSchema = computed(() => {
  try {
    return editableSchema(JSON.parse(schemaText.value));
  } catch {
    return null;
  }
});
const validationMessage = computed(() => {
  const message = validation.value.error;
  if (message.startsWith("Invalid or duplicate category key in ")) {
    const section = message.endsWith("genome")
      ? "Searchable"
      : "Profile Features";
    return `Question names in ${section} must be unique, start with a letter, and use only letters, numbers or spaces (up to 64 characters).`;
  }
  if (message.startsWith("Invalid or duplicate options for ")) {
    return `Check the choices for ${message.slice("Invalid or duplicate options for ".length)}. Each choice must be different and nonempty, with at most 100 characters.`;
  }
  if (message.startsWith("Schema exceeds bytes32")) {
    return "These questions need more space than is available. Remove some questions or choices, or allow only one answer for a question.";
  }
  if (message.startsWith("Invalid OpenMoji choices for ")) {
    return `Check the emoji choices for ${message.slice("Invalid OpenMoji choices for ".length)} in the advanced editor.`;
  }
  if (message === "Publication schema is too large") {
    return "The question and emoji definitions are too large to load reliably. Shorten or remove some choices.";
  }
  return guidedSchema.value
    ? "Please review the questions and choices below."
    : "The advanced schema is not readable. Correct it in the JSON editor below.";
});

function chosenNetwork(): Network {
  const found = networks.find(
    (network) => String(network.chainId) === networkId.value,
  );
  if (
    !found ||
    (found.chainId !== 31337 &&
      found.chainId !== 80002 &&
      !PRICE_FEEDS[found.chainId])
  )
    throw new Error("Unsupported deployment network");
  return found;
}

function priceFeedConfig() {
  const network = chosenNetwork();
  if (network.chainId === 31337) {
    if (!isAddress(localFeed.value))
      throw new Error("Enter the local mock price feed address");
    return {
      priceFeed: localFeed.value,
      maxAge: 31536000n,
      sequencerFeed: zeroAddress,
    };
  }
  if (network.chainId === 80002) {
    if (!isAddress(amoyAdapter.value))
      throw new Error("Deploy or enter an Amoy price adapter address first");
    return {
      priceFeed: amoyAdapter.value,
      maxAge: AMOY_PRICE_SOURCES.maxAge,
      sequencerFeed: zeroAddress,
    };
  }
  return PRICE_FEEDS[network.chainId];
}

async function validateDeploymentFeed(
  client: PublicClient,
  network: Network,
  feed: Address,
) {
  if (network.chainId === 80002) await checkAmoyAdapter(client, feed);
}

function feeAmount(): bigint {
  if (!/^\d+(\.\d{1,2})?$/.test(fee.value)) {
    throw new Error(
      "Enter a non-negative USD fee with at most two decimal places",
    );
  }
  const amount = parseUnits(fee.value, 2);
  if (amount > 1_000_000_000n) throw new Error("Fee cannot exceed $10,000,000");
  return amount;
}

function deploymentSchema(
  schema: ReturnType<typeof validatePublicationSchema>["schema"],
  publicationName: string,
) {
  return validatePublicationSchema({
    ...schema,
    publicationName: publicationName.trim(),
    discoveryIndex: "genome-banks-v2",
  }).schema;
}

function deploymentArgs(
  schema: ReturnType<typeof validatePublicationSchema>["schema"],
) {
  const feed = priceFeedConfig();
  const layout = genomeBankLayout(schema);
  return [
    JSON.stringify(schema),
    feeAmount(),
    feed.priceFeed,
    feed.maxAge,
    feed.sequencerFeed,
    layout.genome.fields,
    layout.attributes.fields,
    layout.genome.bits,
    layout.attributes.bits,
    schema.geohash,
    schema.hometown === true,
  ] as const;
}

const costNetwork = computed(() => chosenNetwork());
const costTransaction = computed(() => {
  if (!validation.value.result || !name.value.trim()) return null;
  try {
    return {
      data: encodeDeployData({
        abi: genomePublicationAbi,
        bytecode: genomePublicationBytecode,
        args: deploymentArgs(
          deploymentSchema(validation.value.result.schema, name.value),
        ),
      }),
      value: 0n,
    };
  } catch {
    return null;
  }
});
const deploymentTooLarge = computed(
  () =>
    costTransaction.value !== null &&
    (costTransaction.value.data.length - 2) / 2 > 49_152,
);

function resetSchema() {
  if (
    schemaText.value !== JSON.stringify(DEFAULT_SCHEMA, null, 2) &&
    !window.confirm(
      "Replace your current questions with the included default questions? This cannot be undone.",
    )
  )
    return;
  schemaText.value = JSON.stringify(DEFAULT_SCHEMA, null, 2);
}

async function connectDeploymentWallet() {
  const network = chosenNetwork();
  try {
    connecting.value = true;
    error.value = "";
    invalidateWallet();
    const { account } = await walletClientFor(network);
    const currentNetwork = chosenNetwork();
    if (
      network.chainId !== currentNetwork.chainId ||
      network.rpcUrl !== currentNetwork.rpcUrl
    ) {
      throw new Error("Network changed while connecting. Connect again.");
    }
    deployingAccount.value = account;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    connecting.value = false;
  }
}

async function deployAmoyAdapter() {
  const network = chosenNetwork();
  adapterError.value = "";
  adapterStatus.value = "";
  if (network.chainId !== 80002) {
    adapterError.value = "Select Polygon Amoy before deploying the adapter.";
    return;
  }
  if (!deployingAccount.value) {
    await connectDeploymentWallet();
    if (deployingAccount.value) {
      adapterStatus.value = `Connected ${deployingAccount.value}. Check the account, then select Deploy Amoy price adapter to continue.`;
    } else {
      adapterError.value =
        error.value ||
        "Connect a deployment wallet before deploying the adapter.";
    }
    return;
  }
  const expectedAccount = deployingAccount.value;
  let submitted = false;
  try {
    busy.value = true;
    const client = await publicClientFor(network);
    const fees = await transactionFees(client, network);
    const { wallet, account } = await walletClientFor(network);
    if (
      chosenNetwork().chainId !== network.chainId ||
      !deployingAccount.value ||
      account.toLowerCase() !== expectedAccount.toLowerCase() ||
      deployingAccount.value.toLowerCase() !== expectedAccount.toLowerCase()
    ) {
      throw new Error("Wallet account or network changed. Connect again.");
    }
    const hash = await wallet.deployContract({
      abi: amoyAdapterAbi,
      bytecode: amoyAdapterBytecode,
      args: [
        AMOY_PRICE_SOURCES.linkUsd,
        AMOY_PRICE_SOURCES.linkPol,
        AMOY_PRICE_SOURCES.maxAge,
      ],
      account,
      ...(fees
        ? {
            maxFeePerGas: fees.maxFeePerGas,
            maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
          }
        : {}),
    });
    submitted = true;
    adapterStatus.value = `Adapter transaction: ${hash}. Waiting for confirmation.`;
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success" || !receipt.contractAddress)
      throw new Error(`Adapter deployment failed: ${hash}`);
    amoyAdapter.value = receipt.contractAddress;
    adapterStatus.value = `Amoy adapter deployed at ${receipt.contractAddress}. Save this address before continuing.`;
    await checkAmoyAdapter(client, receipt.contractAddress);
  } catch (e) {
    adapterError.value = submitted
      ? e instanceof Error
        ? e.message
        : String(e)
      : transactionErrorMessage(e, network);
  } finally {
    busy.value = false;
  }
}

async function deploy() {
  if (!validation.value.result || !consent.value || !deployingAccount.value)
    return;
  const activeSchema = validation.value.result.schema;
  const network = chosenNetwork();
  if (deploymentTooLarge.value) {
    error.value =
      "This publication exceeds the deployment transaction size limit. Shorten or remove questions and choices.";
    return;
  }
  const publicationName = name.value.trim();
  const expectedAccount = deployingAccount.value;
  let submitted = false;
  try {
    busy.value = true;
    error.value = "";
    status.value = "";
    deployment.value = null;
    if (!publicationName) throw new Error("Provide a publication name");
    const namedSchema = deploymentSchema(activeSchema, publicationName);
    const feed = priceFeedConfig();
    const client = await publicClientFor(network);
    await validateDeploymentFeed(client, network, feed.priceFeed);
    const fees = await transactionFees(client, network);
    const { wallet, account } = await walletClientFor(network);
    if (
      !consent.value ||
      !deployingAccount.value ||
      account.toLowerCase() !== expectedAccount.toLowerCase() ||
      deployingAccount.value.toLowerCase() !== expectedAccount.toLowerCase()
    ) {
      invalidateWallet();
      throw new Error(
        "Wallet account, network or deployment settings changed. Connect and review again.",
      );
    }
    const hash = await wallet.deployContract({
      abi: genomePublicationAbi,
      bytecode: genomePublicationBytecode,
      args: deploymentArgs(namedSchema),
      account,
      ...(fees
        ? {
            maxFeePerGas: fees.maxFeePerGas,
            maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
          }
        : {}),
    });
    submitted = true;
    status.value = `Deployment transaction: ${hash}. Waiting for confirmation.`;
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success" || !receipt.contractAddress) {
      throw new Error(`Deployment failed: ${hash}`);
    }
    deployment.value = {
      address: receipt.contractAddress,
      account,
      network: network.name,
      chainId: network.chainId,
      hash,
      publication: {
        ...network,
        name: publicationName,
        networkName: network.name,
        address: receipt.contractAddress,
      },
    };
    status.value = `Contract deployed on ${network.name}.`;
    try {
      addPublication(deployment.value.publication);
      status.value += " It was added to this browser's publication list.";
    } catch (e) {
      error.value = `The contract was deployed, but could not be saved in this browser: ${e instanceof Error ? e.message : String(e)}. Save the address below; do not deploy again just to save it.`;
    }
    consent.value = false;
  } catch (e) {
    error.value = submitted
      ? e instanceof Error
        ? e.message
        : String(e)
      : transactionErrorMessage(e, network);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Header />
  <main class="app-shell app-page">
    <div class="app-hero">
      <p class="app-eyebrow">Make it your own</p>
      <h1 class="app-title">Publication Studio</h1>
      <p class="app-intro">
        Define the definition of a set of choices ('genetics'). Design the
        meaning of the choices people can define about themselves to be
        discovered by others.
      </p>

      <p class="!text-[12px]">
        <span>
          By using this site & service, you agree to the
          <a
            href="https://aveyrin.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Terms of Service</a
          >
          ,
          <a
            href="https://aveyrin.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Privacy Policy</a
          >
          , &
          <a
            href="https://aveyrin.com/constitution"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >The Constitution of Aveyrin</a
          >.
        </span>
      </p>
    </div>
    <div class="app-stack">
      <p class="app-notice">
        This software and its contracts have not been independently audited.
        Test on a local network and testnet with fictional information before
        deploying to a public network. Creating a publication costs a network
        fee.
      </p>
      <section class="app-card app-stack">
        <div>
          <p class="app-eyebrow">Step 1</p>
          <h2 class="app-heading">Publication Definition</h2>
          <p class="app-muted">
            Choose a name, a network and what you want to charge for each
            profile.
          </p>
        </div>
        <label class="app-field"
          >Publication name
          <input v-model="name" class="app-input" placeholder="Artemis" />
          <span class="app-muted opacity-30"
            >This name is stored permanently in the publication's on-chain
            schema. Maximum 128 UTF-8 bytes.</span
          >
        </label>
        <label class="app-field"
          >Network
          <select v-model="networkId" class="app-input">
            <option
              v-for="network in networks.filter(
                (item) =>
                  item.chainId === 31337 ||
                  item.chainId === 80002 ||
                  PRICE_FEEDS[item.chainId],
              )"
              :key="network.chainId"
              :value="String(network.chainId)"
            >
              {{ network.name }}
            </option>
          </select>
          <span class="app-muted opacity-30"
            >Configured networks use Chainlink feeds. Amoy uses a cross-rate
            adapter; local Hardhat uses a mock feed for testing.
          </span>
        </label>
        <label v-if="networkId === '31337'" class="app-field"
          >Local mock price feed address
          <input v-model="localFeed" class="app-input" placeholder="0x..." />
          <span class="app-muted"
            >Use the mock feed address printed by the local deployment script.
            Never use a mock on a live network.</span
          >
        </label>
        <p
          v-else-if="PRICE_FEEDS[chosenNetwork().chainId]"
          class="app-muted break-all"
        >
          Chainlink price feed:
          {{ PRICE_FEEDS[chosenNetwork().chainId].priceFeed }}. Maximum price
          age: {{ PRICE_FEEDS[chosenNetwork().chainId].maxAge }} seconds.
          <span
            v-if="
              PRICE_FEEDS[chosenNetwork().chainId].sequencerFeed !== zeroAddress
            "
          >
            Sequencer feed:
            {{ PRICE_FEEDS[chosenNetwork().chainId].sequencerFeed }}.
          </span>
          Verify these addresses with Chainlink before deployment.
        </p>
        <div v-if="networkId === '80002'" class="app-card-soft app-stack">
          <strong>Amoy price adapter</strong>
          <p class="app-muted opacity-30">
            The existing adapter is filled in below; you do not need to deploy
            another. It derives POL/USD from Chainlink LINK/USD and LINK/POL.
            Verify both feeds and the two-hour freshness limit before use. Amoy
            transactions suggest a priority fee of at least 30 gwei; review the
            final network fee in MetaMask.
          </p>
          <label class="app-field"
            >Adapter address
            <input
              v-model="amoyAdapter"
              class="app-input"
              placeholder="0x..."
            />
            <span class="app-muted opacity-30"
              >You can enter another trusted adapter. Matching configuration
              does not verify its code.</span
            >
          </label>
          <p class="app-muted opacity-30">
            Optionally deploy another adapter as a separate transaction costing
            test POL.
          </p>
          <button
            type="button"
            class="app-link"
            :disabled="busy || connecting"
            @click="deployAmoyAdapter"
          >
            {{
              connecting
                ? "Connecting wallet..."
                : busy
                  ? "Waiting for wallet or confirmation..."
                  : deployingAccount
                    ? "Deploy Amoy price adapter with MetaMask"
                    : "Connect wallet to deploy Amoy adapter"
            }}
          </button>
          <p v-if="adapterStatus" role="status" class="app-success break-all">
            {{ adapterStatus }}
          </p>
          <p v-if="adapterError" role="alert" class="app-error break-all">
            {{ adapterError }}
          </p>
        </div>
        <label class="app-field"
          >Fee per profile (USD)
          <input v-model="fee" inputmode="decimal" class="app-input" />
          <span class="app-muted opacity-30"
            >Enter 0 for no publication fee. The contract converts this USD
            amount to native currency using the configured feed. 80% of Fees go
            to your deploying wallet; users also pay a separate network
            fee.</span
          >
        </label>
      </section>
      <section class="app-card app-stack">
        <div>
          <p class="app-eyebrow">Step 2</p>
          <h2 class="app-heading">Choose your questions</h2>
          <p class="app-muted">
            Start with the included questions, edit their choices, or add your
            own. Select a question to edit it.
          </p>
          <p class="app-muted opacity-30">
            The included default questions are ready to deploy. You can
            customize them or restore them below.
          </p>
        </div>

        <button type="button" class="app-link" @click="resetSchema">
          Restore default questions
        </button>
        <SchemaBuilder
          v-if="guidedSchema"
          :model-value="guidedSchema"
          @update:model-value="schemaText = JSON.stringify($event, null, 2)"
        />
        <p v-else class="app-notice">
          The guided editor cannot read the advanced schema yet. Correct the
          JSON below to continue using the guided editor; your text has not been
          changed.
        </p>
        <p v-if="validation.result" role="status" class="app-success">
          Your genetic definition fits within the available space. Searchable
          Sequence:
          {{ validation.result.genomeBits }}/256 bits · Profile Features:
          {{ validation.result.attributeBits }}/256 bits.
        </p>
        <div v-else role="alert" class="app-error">
          <p>{{ validationMessage }}</p>
          <details class="mt-2 text-sm">
            <summary class="cursor-pointer">Technical details</summary>
            {{ validation.error }}
          </details>
        </div>
        <details class="app-card-soft">
          <summary class="cursor-pointer font-semibold">
            Advanced: edit schema JSON
          </summary>
          <p class="app-muted mt-3">
            Changes here and in the guided editor update the same schema. The
            schema is permanently stored on the contract.
          </p>
          <label class="app-field mt-3"
            >Schema JSON
            <textarea
              v-model="schemaText"
              spellcheck="false"
              class="app-input h-96 font-mono text-sm"
            ></textarea>
          </label>
        </details>
      </section>
      <section class="app-card app-stack">
        <div>
          <p class="app-eyebrow">Step 3</p>
          <h2 class="app-heading">Review and create</h2>
          <p class="app-muted">
            MetaMask will show the network cost before you approve. A successful
            publication is added to this browser's list.
          </p>
        </div>
        <p class="app-notice">
          Your publication name, questions and fee cannot be changed after the
          contract is created. Profiles submitted to it are public and
          permanent.
        </p>
        <div class="app-card-soft app-stack">
          <strong>Deployment wallet</strong>
          <p v-if="deployingAccount" class="break-all">
            Selected account: {{ deployingAccount }}
          </p>
          <p v-else class="app-muted italic">
            Connect and check the account that will pay for deployment and
            receive publication fees.
          </p>
          <button
            type="button"
            class="app-button"
            :disabled="connecting || busy"
            @click="connectDeploymentWallet"
          >
            {{
              connecting
                ? "Connecting..."
                : deployingAccount
                  ? "Reconnect deployment wallet"
                  : "Connect deployment wallet"
            }}
          </button>
        </div>

        <TransactionCost
          :network="costNetwork"
          :transaction="costTransaction"
          :validate-estimate="
            (client, network) =>
              validateDeploymentFeed(
                client,
                network,
                priceFeedConfig().priceFeed,
              )
          "
          reason="Enter a publication name, valid questions and a valid fee to estimate the cost."
        />
        <p v-if="deploymentTooLarge" role="alert" class="app-error">
          This publication exceeds the deployment transaction size limit.
          Shorten or remove questions and choices.
        </p>

        <label class="app-check"
          ><input v-model="consent" type="checkbox" />
          <span
            >I understand that the questions and fee are permanent and creating
            the contract costs a network fee.</span
          ></label
        >
        <button
          class="app-button"
          :disabled="
            !validation.result ||
            !deployingAccount ||
            !consent ||
            deploymentTooLarge ||
            busy ||
            connecting
          "
          @click="deploy"
        >
          {{
            busy
              ? "Waiting for wallet or confirmation..."
              : "Create with MetaMask"
          }}
        </button>
        <p v-if="status" role="status" class="app-success">{{ status }}</p>
        <div v-if="deployment" class="app-card-soft break-all">
          <p>
            Network: {{ deployment.network }} (chain {{ deployment.chainId }})
          </p>
          <p>Deploying account: {{ deployment.account }}</p>
          <p>Contract address: {{ deployment.address }}</p>
          <p>Transaction: {{ deployment.hash }}</p>
        </div>
        <SharePublicationLink
          v-if="deployment"
          :publication="deployment.publication"
        />
        <p v-if="error" role="alert" class="app-error">{{ error }}</p>
      </section>
    </div>
  </main>
</template>
